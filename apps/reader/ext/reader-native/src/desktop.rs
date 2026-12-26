//! An imported file is a private copy. Only the user's explicitly chosen absolute
//! path reaches the import boundary. All other paths use host-generated keys.
use super::learning::{DirectoryLock, Session, Store, read_optional, unique_name, write_new};
use lectio_protocol::{parse_package, read_bytes};
use nsh_core::prelude::{blocking, module};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::path::{Path, PathBuf};

mod editions;
mod evidence;
mod install;
mod recovery;
use install::{DAMAGED, INDEX_SYNC, INDEX_WRITE, Staged, problem, verified};

const ROOT_ACCESS: &str = "学习目录无法访问。请检查本机数据目录的读写权限后重试。";
const INDEX_READ: &str = "书库索引无法读取。请检查 Vault/library.json 和读取权限。";
const RECORD_READ: &str = "学习记录无法打开。请保留原文件并检查 Vault/packages 下的记录和权限。";

type Outcome<T> = Result<T, String>;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn directory() -> Outcome<PathBuf> {
    let root = match std::env::var_os("LECTIO_HOME") {
        Some(value) => PathBuf::from(value),
        None => nsh_core::data_dir()
            .ok_or("无法访问应用数据目录")?
            .join("Lectio"),
    };
    if !root.is_absolute() || root.parent().is_none() {
        return Err("请指定独立学习目录的绝对路径".into());
    }
    Ok(root)
}

fn folder(dir: &Path) -> Outcome<()> {
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.recursive(true).create(dir).map_err(err)?;
    if !dir.symlink_metadata().map_err(err)?.is_dir() {
        return Err("学习目录不能是符号链接".into());
    }
    Ok(())
}

fn atomic_write(path: &Path, bytes: &[u8]) -> Outcome<()> {
    let dir = path.parent().ok_or("缺少父目录")?;
    Staged::new(dir, bytes)
        .and_then(|file| file.publish(path))
        .map_err(err)?;
    File::open(dir).and_then(|f| f.sync_all()).map_err(err)
}

fn key(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|v| format!("{v:02x}")).collect()
}

fn checked(value: &str) -> Outcome<&str> {
    if value.len() == 64
        && value
            .bytes()
            .all(|v| v.is_ascii_hexdigit() && !v.is_ascii_uppercase())
    {
        Ok(value)
    } else {
        Err("本地教材标识无效".into())
    }
}

// A distributor may put ordinary .lectio files alongside the application.
// No auto-installation or content parsing until the reader chooses a file.
fn copies(directory: &Path) -> Vec<PathBuf> {
    if !directory.symlink_metadata().is_ok_and(|m| m.is_dir()) {
        return vec![];
    }
    let Ok(entries) = fs::read_dir(directory) else {
        return vec![];
    };
    let mut files: Vec<_> = entries
        .take(128)
        .flatten()
        .filter_map(|entry| {
            let p = entry.path();
            (entry.file_type().ok()?.is_file()
                && p.to_str().is_some()
                && p.extension()
                    .is_some_and(|v| v.eq_ignore_ascii_case("lectio")))
            .then_some(p)
        })
        .collect();
    files.sort();
    files
}

fn input_file(name: &str) -> Outcome<PathBuf> {
    if let Some(tail) = name.strip_prefix("~/") {
        return std::env::home_dir()
            .map(|home| home.join(tail))
            .ok_or_else(|| "无法确定个人目录，请填写完整路径".to_string());
    }
    Ok(PathBuf::from(name))
}

fn raw(path: &Path) -> Outcome<Vec<u8>> {
    if !path.is_absolute()
        || !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("lectio"))
    {
        return Err("请选择 .lectio 教材文件".into());
    }
    read_bytes(path).map_err(|e| format!("无法读取教材文件。{e}"))
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(deny_unknown_fields)]
struct Entry {
    key: String,
    id: String,
    title: String,
    version: String,
    author: String,
    subtitle: String,
    lectures: usize,
    concepts: usize,
    questions: usize,
    limited: usize,
    archived: bool,
    #[serde(default)]
    recorded: bool,
}

