use crate::{
    diagnostic::{Issue, Location, Result, Sources},
    lesson,
};
use base64::{Engine, engine::general_purpose::STANDARD};
use lectio_protocol::{MAX_PACKAGE_BYTES, parse_json_detailed, parse_package_detailed};
use rustix::fs::{AtFlags, Dir, Mode, OFlags, openat, statat};
use serde_json::{Value, json};
use std::{
    collections::{BTreeSet, HashMap, HashSet},
    fs::File,
    io::Read,
    path::{Path, PathBuf},
};

const MIB: usize = 1024 * 1024;

pub struct Project {
    root: PathBuf,
    dir: File,
    remaining: usize,
    pub sources: Sources,
    pub notices: Vec<Issue>,
}

impl Project {
    pub fn open(root: &Path) -> Result<Self> {
        let mut sources = Sources::default();
        sources.set("", Location::start(root.join("book.json")));
        let dir = rustix::fs::open(
            root,
            OFlags::RDONLY | OFlags::DIRECTORY | OFlags::CLOEXEC,
            Mode::empty(),
        )
        .map_err(|err| {
            Location::start(root).error(
                "OPEN_FAILED",
                format!("无法打开工程目录。请先运行 lectio init。{err}"),
            )
        })?;
        Ok(Self {
            root: root.into(),
            dir: dir.into(),
            remaining: MAX_PACKAGE_BYTES * 2,
            sources,
            notices: Vec::new(),
        })
    }

    // Only literal project subdirectories and validated single-component names reach openat.
    // Open each component relative to an existing descriptor, even during concurrent edits.
    fn read(&mut self, folder: &str, name: &str, limit: usize) -> Result<Vec<u8>> {
        let at = Location::start(self.root.join(folder).join(name));
        let flags =
            OFlags::RDONLY | OFlags::NOFOLLOW | OFlags::CLOEXEC | OFlags::NONBLOCK | OFlags::NOCTTY;
        let failed = |e| {
            at.error(
                "READ_FAILED",
                format!("需要工程内的普通文件，不支持符号链接。{e}"),
            )
        };
        let sub;
        let parent = if folder.is_empty() {
            &self.dir
        } else {
            sub = File::from(
                openat(&self.dir, folder, flags | OFlags::DIRECTORY, Mode::empty())
                    .map_err(failed)?,
            );
            &sub
        };
        let file = File::from(openat(parent, name, flags, Mode::empty()).map_err(failed)?);
        let meta = file.metadata().map_err(|e| at.error("READ_FAILED", e))?;
        if !meta.is_file() {
            return Err(at.error("READ_FAILED", "只支持普通文件"));
        }
        let max = limit.min(self.remaining);
        let too_large = || {
            at.error(
                "INPUT_LIMIT",
                format!("源文件上限 {} KiB，工程输入合计上限 64 MiB", limit / 1024),
            )
        };
        if meta.len() > max as u64 {
            return Err(too_large());
        }
        let mut bytes = Vec::with_capacity(meta.len() as usize);
        file.take(max as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|e| at.error("READ_FAILED", e))?;
        if bytes.len() > max {
            return Err(too_large());
        }
        self.remaining -= bytes.len();
        Ok(bytes)
    }

    pub fn tests(&mut self) -> Result<Option<Value>> {
        match statat(&self.dir, "tests.json", AtFlags::SYMLINK_NOFOLLOW) {
            Err(rustix::io::Errno::NOENT) => Ok(None),
            Err(e) => Err(Location::start(self.root.join("tests.json")).error("READ_FAILED", e)),
            Ok(_) => self.json("tests").map(Some),
        }
    }

    fn json(&mut self, key: &str) -> Result<Value> {
        let name = format!("{key}.json");
        let path = self.root.join(&name);
        let limit = if key == "manifest" {
            64 * 1024
        } else {
            8 * MIB
        };
        let data = self.read("", &name, limit)?;
        let text = std::str::from_utf8(&data)
            .map_err(|_| Location::start(&path).error("ENCODING", "请将文件保存为 UTF-8"))?;
        let v = parse_json_detailed(&data).map_err(|e| {
            let mut issue = crate::diagnostic::document_error(&path, &data, e);
            issue.code = "INVALID_JSON";
            issue
        })?;
        self.sources.index_json(&path, key, text);
        Ok(v)
    }

