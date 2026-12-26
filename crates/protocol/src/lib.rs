//! Minimal authoring manifest. No archive access or extension execution.
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub protocol: String,
    pub id: String,
    pub version: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub repository: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "sourceRevision")]
    pub source_revision: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub homepage: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub license: Option<String>,
}

pub fn parse_manifest(input: &str) -> Result<Manifest, String> {
    let m: Manifest = serde_json::from_str(input).map_err(|e| e.to_string())?;
    if m.protocol != "0.1" {
        return Err(format!("不支持的协议版本 {}", m.protocol));
    }
    if m.id.is_empty()
        || !m.id.starts_with(|c: char| c.is_ascii_alphanumeric())
        || !m
            .id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".-_".contains(&b))
    {
        return Err("无效的包 ID".into());
    }
    if m.version.trim().is_empty() || m.title.trim().is_empty() {
        return Err("版本和标题不能为空".into());
    }
    Ok(m)
}

#[cfg(test)]
mod tests {
    use super::*;
    const SAMPLE: &str = include_str!("../../../examples/virtual-memory/manifest.json");

    #[test]
    fn reads_example() {
        let m = parse_manifest(SAMPLE).unwrap();
        assert_eq!(m.title, "虚拟内存");
        assert_eq!(m.id, "lectio.virtual-memory");
    }

    #[test]
    fn rejects_incompatible_or_invalid_input() {
        for bad in [
            SAMPLE.replace("lectio.virtual-memory", "../other"),
            SAMPLE.replace("\"0.1\"", "\"9\""),
            SAMPLE.replace("虚拟内存", "  "),
            "{}".into(),
        ] {
            assert!(parse_manifest(&bad).is_err());
        }
    }
}