impl Entry {
    fn from(package: &Value, key: String) -> Self {
        let b = &package["book"];
        let field = |name: &str| b[name].as_str().unwrap_or_default().to_owned();
        let len = |name: &str| b[name].as_array().map_or(0, Vec::len);
        let limited = b["lectures"]
            .as_array()
            .into_iter()
            .flatten()
            .flat_map(|v| v["sections"].as_array().into_iter().flatten())
            .flat_map(|v| v["blocks"].as_array().into_iter().flatten())
            .filter(|v| v["kind"] == "fallback")
            .count();
        Self {
            key,
            id: field("id"),
            title: field("title"),
            version: field("version"),
            author: field("author"),
            subtitle: field("subtitle"),
            lectures: len("lectures"),
            concepts: len("concepts"),
            questions: len("questions"),
            limited,
            archived: false,
            recorded: false,
        }
    }
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(deny_unknown_fields)]
struct Catalog {
    selected: Option<String>,
    books: Vec<Entry>,
    preferences: Value,
}

struct Library {
    root: PathBuf,
    _guard: DirectoryLock,
    catalog: Catalog,
}

impl Library {
    fn acquire_root(root: &Path) -> Outcome<DirectoryLock> {
        folder(root).map_err(|e| problem(ROOT_ACCESS, e))?;
        let guard = DirectoryLock::acquire(root, "教材库正在使用，请重试").map_err(|e| {
            if e.kind() == std::io::ErrorKind::Other {
                err(e)
            } else {
                problem(ROOT_ACCESS, e)
            }
        })?;
        let vault = root.join("Vault");
        folder(&vault).map_err(|e| {
            if vault.symlink_metadata().is_ok() {
                problem(INDEX_WRITE,e)
            } else {
                problem("学习目录无法创建 Vault。请检查上级学习目录（默认 Lectio）的写入权限和剩余空间后重试。",e)
            }
        })?;
        folder(&vault.join("packages")).map_err(|e| problem(RECORD_READ, e))?;
        folder(&root.join("Library"))
            .map_err(|e| problem("书库副本目录无法访问。请检查 Library 的权限。", e))?;
        let format = vault.join("vault.json");
        match read_optional(&format).map_err(|e| problem(ROOT_ACCESS, e))? {
            Some(bytes) => {
                let meta: Value = serde_json::from_slice(&bytes)
                    .map_err(|_| "学习目录中的 Vault 标识损坏，请检查 vault.json。")?;
                if meta["format"] != "lectio-vault" || meta["version"] != 1 {
                    return Err("学习目录中的数据版本暂不支持，请保留原文件。".into());
                }
            }
            None => atomic_write(&format, br#"{"format":"lectio-vault","version":1}"#)
                .map_err(|e| problem(INDEX_WRITE, e))?,
        }
        Ok(guard)
    }

    fn lock(root: &Path) -> Outcome<Self> {
        let guard = Self::acquire_root(root)?;
        let catalog = recovery::load(root)?;
        Ok(Self {
            root: root.to_owned(),
            catalog,
            _guard: guard,
        })
    }

    fn prepare_index(&self, catalog: &Catalog) -> Outcome<Staged> {
        Staged::new(
            &self.root.join("Vault"),
            &serde_json::to_vec_pretty(catalog).map_err(err)?,
        )
        .map_err(|e| problem(INDEX_WRITE, e))
    }

    fn publish_index(&self, index: Staged) -> Outcome<()> {
        let vault = self.root.join("Vault");
        index
            .publish(&vault.join("library.json"))
            .map_err(|e| problem(INDEX_WRITE, e))?;
        File::open(vault)
            .and_then(|d| d.sync_all())
            .map_err(|e| problem(INDEX_SYNC, e))
    }

    fn write(&self) -> Outcome<()> {
        self.publish_index(self.prepare_index(&self.catalog)?)?;
        self.mirror();
        Ok(())
    }

    fn list(&self) -> Outcome<String> {
        let mut info = serde_json::to_value(&self.catalog).map_err(err)?;
        info["root"] = json!(self.root);
        info["extraCopies"] = json!(recovery::extra_copies(&self.root, &self.catalog));
        let loose = recovery::loose_copies(&self.root, &self.catalog);
        if !loose.is_empty() {
            info["looseCopies"] = serde_json::to_value(loose).map_err(err)?;
        }
        if let Some(directory) = std::env::current_exe()
            .ok()
            .and_then(|v| v.parent().map(|p| p.join("Books")))
        {
            info["included"] = json!(copies(&directory));
        }
        serde_json::to_string(&info).map_err(err)
    }

    fn package(&self, k: &str) -> Outcome<PathBuf> {
        Ok(self
            .root
            .join("Library")
            .join(format!("{}.lectio", checked(k)?)))
    }

    fn state(&self, k: &str) -> Outcome<PathBuf> {
        Ok(self.root.join("Vault/packages").join(checked(k)?))
    }

    // A registered edition owns a record directory even before the first save.
    // A missing directory must not turn into an apparently clean first launch.
    fn records(&self, entry: &Entry) -> Outcome<PathBuf> {
        let state = self.state(&entry.key)?;
        let trouble = |message: &str| {
            format!(
                "学习记录无法打开。《{}》{} {message}。请退出应用并从备份恢复，保留其他文件。\nVault/packages/{}",
                entry.title, entry.version, entry.key
            )
        };
        match state.symlink_metadata() {
            Ok(meta) if meta.is_dir() => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                return Err(trouble("缺少本册学习目录"));
            }
            _ => return Err(trouble("本册学习目录不可访问或为链接")),
        }
        if entry.recorded
            && state
                .join("state.json")
                .symlink_metadata()
                .is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound)
        {
            return Err(trouble("缺少 state.json"));
        }
        Ok(state)
    }

    fn read_fault(entry: &Entry, e: std::io::Error) -> String {
        format!(
            "学习记录无法打开。《{}》{} 请保留原文件。{e}\nVault/packages/{}",
            entry.title, entry.version, entry.key
        )
    }

    fn find(&self, k: &str) -> Outcome<&Entry> {
        self.catalog
            .books
            .iter()
            .find(|e| e.key == k)
            .ok_or_else(|| "教材已不在书库中".into())
    }

    fn archive(&mut self, k: &str, archived: bool) -> Outcome<String> {
        let entry = self
            .catalog
            .books
            .iter_mut()
            .find(|e| e.key == k)
            .ok_or("未找到该教材")?;
        entry.archived = archived;
        if archived && self.catalog.selected.as_deref() == Some(k) {
            self.catalog.selected = None;
        }
        self.write()?;
        self.list()
    }

    fn verified_book(&self, k: &str) -> Outcome<Value> {
        let entry = self.find(k)?;
        if entry.archived {
            return Err("请先将教材移回书库".into());
        }
        let data = verified(&self.package(k)?, k)?.ok_or(DAMAGED)?;
        let package = parse_package(&data)?;
        if package["book"]["id"] != entry.id || package["book"]["version"] != entry.version {
            return Err("教材与书库登记不符，请重新添加原文件".into());
        }
        Ok(package)
    }
    fn check_session(entry: &Entry, store: &Store<'_>) -> Outcome<()> {
        let session = store.session();
        if (!session.state.is_null() && !evidence::edition(session.state, entry))
            || session
                .evidence
                .iter()
                .any(|event| !evidence::belongs(event, entry))
        {
            return Err(Self::read_fault(
                entry,
                std::io::Error::other("学习记录与当前教材版本不符。"),
            ));
        }
        Ok(())
    }

    fn activate(&mut self, k: &str) -> Outcome<String> {
        let package = self.verified_book(k)?;
        let entry = self.find(k)?;
        let state = self.records(entry)?;
        let store = Store::registered(&state).map_err(|e| Self::read_fault(entry, e))?;
        Self::check_session(entry, &store)?;
        let session = store.session();
        if !store.pending().is_empty() {
            evidence::batch(
                &package["book"],
                &session.state["progress"][&entry.id],
                store.pending(),
            )
            .map_err(|e| Self::read_fault(entry, std::io::Error::other(e)))?;
        }
        let recovery = store
            .recovery_id()
            .map_err(|e| Self::read_fault(entry, e))?;
        if self.catalog.selected.as_deref() != Some(k) {
            self.catalog.selected = Some(k.to_owned());
            self.write()?;
        }
        #[derive(Serialize)]
        struct Volume<'a> {
            recovery: Option<String>,
            package: &'a Value,
            session: Session<'a>,
            preferences: &'a Value,
            revision: u64,
        }
        serde_json::to_string(&Volume {
            recovery,
            package: &package,
            session,
            preferences: &self.catalog.preferences,
            revision: store.revision(),
        })
        .map_err(err)
    }

    fn finish_recovery(&self, k: &str, id: &str) -> Outcome<()> {
        let entry = self.find(k)?;
        if entry.archived {
            return Err("教材已归档，请重新打开".into());
        }
        let state = self.records(entry)?;
        Store::registered(&state)
            .and_then(|store| store.confirm(id))
            .map_err(|e| Self::read_fault(entry, e))
    }

    fn save(&mut self, k: &str, revision: u64, state: &str, events: &str) -> Outcome<String> {
        let entry = self.find(k)?;
        if entry.archived {
            return Err("教材已归档，请重新打开".into());
        }
        let mut prefs = json!({});
        let mut value: Value = serde_json::from_str(state).map_err(err)?;
        if !evidence::edition(&value, entry) {
            return Err("不能将一册教材的进度写入另一册".into());
        }
        for field in ["scale", "appearance", "interactive", "expanded", "quiet"] {
            prefs[field] = value[field].clone();
        }
        value["editionKey"] = json!(k);
        let incoming: Vec<Value> = serde_json::from_str(events).map_err(err)?;
        if !incoming.is_empty() {
            if incoming
                .iter()
                .any(|event| !evidence::belongs(event, entry))
            {
                return Err("学习记录中有不属于当前教材的正式测评。".into());
            }
            let bytes = verified(&self.package(k)?, k)?.ok_or(DAMAGED)?;
            let package = parse_package(&bytes)?;
            evidence::batch(&package["book"], &value["progress"][&entry.id], &incoming)?;
        }
        // Do not advance the session when a global preference cannot be saved.
        let location = self.records(entry)?;
        let index = if self.catalog.preferences != prefs || !entry.recorded {
            let mut next = self.catalog.clone();
            if let Some(slot) = next.books.iter_mut().find(|v| v.key == k) {
                slot.recorded = true;
            }
            next.preferences = prefs.clone();
            Some(self.prepare_index(&next)?)
        } else {
            None
        };
        let changed = index.is_some();
        let vault = self.root.join("Vault");
        let saved = Store::persist(
            &location,
            revision,
            value,
            incoming,
            |prior, state, ids| {
                if !prior.is_null() && !evidence::edition(prior, entry) {
                    return Err(std::io::Error::other(
                        "学习记录与教材版本不符，请检查本书的学习目录。",
                    ));
                }
                evidence::check_drafts(state, entry, ids)
            },
            || {
                if let Some(index) = index {
                    index
                        .publish(&vault.join("library.json"))
                        .map_err(|e| std::io::Error::other(problem(INDEX_WRITE, e)))?;
                }
                Ok(())
            },
        )
        .map_err(|e| {
            if e.to_string().starts_with("学习记录") || e.to_string().starts_with("书库索引")
            {
                return err(e);
            }
            problem(
                "学习记录无法保存。请检查 Vault/packages 下的记录和写入权限后重试。",
                e,
            )
        })?;
        if changed {
            if let Some(slot) = self.catalog.books.iter_mut().find(|v| v.key == k) {
                slot.recorded = true;
            }
            self.catalog.preferences = prefs;
            File::open(vault)
                .and_then(|d| d.sync_all())
                .map_err(|e| problem(INDEX_SYNC, e))?;
            self.mirror();
        }
        Ok(saved.to_string())
    }
}