    // Inventory names only. A draft is never opened or used as a substitute.
    fn drafts(&self) -> Result<BTreeSet<String>> {
        let at = Location::start(self.root.join("lectures"));
        let failure = |e| {
            at.error(
                "READ_FAILED",
                format!("请确认 lectures 目录存在且不是符号链接。{e}"),
            )
        };
        let flags = OFlags::RDONLY | OFlags::CLOEXEC | OFlags::DIRECTORY | OFlags::NOFOLLOW;
        let dir = openat(&self.dir, "lectures", flags, Mode::empty()).map_err(failure)?;
        let mut names = BTreeSet::new();
        for item in Dir::new(dir).map_err(failure)? {
            let item = item.map_err(failure)?;
            if item.file_type() == rustix::fs::FileType::Directory {
                continue;
            }
            let name = item.file_name().to_string_lossy();
            if name.ends_with(".md") || name.ends_with(".mdx") {
                names.insert(name.into_owned());
            }
        }
        Ok(names)
    }

    fn compile_lectures(&mut self, book: &Value) -> Result<Vec<Value>> {
        let citations = book["citations"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|c| c["id"].as_str())
            .collect();
        let all = book["lectures"].as_array().ok_or_else(|| {
            self.sources.issue(
                "book.lectures",
                "INVALID_BOOK",
                "请用数组按目录顺序列出讲义",
            )
        })?;
        let mut drafts = self.drafts()?;
        let mut lectures = Vec::new();
        let mut ids = HashSet::new();
        for (i, spec) in all.iter().enumerate() {
            let key = format!("book.lectures[{i}]");
            let id = spec["id"].as_str().unwrap_or_default();
            if !valid_id(id) || !ids.insert(id) {
                return Err(self.sources.issue(
                    &format!("{key}.id"),
                    "LECTURE_ID",
                    "讲义 ID 不能重复。小写字母开头，只含小写字母、数字、点和连字符，最多 80 字符",
                ));
            }
            let ext = match spec.get("format") {
                None => "mdx",
                Some(v) if v == "md" || v == "mdx" => v.as_str().unwrap(),
                _ => {
                    return Err(self.sources.issue(
                        &format!("{key}.format"),
                        "INVALID_FORMAT",
                        "支持 md 和 mdx 两种格式",
                    ));
                }
            };
            let name = format!("{id}.{ext}");
            let path = self.root.join("lectures").join(&name);
            let alternate = if ext == "md" { "mdx" } else { "md" };
            let other = format!("{id}.{alternate}");
            let selected = drafts.remove(&name);
            let available = drafts.remove(&other);
            let origin = format!("{key}.format");
            if !selected {
                let fix = if available {
                    format!(
                        r#"已发现 lectures/{other}。如要采用它，请将 book.json 中该讲义的 format 改为 "{alternate}"。"#
                    )
                } else {
                    format!("请创建 lectures/{name}，或核对 book.json 中的 id 和 format。")
                };
                return Err(Location::start(path)
                    .error("MISSING_LECTURE", format!("找不到登记的讲义 {name}。{fix}")));
            }
            if available {
                let mut notice=self.sources.issue(&origin,"DUPLICATE_FORMAT",format!(
                    r#"采用 lectures/{name}，忽略 lectures/{other}。如需切换，请在 book.json 中将 format 改为 "{alternate}"。旧稿可移至 sources/。"#));
                notice.severity = "warning";
                self.notices.push(notice);
            }
            let bytes = self.read("lectures", &name, MIB)?;
            let text = std::str::from_utf8(&bytes)
                .map_err(|_| Location::start(&path).error("ENCODING", "请将讲义保存为 UTF-8"))?;
            lectures.push(lesson::compile(
                &path,
                text,
                &key,
                spec,
                &citations,
                &mut self.sources,
            )?);
        }
        for draft in drafts {
            let mut info=Location::start(self.root.join("lectures").join(&draft)).error("UNLISTED_LECTURE",
                format!("未登记的讲义 lectures/{draft} 不参与构建。若要采用，请在 book.json 的 lectures 中登记。"));
            info.severity = "info";
            self.notices.push(info);
        }
        Ok(lectures)
    }

    fn assets(&mut self, raw: Value) -> Result<Vec<Value>> {
        let items = raw.as_array().ok_or_else(|| {
            self.sources.issue(
                "book.assets",
                "INVALID_ASSET",
                "请用数组列出图片的 id 和 file",
            )
        })?;
        let mut assets = Vec::new();
        for (i, item) in items.iter().enumerate() {
            let key = format!("book.assets[{i}]");
            let name = item["file"].as_str().unwrap_or_default();
            let invalid = || {
                self.sources.issue(
                    &key,
                    "INVALID_ASSET",
                    "资源需要 id 和 file，file 只写 assets 目录下的 PNG 或 JPEG 文件名",
                )
            };
            if item
                .as_object()
                .is_none_or(|m| m.len() != 2 || !m.contains_key("id"))
                || name.is_empty()
                || name.starts_with('.')
                || name.contains(['/', '\\'])
                || name.chars().any(char::is_control)
            {
                return Err(invalid());
            }
            let mime = match name
                .rsplit_once('.')
                .map(|s| s.1.to_ascii_lowercase())
                .as_deref()
            {
                Some("png") => "image/png",
                Some("jpg" | "jpeg") => "image/jpeg",
                _ => return Err(invalid()),
            };
            let data = self.read("assets", name, 4 * MIB)?;
            self.sources
                .set(format!("assets[{i}]"), self.sources.location(&key));
            self.sources.set(
                format!("assets[{i}].data"),
                Location::start(self.root.join("assets").join(name)),
            );
            assets.push(json!({"id":item["id"],"mime":mime,"data":STANDARD.encode(data)}));
        }
        Ok(assets)
    }

    pub fn compile(&mut self) -> Result<Value> {
        let manifest = self.json("manifest")?;
        let mut book = self.json("book")?;
        let obj = book.as_object_mut().ok_or_else(|| {
            self.sources
                .issue("book", "INVALID_BOOK", "book.json 顶层须为对象")
        })?;
        if obj
            .get("concepts")
            .and_then(Value::as_array)
            .is_none_or(Vec::is_empty)
        {
            return Err(self.sources.issue("book.concepts","TEACHING",r#"每本教材至少讲解一个概念。请在 concepts 添加含 id、title、definition 的概念，再在对应讲义的 teaches 中将段落锚点关联到概念 ID。"#));
        }
        for field in ["id", "title", "version"] {
            if obj
                .insert(field.to_string(), manifest[field].clone())
                .is_some()
            {
                return Err(self.sources.issue(
                    &format!("book.{field}"),
                    "INVALID_BOOK",
                    format!("请只在 manifest.json 填写 {field}"),
                ));
            }
        }
        let assets = self.assets(obj.remove("assets").unwrap_or(json!([])))?;
        let lectures = self.compile_lectures(&book)?;
        book["lectures"] = Value::Array(lectures);
        for field in ["questions", "plans"] {
            if book.get(field).is_none() {
                book[field] = json!([]);
            }
        }
        self.sources.1 = crate::recipe::expand(&mut book["questions"], &self.sources)?;
        crate::composition::expand(&mut book, &self.sources)?;
        if book.get("path").is_none() {
            book["path"] = default_path(&book);
        }
        let raw = json!({"format":"lectio","manifest":manifest,"book":book,"assets":assets});
        let bytes = serde_json::to_vec(&raw).expect("JSON value");
        drop(raw);
        parse_package_detailed(&bytes).map_err(|e| {
            self.sources.issue(
                e.path.as_deref().unwrap_or(""),
                "INVALID_PACKAGE",
                e.message,
            )
        })
    }
}

pub(super) fn valid_id(id: &str) -> bool {
    id.len() <= 80
        && id.starts_with(|c: char| c.is_ascii_lowercase())
        && id
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'.' | b'-'))
}

pub fn list(value: &Value) -> &[Value] {
    value.as_array().map(Vec::as_slice).unwrap_or_default()
}

// Stable topological order. Preserve the order of first teaching among ready concepts.
// The protocol still checks broken references, omitted teachings and prerequisites.
fn default_path(book: &Value) -> Value {
    let mut known = HashSet::new();
    let mut order = Vec::new();
    for lec in list(&book["lectures"]) {
        for sec in list(&lec["sections"]) {
            for id in list(&sec["teaches"]).iter().filter_map(Value::as_str) {
                if known.insert(id) {
                    order.push(id);
                }
            }
        }
    }
    let mut pending = HashMap::new();
    let mut edges: HashMap<&str, Vec<&str>> = HashMap::new();
    for c in list(&book["concepts"]) {
        if let Some(id) = c["id"].as_str() {
            if known.insert(id) {
                order.push(id);
            }
            for dep in list(&c["requires"]).iter().filter_map(Value::as_str) {
                *pending.entry(id).or_insert(0usize) += 1;
                edges.entry(dep).or_default().push(id);
            }
        }
    }
    let index: HashMap<_, _> = order
        .iter()
        .copied()
        .enumerate()
        .map(|(i, id)| (id, i))
        .collect();
    let mut ready: BTreeSet<_> = order
        .iter()
        .copied()
        .enumerate()
        .filter(|(_, id)| !pending.contains_key(id))
        .collect();
    let mut result = Vec::new();
    while let Some((_, id)) = ready.pop_first() {
        result.push(json!({"concept":id}));
        for next in edges.get(id).into_iter().flatten() {
            let count = pending.get_mut(next).unwrap();
            *count -= 1;
            if *count == 0 {
                ready.insert((index[next], *next));
            }
        }
    }
    // Preserve cyclic/unresolved nodes for precise diagnostics on the original concept.
    for id in order
        .into_iter()
        .filter(|id| pending.get(id).is_some_and(|n| *n > 0))
    {
        result.push(json!({"concept":id}));
    }
    Value::Array(result)
}
