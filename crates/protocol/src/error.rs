use std::fmt;

/// First validation failure. Codes and paths are machine-readable. Messages are
/// for people and may change. Locations use one-based Unicode scalar columns.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackageError {
    pub code: &'static str,
    pub message: String,
    pub path: Option<String>,
    pub line: Option<usize>,
    pub column: Option<usize>,
}

impl PackageError {
    pub(crate) fn at(code: &'static str, path: &str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            path: (!path.is_empty()).then(|| path.to_owned()),
            line: None,
            column: None,
        }
    }
}

impl fmt::Display for PackageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let Some(path) = &self.path {
            write!(f, "{path}: ")?;
        } else if let (Some(line), Some(column)) = (self.line, self.column) {
            write!(f, "JSON 第 {line} 行第 {column} 列无效: ")?;
        }
        f.write_str(&self.message)
    }
}

impl std::error::Error for PackageError {}