fn import_from(root: &Path, path: &Path, expected: Option<(&str, &str)>) -> Outcome<String> {
    let bytes = raw(path)?;
    let package = parse_package(&bytes)?;
    let entry = Entry::from(&package, key(&bytes));
    let mut library = Library::lock(root)?;
    if let Some((k, action)) = expected {
        if entry.key != k {
            return Err("文件在预览后已更改，请重新选择".into());
        }
        library.install(entry, &bytes, action)
    } else {
        let plan = library.preview(&entry)?;
        let copy_only = plan.action == "add"
            && verified(&library.package(&entry.key)?, &entry.key)?.is_some()
            && !library
                .state(&entry.key)?
                .join("state.json")
                .try_exists()
                .map_err(|e| problem(INDEX_READ, e))?;
        let mut preview = json!({"entry":entry,"action":plan.action,"manifest":package["manifest"],"copyOnly":copy_only});
        if let Some(previous) = plan.previous {
            preview["previous"] = json!(previous);
            preview["confirmation"] = json!(plan.confirmation);
        }
        serde_json::to_string(&preview).map_err(err)
    }
}

async fn task(f: impl FnOnce(&Path) -> Outcome<String> + Send + 'static) -> Outcome<String> {
    let root = directory()?;
    blocking(move || f(&root)).await.map_err(err)?
}

