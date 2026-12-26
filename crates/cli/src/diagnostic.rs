use serde::Serialize;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};

pub type Result<T> = std::result::Result<T, Issue>;

/// Once a project is valid its independent test cases can all be checked.
pub struct Diagnostics(pub Vec<Issue>);
pub type Checked<T> = std::result::Result<T, Diagnostics>;
impl From<Issue> for Diagnostics {
    fn from(issue: Issue) -> Self {
        Self(vec![issue])
    }
}

#[derive(Clone, Serialize)]
pub struct Location {
    pub file: PathBuf,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<usize>,
}

impl Location {
    pub fn at(file: impl AsRef<Path>, line: usize, column: usize) -> Self {
        Self {
            file: file.as_ref().into(),
            line: Some(line.max(1)),
            column: Some(column.max(1)),
        }
    }
    pub fn start(file: impl AsRef<Path>) -> Self {
        Self {
            file: file.as_ref().into(),
            line: None,
            column: None,
        }
    }
    pub fn error(&self, code: &'static str, message: impl ToString) -> Issue {
        Issue {
            location: Box::new(self.clone()),
            related: None,
            severity: "error",
            code,
            message: message.to_string(),
            path: String::new(),
        }
    }
}

#[derive(Serialize)]
pub struct Issue {
    #[serde(flatten)]
    location: Box<Location>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub related: Option<Box<Location>>,
    pub severity: &'static str,
    pub code: &'static str,
    pub message: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub path: String,
}

impl Issue {
    pub fn print(&self) {
        warn_line!("{}", self.description());
    }
    pub fn description(&self) -> String {
        let p = &self.location;
        let level = match self.severity {
            "warning" => "提示",
            "info" => "信息",
            _ => "错误",
        };
        let path = if self.path.is_empty() {
            String::new()
        } else {
            format!("  [{}]", self.path)
        };
        let line = p.line.map_or(String::new(), |n| format!(":{n}"));
        let col = p.column.map_or(String::new(), |n| format!(":{n}"));
        let text = format!(
            "{}{line}{col}  {level} {}  {}{path}",
            p.file.display(),
            self.code,
            self.message
        );
        text.replace(char::is_control, " ")
    }
}

// Source positions stay on the author side. Protocol errors use the *expanded* IR path.
#[derive(Default)]
pub struct Sources(HashMap<String, Location>, pub(crate) crate::recipe::Recipes);

impl Sources {
    pub fn set(&mut self, path: impl Into<String>, at: Location) {
        self.0.insert(path.into(), at);
    }
    pub fn location(&self, path: &str) -> Location {
        let mut key = path;
        loop {
            if let Some(loc) = self.0.get(key) {
                return loc.clone();
            }
            match key.rfind(['.', '[']) {
                Some(pos) => key = &key[..pos],
                None => {
                    return self
                        .0
                        .get("")
                        .cloned()
                        .unwrap_or_else(|| Location::start("book.json"));
                }
            }
        }
    }
    pub fn issue(&self, path: &str, code: &'static str, message: impl ToString) -> Issue {
        let path = self.1.source_path(path);
        let mut issue = self.location(&path).error(code, message);
        issue.path = path;
        issue
    }
    pub fn protocol(&self, message: String) -> Issue {
        let (path, reason) = message.split_once(": ").unwrap_or(("", &message));
        self.issue(path, "INVALID_PACKAGE", reason)
    }

    // Index tokens only after the shared parser validated JSON and bounded nesting.
    pub fn index_json(&mut self, file: &Path, root: &str, source: &str) {
        self.index(file, root, source, None, None);
    }

    // MDX attributes are slices of the original lecture, including possible
    // gaps between lines. Resolve each JSON token back to the original text.
    pub fn index_expression(
        &mut self,
        file: &Path,
        root: &str,
        source: &str,
        locate: &dyn Fn(usize) -> Location,
    ) {
        self.index(file, root, source, None, Some(locate));
    }

    // Only index a package after the protocol validated the complete JSON document.
    // Keep positions along the requested field path, not all 500,000 allowed values.
    pub fn index_path(&mut self, file: &Path, source: &str, path: &str) {
        self.index(file, "", source, Some(path), None);
    }

    fn index(
        &mut self,
        file: &Path,
        root: &str,
        source: &str,
        target: Option<&str>,
        locate: Option<&dyn Fn(usize) -> Location>,
    ) {
        let mut cursor = JsonCursor {
            source,
            file,
            locate,
            pos: 0,
            line: 1,
            column: 1,
        };
        cursor.index(self, root, target);
    }
}

struct JsonCursor<'a> {
    file: &'a Path,
    source: &'a str,
    locate: Option<&'a dyn Fn(usize) -> Location>,
    pos: usize,
    line: usize,
    column: usize,
}

