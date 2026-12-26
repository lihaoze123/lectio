//! The byte limit is necessary even for "plain" JSON. Check depth, value count and
//! duplicate members during deserialization, before a lossy Value can be trusted.
use crate::PackageError;
use std::{fmt, fs::OpenOptions, io::Read, path::Path};

use serde::de::{DeserializeSeed, Deserializer, Error, MapAccess, SeqAccess, Visitor};
use serde_json::{Map, Value};

pub const MAX_PACKAGE_BYTES: usize = 32 * 1024 * 1024;
const MAX_VALUES: usize = 500_000;
const MAX_DEPTH: usize = 16;

/// Open a single ordinary file. All package content, including images, is inline.
/// The caller chooses the file. No path from the document reaches the filesystem.
pub fn read_package(path: &Path) -> Result<Value, String> {
    super::parse_package(&read_bytes(path)?)
}

/// Read at most 32 MiB from one ordinary file. These bytes are still untrusted.
/// Importers should call parse_package on the same bytes they hash and store.
pub fn read_bytes(path: &Path) -> Result<Vec<u8>, String> {
    read_bytes_detailed(path).map_err(|e| e.to_string())
}

/// As read_bytes, distinguishing the shared byte budget from file system failures.
pub fn read_bytes_detailed(path: &Path) -> Result<Vec<u8>, PackageError> {
    let limit = || PackageError::at("PACKAGE_LIMIT", "", "教材文件超过 32 MiB");
    let read_error = |message: String| PackageError::at("READ_FAILED", "", message);
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        // Don't follow a swapped symlink or block on a FIFO before fstat.
        options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK | libc::O_NOCTTY);
    }
    let file = options
        .open(path)
        .map_err(|e| read_error(format!("无法打开教材文件（请直接选择普通文件）: {e}")))?;
    let metadata = file
        .metadata()
        .map_err(|e| read_error(format!("无法检查教材文件: {e}")))?;
    if !metadata.is_file() {
        return Err(read_error("教材必须是普通文件".into()));
    }
    if metadata.len() > MAX_PACKAGE_BYTES as u64 {
        return Err(limit());
    }
    let mut bytes = Vec::with_capacity(metadata.len() as usize);
    // Length can change between opening the file and reading the final byte.
    file.take(MAX_PACKAGE_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| read_error(format!("无法读取教材文件: {e}")))?;
    if bytes.len() > MAX_PACKAGE_BYTES {
        return Err(limit());
    }
    Ok(bytes)
}

/// Bounded JSON parsing for authoring tools. Use parse_package for a distribution file.
pub fn parse_json(bytes: &[u8]) -> Result<Value, String> {
    parse_json_detailed(bytes).map_err(|e| e.to_string())
}

/// Parse bounded JSON without applying the package schema.
pub fn parse_json_detailed(bytes: &[u8]) -> Result<Value, PackageError> {
    if bytes.len() > MAX_PACKAGE_BYTES {
        return Err(PackageError::at(
            "PACKAGE_LIMIT",
            "",
            "JSON 文件超过 32 MiB",
        ));
    }
    let mut json = serde_json::Deserializer::from_slice(bytes);
    let mut remaining = MAX_VALUES;
    let mut exceeded = false;
    let seed = Seed {
        depth: 0,
        remaining: &mut remaining,
        exceeded: &mut exceeded,
    };
    seed.deserialize(&mut json)
        .and_then(|value| json.end().map(|()| value))
        .map_err(|e| {
            let code = if exceeded {
                "PACKAGE_LIMIT"
            } else {
                "PACKAGE_JSON"
            };
            let message = e.to_string();
            let suffix = format!(" at line {} column {}", e.line(), e.column());
            let mut error =
                PackageError::at(code, "", message.strip_suffix(&suffix).unwrap_or(&message));
            // serde_json reports a one-based byte column, or zero when unavailable.
            if let (Some(row), Some(offset)) = (e.line().checked_sub(1), e.column().checked_sub(1))
                && let Some(line) = bytes.split(|b| *b == b'\n').nth(row)
                && let Some(prefix) = line.get(..offset)
                && let Ok(text) = std::str::from_utf8(prefix)
            {
                error.line = Some(e.line());
                error.column = Some(text.chars().count() + 1);
            }
            error
        })
}

struct Seed<'a> {
    depth: usize,
    remaining: &'a mut usize,
    exceeded: &'a mut bool,
}

impl Seed<'_> {
    fn child(&mut self) -> Seed<'_> {
        Seed {
            depth: self.depth + 1,
            remaining: self.remaining,
            exceeded: self.exceeded,
        }
    }
}

impl<'de> DeserializeSeed<'de> for Seed<'_> {
    type Value = Value;

    fn deserialize<D: Deserializer<'de>>(self, de: D) -> Result<Value, D::Error> {
        if self.depth >= MAX_DEPTH {
            *self.exceeded = true;
            return Err(D::Error::custom("JSON 嵌套超过 16 层"));
        }
        if *self.remaining == 0 {
            *self.exceeded = true;
            return Err(D::Error::custom("JSON 值数量超过 500000"));
        }
        *self.remaining -= 1;
        de.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for Seed<'_> {
    type Value = Value;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("合法的 JSON 值")
    }
    fn visit_unit<E>(self) -> Result<Value, E> {
        Ok(Value::Null)
    }
    fn visit_bool<E>(self, value: bool) -> Result<Value, E> {
        Ok(value.into())
    }
    fn visit_u64<E>(self, value: u64) -> Result<Value, E> {
        Ok(value.into())
    }
    fn visit_i64<E>(self, value: i64) -> Result<Value, E> {
        Ok(value.into())
    }
    fn visit_f64<E>(self, value: f64) -> Result<Value, E> {
        Ok(value.into())
    }
    fn visit_str<E>(self, value: &str) -> Result<Value, E> {
        Ok(value.into())
    }

    fn visit_seq<A: SeqAccess<'de>>(mut self, mut array: A) -> Result<Value, A::Error> {
        let mut values = Vec::new();
        while let Some(value) = array.next_element_seed(self.child())? {
            values.push(value);
        }
        Ok(Value::Array(values))
    }

    fn visit_map<A: MapAccess<'de>>(mut self, mut object: A) -> Result<Value, A::Error> {
        let mut values = Map::new();
        while let Some(name) = object.next_key::<String>()? {
            if name.len() > 128 {
                *self.exceeded = true;
                return Err(A::Error::custom("字段名超过 128 字节"));
            }
            if values.contains_key(&name) {
                return Err(A::Error::custom(format!("重复字段 {name:?}")));
            }
            values.insert(name, object.next_value_seed(self.child())?);
        }
        Ok(Value::Object(values))
    }
}