/// The desktop app owns the library. A lesson never receives these functions.
#[module]
pub struct Desktop;

#[module]
impl Desktop {
    /// List local and archived editions without loading their lesson bodies.
    pub async fn catalog() -> Result<String, String> {
        task(|root| {
            let library = Library::lock(root)?;
            library.recover_imports()?;
            library.list()
        })
        .await
    }

    /// User-initiated recovery, never invoked by book input.
    pub async fn restore_library() -> Result<String, String> {
        task(Library::restore_catalog).await
    }

    /// Local data location for recovery even if the catalog cannot be read.
    pub fn data_path() -> Result<String, String> {
        Ok(directory()?.to_string_lossy().into_owned())
    }

    /// The only folder the desktop UI can reveal. Neither a book nor JS
    /// supplies a path to the system file manager.
    pub async fn reveal_library() -> Result<bool, String> {
        let root = directory()?;
        folder(&root)?;
        Ok(nsh_core::prelude::open_path(root).await.is_ok())
    }

    /// Validate a selected local file without installing it.
    pub async fn inspect_file(path: String) -> Result<String, String> {
        task(move |root| import_from(root, &input_file(&path)?, None)).await
    }

    /// Recheck the exact edition and operation. For a switch pass the
    /// inspection's confirmation value as action, never a bare recovery name.
    pub async fn add_file(path: String, key: String, action: String) -> Result<String, String> {
        task(move |root| import_from(root, &input_file(&path)?, Some((&key, &action)))).await
    }