impl JsonCursor<'_> {
    fn peek(&self) -> Option<u8> {
        self.source.as_bytes().get(self.pos).copied()
    }

    fn next(&mut self) -> Option<u8> {
        let b = self.peek()?;
        self.pos += 1;
        if b == b'\n' {
            self.line += 1;
            self.column = 1;
        } else if b & 0xc0 != 0x80 {
            self.column += 1;
        }
        Some(b)
    }

    fn space(&mut self) {
        while self.peek().is_some_and(|c| c.is_ascii_whitespace()) {
            self.next();
        }
    }

    fn string(&mut self) {
        self.next();
        while let Some(b) = self.next() {
            if b == b'\\' {
                self.next();
            } else if b == b'"' {
                break;
            }
        }
    }

    fn index(&mut self, map: &mut Sources, path: &str, target: Option<&str>) {
        self.space();
        if target.is_none_or(|k| k.starts_with(path) && !path.is_empty()) {
            let at = self.locate.map_or_else(
                || Location::at(self.file, self.line, self.column),
                |locate| locate(self.pos),
            );
            map.set(path, at);
        }
        match self.peek() {
            Some(b'"') => self.string(),
            Some(start @ (b'{' | b'[')) => {
                self.next();
                self.space();
                let mut i = 0;
                while !matches!(self.peek(), None | Some(b'}' | b']')) {
                    let child = if start == b'{' {
                        let at = self.pos;
                        self.string();
                        let key: String =
                            serde_json::from_str(&self.source[at..self.pos]).unwrap_or_default();
                        self.space();
                        self.next();
                        if path.is_empty() {
                            key
                        } else {
                            format!("{path}.{key}")
                        }
                    } else {
                        format!("{path}[{i}]")
                    };
                    self.index(map, &child, target);
                    self.space();
                    if self.peek() == Some(b',') {
                        self.next();
                        self.space();
                    }
                    i += 1;
                }
                self.next();
            }
            _ => {
                while self
                    .peek()
                    .is_some_and(|c| !matches!(c, b',' | b'}' | b']') && !c.is_ascii_whitespace())
                {
                    self.next();
                }
            }
        }
    }
}

// A literal LF moves serde_json to column zero of the next line, losing the
// original position. Locate the first raw control inside a quoted string.
fn string_control(bytes: &[u8]) -> Option<(usize, usize, char)> {
    let (mut line, mut column) = (1, 1);
    let (mut quoted, mut escaped) = (false, false);
    for c in std::str::from_utf8(bytes).ok()?.chars() {
        if quoted && c < ' ' {
            return Some((line, column, c));
        }
        if escaped {
            escaped = false;
        } else if c == '"' {
            quoted = !quoted;
        } else if quoted && c == '\\' {
            escaped = true;
        }
        if c == '\n' {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
    }
    None
}

pub fn document_error(file: &Path, bytes: &[u8], error: lectio_protocol::PackageError) -> Issue {
    if error.code == "PACKAGE_JSON"
        && (error.message.starts_with("control character")
            || (error.line.is_none() && error.message.starts_with("invalid escape")))
        && let Some((line, column, c)) = string_control(bytes)
    {
        let message = match c {
            '\n' | '\r' => "字符串中有未转义的换行，请改为单行".into(),
            '\t' => "字符串中有未转义的制表符，请改用空格".into(),
            _ => format!(
                "字符串中有未转义的控制字符 U+{:04X}，请删除该字符",
                c as u32
            ),
        };
        return Location::at(file, line, column).error(error.code, message);
    }
    let mut location = Location::start(file);
    location.line = error.line.filter(|n| *n > 0);
    location.column = error.column.filter(|n| *n > 0);
    let path = error.path.unwrap_or_default();
    if location.line.is_none()
        && !path.is_empty()
        && let Ok(text) = std::str::from_utf8(bytes)
    {
        // Semantic and structural diagnostics supply a path after JSON validation.
        let mut map = Sources::default();
        map.set("", location);
        map.index_path(file, text, &path);
        location = map.location(&path);
    }
    let message = if error.code == "PACKAGE_JSON" && error.message.is_ascii() {
        let tip = if error.message.contains("key must be a string") {
            "字段名需要双引号，请检查是否多写了逗号"
        } else if error.message.contains("EOF") {
            "文件提前结束，请补全未闭合的括号或双引号"
        } else {
            "请检查 JSON 的引号、逗号和括号"
        };
        format!("{tip}。{}", error.message)
    } else {
        error.message
    };
    let mut issue = location.error(error.code, message);
    issue.path = path;
    issue
}
