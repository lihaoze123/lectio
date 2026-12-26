//! Reject disguised, corrupt, oversized and animated assets. Decode one image at
//! a time, and charge repeated image references against the same pixel budget.
use std::{collections::HashMap, io::Cursor};

use crate::PackageError;
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::Value;
use zune_jpeg::{JpegDecoder, zune_core::options::DecoderOptions};

const MAX_SIDE: usize = 4096;
const MAX_PIXELS: usize = 8_000_000;
const BOOK_PIXELS: usize = 32_000_000;

pub(super) fn validate(assets: &[Value], uses: &HashMap<&str, usize>) -> Result<(), PackageError> {
    let mut pixels = BOOK_PIXELS;
    for (i, asset) in assets.iter().enumerate() {
        let id = asset["id"].as_str().unwrap();
        let count = *uses.get(id).ok_or_else(|| {
            PackageError::at(
                "PACKAGE_ASSET",
                &format!("assets[{i}].id"),
                format!("未引用的图片 {id}"),
            )
        })?;
        let error =
            |why: &str| PackageError::at("PACKAGE_ASSET", &format!("assets[{i}].data"), why);
        let bytes = STANDARD
            .decode(asset["data"].as_str().unwrap())
            .map_err(|_| error("图片必须是标准 Base64 编码"))?;
        if bytes.len() > 4 * 1024 * 1024 {
            return Err(error("单张图片超过 4 MiB"));
        }
        let budget = pixels / count;
        let area = if asset["mime"] == "image/png" {
            png(&bytes, budget)
        } else {
            jpeg(&bytes, budget)
        }
        .map_err(error)?;
        pixels -= area * count;
    }
    Ok(())
}

fn dimensions(w: usize, h: usize, budget: usize) -> Result<usize, &'static str> {
    if !(1..=MAX_SIDE).contains(&w) || !(1..=MAX_SIDE).contains(&h) || w * h > MAX_PIXELS {
        return Err("图片单边不能超过 4096，单图不能超过 800 万像素");
    }
    if w * h > budget {
        return Err("图片按实际引用次数合计超过 3200 万像素");
    }
    Ok(w * h)
}

fn png(bytes: &[u8], budget: usize) -> Result<usize, &'static str> {
    let damaged = "PNG 格式不符、数据损坏或解码超限";
    let mut options = png::DecodeOptions::default();
    options.set_ignore_checksums(false);
    options.set_skip_ancillary_crc_failures(false);
    options.set_ignore_text_chunk(true);
    options.set_ignore_iccp_chunk(true);
    let mut cursor = Cursor::new(bytes);
    let mut decoder = png::Decoder::new_with_options(&mut cursor, options);
    decoder.set_limits(png::Limits {
        bytes: 8 * 1024 * 1024,
    });
    let header = decoder.read_header_info().map_err(|_| damaged)?;
    let area = dimensions(header.width as usize, header.height as usize, budget)?;
    let mut reader = decoder.read_info().map_err(|_| damaged)?;
    if reader.info().animation_control.is_some() || reader.info().frame_control.is_some() {
        return Err("只接受静态 PNG");
    }
    while reader.next_interlaced_row().map_err(|_| damaged)?.is_some() {}
    reader.finish().map_err(|_| damaged)?;
    if cursor.position() != bytes.len() as u64 {
        return Err("PNG 结束后存在附加内容");
    }
    Ok(area)
}

const JPEG_META: usize = 1024 * 1024;

// The decoder bounds only the application data it retains. Charge *every*
// APPn and COM payload, including skipped tags and inter-scan segments.
fn jpeg_budget(bytes: &[u8]) -> Result<(), &'static str> {
    let invalid = "JPEG 段长度无效";
    let mut i = 2;
    let mut budget = JPEG_META;
    let mut scans = 0;
    while i < bytes.len() {
        if bytes[i] != 0xff {
            i += 1;
            continue;
        }
        while bytes.get(i) == Some(&0xff) {
            i += 1;
        }
        let marker = *bytes.get(i).ok_or(invalid)?;
        i += 1;
        match marker {
            0x00 | 0x01 | 0xd0..=0xd7 => continue, // escaped byte, TEM, restart
            0xd9 => {
                return if i == bytes.len() {
                    Ok(())
                } else {
                    Err("JPEG 结束后存在附加内容")
                };
            }
            0xd8 => return Err(invalid),
            0xda => {
                scans += 1;
                if scans > 32 {
                    return Err("JPEG 超过 32 次扫描");
                }
            }
            _ => (),
        }
        let header = bytes.get(i..i + 2).ok_or(invalid)?;
        let len = u16::from_be_bytes([header[0], header[1]]) as usize;
        if len < 2 || len > bytes.len() - i {
            return Err(invalid);
        }
        if matches!(marker, 0xe0..=0xef | 0xfe) {
            budget = budget
                .checked_sub(len - 2)
                .ok_or("JPEG 元数据合计超过 1 MiB")?;
        }
        i += len;
    }
    Err(invalid)
}

