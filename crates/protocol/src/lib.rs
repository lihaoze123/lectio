//! Validates untrusted, self-contained Lectio knowledge packages without executing code.
mod assets;
mod composition;
mod display;
mod error;
mod inline;
mod input;
mod semantic;
mod shape;

use serde::{Deserialize, Serialize};

pub use composition::display_options;
pub use error::PackageError;
pub use inline::math as validate_math;
pub use input::{
    MAX_PACKAGE_BYTES, parse_json, parse_json_detailed, read_bytes, read_bytes_detailed,
    read_package,
};
pub use semantic::{
    ReviewMode, fifo_capture, has_trace_presets, publication_warnings, review_mode, review_warnings,
};
pub use shape::validate_capture_spec;

/// Validate an in-memory package before exposing its contents to the reader.
pub fn parse_package(bytes: &[u8]) -> Result<serde_json::Value, String> {
    parse_package_detailed(bytes).map_err(|e| e.to_string())
}

/// Validate exactly the supplied bytes. Stop at the first failure and return
/// structured diagnostics, without exposing a partially validated document.
pub fn parse_package_detailed(bytes: &[u8]) -> Result<serde_json::Value, PackageError> {
    let value = parse_json_detailed(bytes)?;
    shape::PACKAGE.check(&value, "")?;
    semantic::validate(&value)?;
    composition::validate(value["book"]["questions"].as_array().unwrap())?;
    Ok(value)
}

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
    let value = parse_json(input.as_bytes())?;
    shape::MANIFEST
        .check(&value, "manifest")
        .map_err(|e| e.to_string())?;
    serde_json::from_value(value).map_err(|e| format!("清单字段无效: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    const SAMPLE: &str = include_str!("../../../examples/courses/virtual-memory/manifest.json");

    #[test]
    fn reads_example() {
        let m = parse_manifest(SAMPLE).unwrap();
        assert_eq!(m.title, "虚拟内存");
        assert_eq!(m.id, "lectio.virtual-memory");
    }

    #[test]
    fn editions_never_differ_only_in_hidden_suffixes() {
        let mut m: serde_json::Value = serde_json::from_str(SAMPLE).unwrap();
        for version in ["1.0\u{200b}", "1\u{200d}.0", "1.0 ", " 1.0", "1.0\u{fe0f}"] {
            m["version"] = version.into();
            assert!(parse_manifest(&m.to_string()).is_err());
        }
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
