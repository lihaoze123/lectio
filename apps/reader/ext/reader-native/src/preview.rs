//! Preview uses an inherited Unix socket only. It never opens a project,
//! a library, a personal directory or a path supplied by the manuscript.
use lectio_protocol::{MAX_PACKAGE_BYTES, parse_package};
use nsh_core::prelude::*;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    env,
    io::{self, Read, Write},
    os::{fd::AsFd, unix::net::UnixStream},
    time::Duration,
};

/// Initial window preferences supplied by the author command.
#[derive(Clone, Debug, JsObject)]
pub struct PreviewOptions {
    pub device: String,
    pub theme: String,
}

/// An author-side source location and a plain-text diagnostic.
#[derive(Clone, Debug, Deserialize, JsObject)]
pub struct PreviewIssue {
    pub file: String,
    pub line: Option<u32>,
    pub column: Option<u32>,
    pub code: String,
    pub message: String,
    pub path: Option<String>,
}

/// A checked revision or diagnostics only. A failed build never replaces the book.
#[derive(Clone, Debug, Deserialize, JsObject)]
pub struct PreviewUpdate {
    pub count: u32,
    pub diagnostics: Vec<PreviewIssue>,
    #[serde(skip)]
    pub package: Option<String>,
    #[serde(skip)]
    pub digest: Option<String>,
}

fn frame(reader: &mut impl Read, limit: usize) -> io::Result<Vec<u8>> {
    let mut size = [0; 4];
    reader.read_exact(&mut size)?;
    let length = u32::from_be_bytes(size) as usize;
    if length > limit {
        return Err(io::Error::other("预览数据超过大小限制"));
    }
    let mut bytes = vec![0; length];
    reader.read_exact(&mut bytes)?;
    Ok(bytes)
}

fn receive(reader: &mut impl Read) -> io::Result<PreviewUpdate> {
    let mut update: PreviewUpdate = serde_json::from_slice(&frame(reader, 256 * 1024)?)?;
    let bytes = frame(reader, MAX_PACKAGE_BYTES)?;
    if update.diagnostics.len() != (update.count as usize).min(8)
        || (bytes.is_empty() && update.count == 0)
    {
        return Err(io::Error::other("预览诊断不完整"));
    }
    if !bytes.is_empty() {
        // Apply the exact same validation as import. Never trust a dev sender.
        parse_package(&bytes).map_err(io::Error::other)?;
        update.digest = Some(
            Sha256::digest(&bytes)
                .iter()
                .map(|v| format!("{v:02x}"))
                .collect(),
        );
        update.package = Some(String::from_utf8(bytes).map_err(io::Error::other)?);
    }
    Ok(update)
}

fn next(first: bool) -> io::Result<Option<PreviewUpdate>> {
    let mut socket = UnixStream::from(io::stdin().as_fd().try_clone_to_owned()?);
    // A short idle wait lets the engine shut down on window close, even if
    // the command has no changes to send. A partial frame cannot time out
    // and then be misinterpreted as a new length.
    socket.set_read_timeout(Some(Duration::from_millis(350)))?;
    if first {
        socket.write_all(b"lectio-preview/1\n")?;
    }
    let mut prefix = [0u8];
    match socket.read_exact(&mut prefix) {
        Ok(()) => (),
        Err(e)
            if matches!(
                e.kind(),
                io::ErrorKind::WouldBlock | io::ErrorKind::TimedOut
            ) =>
        {
            return Ok(None);
        }
        Err(e) => return Err(e),
    }
    socket.set_read_timeout(Some(Duration::from_secs(15)))?;
    receive(&mut prefix.as_slice().chain(socket)).map(Some)
}

/// Preview sessions are created exclusively by the author CLI.
#[module]
pub struct Preview;

#[module]
impl Preview {
    /// A normal app launch returns null and never communicates over stdin.
    pub fn options() -> Option<PreviewOptions> {
        (env::var("LECTIO_PREVIEW").as_deref() == Ok("1")).then(|| PreviewOptions {
            device: env::var("LECTIO_PREVIEW_DEVICE").unwrap_or_default(),
            theme: env::var("LECTIO_PREVIEW_THEME").unwrap_or_default(),
        })
    }

    /// Read a single update on a worker, returning null while the editor is idle.
    pub async fn receive(first: bool) -> Result<Option<PreviewUpdate>, String> {
        if Self::options().is_none() {
            return Err("请通过 lectio dev 打开预览".into());
        }
        blocking(move || next(first))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(payload: &[u8]) -> Vec<u8> {
        let mut bytes = vec![];
        for data in [br#"{"count":0,"diagnostics":[]}"#.as_slice(), payload] {
            bytes.extend_from_slice(&(data.len() as u32).to_be_bytes());
            bytes.extend_from_slice(data);
        }
        bytes
    }

    #[test]
    fn preview_accepts_only_complete_validated_packages() {
        let source = include_bytes!("../../../../../crates/protocol/tests/fixtures/intro.json");
        let bytes = message(source);
        let valid = receive(&mut bytes.as_slice()).unwrap();
        assert_eq!(valid.package.unwrap().as_bytes(), source);
        assert_eq!(valid.digest.unwrap().len(), 64);
        assert!(receive(&mut &bytes[..bytes.len() - 1]).is_err());
        assert!(receive(&mut message(b"{}").as_slice()).is_err());
        assert!(receive(&mut message(&[]).as_slice()).is_err());
        assert!(receive(&mut [255u8; 4].as_slice()).is_err());
        let mut huge = message(&[]);
        huge.truncate(huge.len() - 4);
        huge.extend_from_slice(&u32::MAX.to_be_bytes());
        assert!(receive(&mut huge.as_slice()).is_err());
    }

    #[test]
    fn diagnostics_cannot_inject_unvalidated_content() {
        let head = br#"{"diagnostics":[{"file":"book.json","message":"bad","code":"INVALID_JSON"}],"count":1,"package":"script","digest":"bad"}"#;
        let mut bytes = (head.len() as u32).to_be_bytes().to_vec();
        bytes.extend_from_slice(head);
        bytes.extend_from_slice(&0u32.to_be_bytes());
        let rejected = receive(&mut bytes.as_slice()).unwrap();
        assert_eq!(rejected.diagnostics[0].file, "book.json");
        assert!(rejected.package.is_none() && rejected.digest.is_none());
    }
}