fn jpeg(bytes: &[u8], budget: usize) -> Result<usize, &'static str> {
    let damaged = "JPEG 格式不符、数据损坏或解码超限";
    if !bytes.starts_with(&[0xff, 0xd8]) || !bytes.ends_with(&[0xff, 0xd9]) {
        return Err(damaged);
    }
    jpeg_budget(bytes)?;
    let options = DecoderOptions::new_safe()
        .set_strict_mode(true)
        .set_max_width(MAX_SIDE)
        .set_max_height(MAX_SIDE)
        .jpeg_set_max_scans(32)
        .jpeg_set_max_metadata_size(JPEG_META);
    let mut decoder = JpegDecoder::new_with_options(Cursor::new(bytes), options);
    decoder.decode_headers().map_err(|_| damaged)?;
    let (width, height) = decoder.output_dimensions().ok_or(damaged)?;
    let area = dimensions(width, height, budget)?;
    decoder.decode().map_err(|_| damaged)?;
    if decoder.into_inner().position() != bytes.len() as u64 {
        return Err("JPEG 结束后存在附加内容");
    }
    Ok(area)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    // 4×4 white image produced by ffmpeg, MJPEG.
    const WHITE: &str = "/9j/4AAQSkZJRgABAgAAAQABAAD//gAPTGF2YzYzLjEuMTAyAP/bAEMACAQEBAQEBQUFBQUFBgYGBgYGBgYGBgYGBgcHBwgICAcHBwYGBwcICAgICQkJCAgICAkJCgoKDAwLCw4ODhERFP/EAEsAAQEAAAAAAAAAAAAAAAAAAAAHAQEAAAAAAAAAAAAAAAAAAAAAEAEAAAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/8AAEQgABAAEAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8Av4AP/9k=";

    #[test]
    fn jpeg_ignorable_tags_share_a_single_limit() {
        let raw = STANDARD.decode(WHITE).unwrap();
        for tag in [0xfe, 0xe1, 0xed] {
            let mut data = raw[..2].to_vec();
            for _ in 0..16 {
                data.extend_from_slice(&[255, tag]);
                data.extend_from_slice(&65002_u16.to_be_bytes());
                data.extend(std::iter::repeat_n(97, 65000));
            }
            let below = [&data[..], &raw[2..]].concat();
            assert_eq!(jpeg_budget(&below), Ok(()));
            data.extend_from_slice(&[255, tag, 0x40, 0x02]);
            data.extend(std::iter::repeat_n(97, 16384));
            data.extend_from_slice(&raw[2..]);
            assert_eq!(jpeg(&data, 16), Err("JPEG 元数据合计超过 1 MiB"));
        }
    }

    #[test]
    fn jpeg_decoded_and_charged_once_per_use() {
        let data = STANDARD.decode(WHITE).unwrap();
        assert_eq!(jpeg(&data, 16), Ok(16));
        assert!(jpeg(&data, 15).is_err());
        assert!(jpeg(&data[..data.len() - 2], 16).is_err());
        assert!(jpeg(&[data.as_slice(), data.as_slice()].concat(), 32).is_err());
        let assets = [json!({"mime":"image/jpeg","id":"a","data":WHITE})];
        assert!(validate(&assets, &HashMap::from([("a", BOOK_PIXELS / 16 + 1)])).is_err());
    }

    #[test]
    fn png_requires_pixels_checksums_and_end_marker() {
        let mut data = Vec::new();
        let mut encoder = png::Encoder::new(&mut data, 3, 2);
        encoder.set_color(png::ColorType::Rgb);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&[0; 18])
            .unwrap();
        assert_eq!(png(&data, 6), Ok(6));
        assert!(png(&data, 5).is_err());
        for len in 0..data.len() {
            assert!(png(&data[..len], 6).is_err());
        }
        assert!(png(&[data.as_slice(), data.as_slice()].concat(), 12).is_err());
        data[42] ^= 1;
        assert!(png(&data, 6).is_err());
        assert!(dimensions(4096, 2048, BOOK_PIXELS).is_err());
        assert!(dimensions(4097, 1, BOOK_PIXELS).is_err());
    }
}