    /// Change library visibility while keeping files and study data.
    pub async fn archive_book(key: String, archive: bool) -> Result<String, String> {
        task(move |root| Library::lock(root)?.archive(&key, archive)).await
    }

    /// Verify and open a single local edition with its saved session.
    pub async fn read_book(key: String) -> Result<String, String> {
        task(move |root| Library::lock(root)?.activate(&key)).await
    }

    /// Return only validated content. No activation, session or writes to the learner journal.
    pub async fn temporary_book(key: String) -> Result<String, String> {
        task(move |root| {
            serde_json::to_string(&Library::lock(root)?.verified_book(&key)?).map_err(err)
        })
        .await
    }

    /// Project pending answers only after the host has replayed the frozen book.
    pub async fn finish_recovery(key: String, candidate: String) -> Result<String, String> {
        task(move |root| {
            Library::lock(root)?.finish_recovery(&key, &candidate)?;
            Ok(candidate)
        })
        .await
    }

    /// Wait for durable evidence before revealing a result, even during shutdown.
    pub fn persist(
        key: String,
        revision: String,
        state: String,
        events: String,
    ) -> Result<String, String> {
        Library::lock(&directory()?)?.save(&key, revision.parse().map_err(err)?, &state, &events)
    }
}

#[cfg(test)]
mod tests;
