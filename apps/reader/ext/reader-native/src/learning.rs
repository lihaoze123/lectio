//! Shared crash-safe snapshot and evidence store. The Learning module is for Learning.tsx. Only the trusted host can select a data directory.
use nsh_core::prelude::module;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cell::Cell;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Error, ErrorKind, Write};
use std::path::{Path, PathBuf};

const STATE: &str = "state.json";
const EVIDENCE: &str = "evidence.jsonl";

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Snapshot {
    format: u8,
    revision: u64,
    state: Value,
    evidence_ids: Vec<String>,
    // A committed batch awaiting projection into the separate JSONL file.
    pending: Vec<Value>,
}

impl Snapshot {
    fn read(path: &Path) -> io::Result<Self> {
        let Some(bytes) = read_optional(path)? else {
            return Ok(Self {
                format: 1,
                revision: 0,
                state: Value::Null,
                evidence_ids: vec![],
                pending: vec![],
            });
        };
        let saved: Self = serde_json::from_slice(&bytes)
            .map_err(|_| Error::other("学习现场损坏，请保留 state.json 并检查文件"))?;
        if saved.format != 1 || saved.revision == 0 || !saved.state.is_object() {
            return Err(Error::other("学习现场格式无效或版本不支持"));
        }
        Ok(saved)
    }
}

pub(super) fn read_optional(path: &Path) -> io::Result<Option<Vec<u8>>> {
    match path.symlink_metadata() {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
        Ok(meta) if meta.is_file() => fs::read(path).map(Some),
        Ok(_) => Err(Error::other("学习记录必须是普通文件")),
    }
}

fn event_id(event: &Value) -> io::Result<&str> {
    event["id"]
        .as_str()
        .filter(|id| !id.trim().is_empty())
        .ok_or_else(|| Error::other("作答记录缺少有效的提交 ID"))
}

#[derive(Default)]
struct Events {
    by_id: HashMap<String, usize>,
    items: Vec<Value>,
    // Only a pending batch can explain a partial last line.
    tail: Vec<u8>,
}

impl Events {
    fn push(&mut self, event: Value) -> io::Result<()> {
        let id = event_id(&event)?;
        if let Some(&index) = self.by_id.get(id) {
            if self.items[index] != event {
                return Err(Error::other(
                    "学习记录中同一提交编号对应不同作答，已停止写入。",
                ));
            }
        } else {
            self.by_id.insert(id.to_owned(), self.items.len());
            self.items.push(event);
        }
        Ok(())
    }

    fn read(path: &Path, pending: bool) -> io::Result<Self> {
        let mut events = Self::default();
        if let Some(bytes) = read_optional(path)? {
            for (index, line) in bytes.split_inclusive(|&b| b == b'\n').enumerate() {
                let number = index + 1;
                if !line.ends_with(b"\n") {
                    if !pending {
                        return Err(Error::other(format!("作答记录第 {number} 行不完整")));
                    }
                    events.tail = line.to_owned();
                    break;
                }
                let event = serde_json::from_slice(line)
                    .map_err(|_| Error::other(format!("作答记录第 {number} 行损坏")))?;
                events.push(event)?;
            }
        }
        Ok(events)
    }
}

pub(super) fn unique_name() -> String {
    // Different threads may observe the very same clock tick.
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(0);
    format!(
        "{}-{}-{}",
        std::process::id(),
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    )
}

pub(super) fn write_new(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut options = OpenOptions::new();
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut f = options.write(true).create_new(true).open(path)?;
    // Only remove a partial file after our exclusive create succeeded.
    if let Err(error) = f.write_all(bytes).and_then(|_| f.sync_all()) {
        let _ = fs::remove_file(path);
        return Err(error);
    }
    Ok(())
}

// Cache only the identity of a fully checked file pair, never personal data.
// A changed stamp, a new process, a pending batch or a repeated ID requires
// full verification. Directory locks and revisions are always checked.
#[cfg(unix)]
mod validation {
    use std::os::unix::fs::MetadataExt;
    use std::sync::Mutex;

    use super::*;

    #[derive(PartialEq)]
    struct Stamp {
        device: u64,
        inode: u64,
        size: u64,
        changed: (i64, i64),
    }

    impl Stamp {
        fn read(path: PathBuf) -> Option<Self> {
            let m = path.symlink_metadata().ok()?;
            (m.is_file() && m.nlink() == 1).then(|| Self {
                device: m.dev(),
                inode: m.ino(),
                size: m.len(),
                changed: (m.ctime(), m.ctime_nsec()),
            })
        }
    }

    static LAST: Mutex<Option<[Stamp; 2]>> = Mutex::new(None);

    fn pair(dir: &Path) -> Option<[Stamp; 2]> {
        Some([
            Stamp::read(dir.join(STATE))?,
            Stamp::read(dir.join(EVIDENCE))?,
        ])
    }

    pub(super) fn remember(dir: &Path) {
        let checked = pair(dir);
        if let Ok(mut last) = LAST.lock() {
            *last = checked;
        }
    }

    pub(super) fn unchanged(dir: &Path) -> bool {
        pair(dir).is_some_and(|now| LAST.lock().is_ok_and(|last| last.as_ref() == Some(&now)))
    }
}

#[cfg(not(unix))]
mod validation {
    use super::Path;
    pub(super) fn remember(_: &Path) {}
    pub(super) fn unchanged(_: &Path) -> bool {
        false
    }
}

fn journal(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.append(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    match path.symlink_metadata() {
        Err(e) if e.kind() == ErrorKind::NotFound => options.create_new(true).open(path),
        Err(e) => Err(e),
        Ok(meta) if !meta.is_file() => Err(Error::other("作答记录必须是普通文件")),
        Ok(meta) => {
            let file = options.open(path)?;
            // Replacing a JSONL used to break links. In-place append must
            // instead refuse aliases, including links to unrelated files.
            #[cfg(unix)]
            {
                use std::os::unix::fs::MetadataExt;
                let opened = file.metadata()?;
                if opened.nlink() != 1 || opened.ino() != meta.ino() || opened.dev() != meta.dev() {
                    return Err(Error::other("作答记录有其他链接或已被替换，请检查原文件"));
                }
            }
            Ok(file)
        }
    }
}

#[derive(Serialize)]
pub(super) struct Session<'a> {
    pub(super) state: &'a Value,
    pub(super) evidence: &'a [Value],
}

// Linux flock attaches to the open file description. A concurrently
// spawned process may inherit a duplicate until exec closes it. Explicit
// unlock prevents a spurious busy error during that interval.
pub(super) struct DirectoryLock(File);

impl DirectoryLock {
    pub(super) fn acquire(dir: &Path, busy: &'static str) -> io::Result<Self> {
        Self::lock_file(File::open(dir)?, busy)
    }
    pub(super) fn lock_file(file: File, busy: &'static str) -> io::Result<Self> {
        match file.try_lock() {
            Ok(()) => Ok(Self(file)),
            Err(std::fs::TryLockError::WouldBlock) => Err(Error::other(busy)),
            Err(std::fs::TryLockError::Error(e)) => Err(e),
        }
    }
}

impl Drop for DirectoryLock {
    fn drop(&mut self) {
        let _ = self.0.unlock();
    }
}

// Linux flock on the enclosing directory survives atomic snapshot replacement.
pub(super) struct Store<'a> {
    dir: &'a Path,
    lock: DirectoryLock,
    snapshot: Snapshot,
    events: Events,
    projected: usize,
}

impl<'a> Store<'a> {
    pub(super) fn open(dir: &'a Path) -> io::Result<Self> {
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
        builder.recursive(true).create(dir)?;
        // Only the historical playground has no edition host. Formal books
        // must first pass both the native checks and the host replay.
        let mut store = Self::registered(dir)?;
        store.project()?;
        Ok(store)
    }

    // Only a new import or the standalone prototype may create a directory.
    pub(super) fn registered(dir: &'a Path) -> io::Result<Self> {
        Self::acquire(dir, None)
    }

    // A write-only handle cannot escape or accidentally supply a partial load.
    pub(super) fn persist(
        dir: &'a Path,
        expected: u64,
        state: Value,
        incoming: Vec<Value>,
        validate: impl FnOnce(&Value, &Value, &[String]) -> io::Result<()>,
        publish_index: impl FnOnce() -> io::Result<()>,
    ) -> io::Result<u64> {
        let mut store = Self::acquire(dir, Some(&incoming))?;
        if !store.snapshot.pending.is_empty() {
            // Only the exact, already validated submission may retry an
            // interrupted write. A subsequent unrelated save must not append it.
            if incoming != store.snapshot.pending || state != store.snapshot.state {
                return Err(Error::other(
                    "学习记录有待核对的作答，请重新打开本册完成恢复。",
                ));
            }
            validate(&store.snapshot.state, &state, &store.snapshot.evidence_ids)?;
            store.project()?;
            publish_index()?;
            return Ok(store.snapshot.revision);
        }
        store.commit(expected, state, incoming, validate, publish_index)
    }

    fn acquire(dir: &'a Path, batch: Option<&[Value]>) -> io::Result<Self> {
        if !dir.symlink_metadata()?.is_dir() {
            return Err(Error::other("学习目录不能是符号链接"));
        }
        let lock = DirectoryLock::acquire(dir, "学习记录正在使用中，请重试")?;
        let snapshot = Snapshot::read(&dir.join(STATE))?;
        if let Some(batch) = batch
            && snapshot.pending.is_empty()
            && validation::unchanged(dir)
        {
            let ids: HashSet<_> = batch.iter().map(event_id).collect::<io::Result<_>>()?;
            if ids.is_empty()
                || !snapshot
                    .evidence_ids
                    .iter()
                    .any(|id| ids.contains(id.as_str()))
            {
                return Ok(Self {
                    dir,
                    lock,
                    snapshot,
                    events: Events::default(),
                    projected: 0,
                });
            }
        }
        let events = Events::read(&dir.join(EVIDENCE), !snapshot.pending.is_empty())?;
        let mut store = Self {
            dir,
            lock,
            snapshot,
            events,
            projected: 0,
        };
        store.prepare()?;
        if store.snapshot.pending.is_empty() {
            validation::remember(dir);
        }
        Ok(store)
    }

    fn replace(&self, name: &str, bytes: &[u8]) -> io::Result<()> {
        let tmp = self.dir.join(format!(".{name}.{}.tmp", unique_name()));
        write_new(&tmp, bytes)?;
        if let Err(e) = fs::rename(&tmp, self.dir.join(name)) {
            let _ = fs::remove_file(tmp);
            return Err(e);
        }
        self.lock.0.sync_all()
    }

    fn write_snapshot(&self) -> io::Result<()> {
        self.replace(STATE, &serde_json::to_vec_pretty(&self.snapshot)?)
    }

    // The durable snapshot is the commit point. The journal must contain
    // the previous records followed by a prefix of exactly that committed batch.
    fn prepare(&mut self) -> io::Result<()> {
        let ids = &self.snapshot.evidence_ids;
        let pending = &self.snapshot.pending;
        let disk = self.events.items.len();
        let prefix = ids
            .len()
            .checked_sub(pending.len())
            .ok_or_else(|| Error::other("待恢复作答数量无效"))?;
        if !(prefix..=ids.len()).contains(&disk)
            || self
                .events
                .items
                .iter()
                .zip(ids)
                .any(|(event, id)| event["id"] != *id)
            || pending
                .iter()
                .zip(&ids[prefix..])
                .any(|(event, id)| event["id"] != *id)
        {
            let reason = if !self.dir.join(STATE).try_exists()? {
                "缺少 state.json，请恢复对应的学习现场"
            } else if !self.dir.join(EVIDENCE).try_exists()? {
                "缺少 evidence.jsonl，请恢复对应的作答记录"
            } else {
                "作答记录与学习现场不一致，请检查 state.json 和 evidence.jsonl"
            };
            return Err(Error::other(reason));
        }
        if pending.is_empty() {
            return Ok(());
        }
        for event in pending {
            self.events.push(event.clone())?;
        }
        if self.events.items.len() != ids.len() {
            return Err(Error::other("待恢复作答 ID 重复"));
        }
        self.projected = disk - prefix;
        Ok(())
    }
    pub(super) fn pending(&self) -> &[Value] {
        &self.snapshot.pending
    }
    // Bind the host's verdict to the exact candidate it inspected. The
    // directory lock is released while the UI validates frozen questions.
    pub(super) fn recovery_id(&self) -> io::Result<Option<String>> {
        use sha2::{Digest, Sha256};
        if self.pending().is_empty() {
            return Ok(None);
        }
        let mut hash = Sha256::new();
        hash.update(serde_json::to_vec(&(&self.snapshot, self.projected))?);
        for row in &self.events.items {
            hash.update(serde_json::to_vec(row)?);
            hash.update(b"\n");
        }
        hash.update(&self.events.tail);
        Ok(Some(
            hash.finalize().iter().map(|v| format!("{v:02x}")).collect(),
        ))
    }
    pub(super) fn confirm(mut self, id: &str) -> io::Result<()> {
        if self.recovery_id()?.as_deref() != Some(id) {
            return Err(Error::other("学习记录在核对时已改变，请重新打开本册。"));
        }
        self.project()
    }
    fn project(&mut self) -> io::Result<()> {
        if self.snapshot.pending.is_empty() {
            return Ok(());
        }
        let file = journal(&self.dir.join(EVIDENCE))?;
        self.finish_batch(file, self.projected)?;
        validation::remember(self.dir);
        Ok(())
    }

    fn finish_batch(&mut self, mut file: File, projected: usize) -> io::Result<()> {
        let mut bytes = Vec::new();
        for event in &self.snapshot.pending[projected..] {
            serde_json::to_writer(&mut bytes, event)?;
            bytes.push(b'\n');
        }
        let missing = bytes
            .strip_prefix(self.events.tail.as_slice())
            .ok_or_else(|| Error::other("作答记录末行与待恢复内容不一致，原文件已保留"))?;
        file.write_all(missing)?;
        file.sync_all()?;
        self.lock.0.sync_all()?;
        self.snapshot.pending.clear();
        self.write_snapshot()
    }

    pub(super) fn revision(&self) -> u64 {
        self.snapshot.revision
    }

    pub(super) fn session(&self) -> Session<'_> {
        Session {
            state: &self.snapshot.state,
            evidence: &self.events.items,
        }
    }

    pub(super) fn load(&self) -> io::Result<String> {
        Ok(serde_json::to_string(&self.session())?)
    }

    pub(super) fn save(self, expected: u64, state: &str, evidence: &str) -> io::Result<u64> {
        self.commit(
            expected,
            serde_json::from_str(state)?,
            serde_json::from_str(evidence)?,
            |_, _, _| Ok(()),
            || Ok(()),
        )
    }

    fn commit(
        mut self,
        expected: u64,
        state: Value,
        incoming: Vec<Value>,
        validate: impl FnOnce(&Value, &Value, &[String]) -> io::Result<()>,
        publish_index: impl FnOnce() -> io::Result<()>,
    ) -> io::Result<u64> {
        if !state.is_object() {
            return Err(Error::other("学习现场需要 JSON 对象"));
        }
        for event in incoming {
            let id = event_id(&event)?.to_owned();
            let previous = self.events.items.len();
            if let Err(error) = self.events.push(event.clone()) {
                // Keep the conflicting proposal apart from confirmed answers.
                use sha2::{Digest, Sha256};
                let bytes = serde_json::to_vec_pretty(&event)?;
                let path = self.dir.join(format!(
                    "conflict-{}.json",
                    Sha256::digest(&bytes)
                        .iter()
                        .map(|v| format!("{v:02x}"))
                        .collect::<String>()
                ));
                if read_optional(&path)?.as_deref() != Some(bytes.as_slice()) {
                    write_new(&path, &bytes)?;
                }
                self.lock.0.sync_all()?;
                return Err(error);
            }
            if self.events.items.len() > previous {
                self.snapshot.evidence_ids.push(id);
                self.snapshot.pending.push(event);
            }
        }
        validate(&self.snapshot.state, &state, &self.snapshot.evidence_ids)?;
        if state == self.snapshot.state && self.snapshot.pending.is_empty() {
            publish_index()?;
            return Ok(self.snapshot.revision);
        }
        if expected != self.snapshot.revision {
            return Err(Error::other("学习记录有更新，请重新打开后继续"));
        }
        self.snapshot.revision = expected
            .checked_add(1)
            .ok_or_else(|| Error::other("学习记录版本超出范围"))?;
        let previous = std::mem::replace(&mut self.snapshot.state, state);
        if self.snapshot.pending.is_empty() {
            self.write_snapshot()?;
            // A preference change can be cancelled after a failed rename.
            // Restore its prior revision before releasing either lock.
            if let Err(e) = publish_index() {
                if expected == 0 {
                    fs::remove_file(self.dir.join(STATE))?;
                    self.lock.0.sync_all()?;
                } else {
                    self.snapshot.state = previous;
                    self.snapshot.revision = expected;
                    self.write_snapshot()?;
                }
                return Err(e);
            }
        } else {
            let file = journal(&self.dir.join(EVIDENCE)).map_err(|e| {
                Error::other(format!(
                    "学习记录无法保存。请检查 evidence.jsonl 的写入权限和磁盘空间。\n{e}"
                ))
            })?;
            self.write_snapshot()?;
            self.finish_batch(file, 0)?;
            // Never undo a committed answer. A retry is idempotent and
            // publishes any outstanding preference with the same revision.
            publish_index()?;
        }
        validation::remember(self.dir);
        Ok(self.snapshot.revision)
    }
}

fn directory() -> io::Result<PathBuf> {
    if let Some(dir) = std::env::var_os("LECTIO_LEARNING_DIR") {
        let path = PathBuf::from(dir);
        if !path.is_absolute() || path.parent().is_none() {
            return Err(Error::other("请指定独立的学习目录绝对路径"));
        }
        return Ok(path);
    }
    nsh_core::data_dir()
        .map(|p| p.join("learning-prototype"))
        .ok_or_else(|| Error::other("无法访问应用数据目录"))
}

// One independent Learning.tsx root per JS thread. Reject a stale process even
// when its write does not overlap the lock of the process that updated the file.
thread_local! {
    static REVISION: Cell<Option<u64>> = const { Cell::new(None) };
}

/// Local state and original submissions of the bundled learning prototype.
#[module]
pub struct Learning;

#[module]
impl Learning {
    /// Return JSON containing state (null on first use) and evidence in commit order.
    pub fn learning_load() -> Result<String, String> {
        REVISION.set(None);
        let path = directory().map_err(|e| e.to_string())?;
        let store = Store::open(&path).map_err(|e| e.to_string())?;
        let json = store.load().map_err(|e| e.to_string())?;
        REVISION.set(Some(store.snapshot.revision));
        Ok(json)
    }

    /// Save one state object and a JSON array of newly confirmed events. Throws on error.
    pub fn learning_save(state: String, evidence: String) -> Result<String, String> {
        let revision = REVISION.get().ok_or("请先读取学习记录")?;
        let path = directory().map_err(|e| e.to_string())?;
        let saved = Store::open(&path)
            .and_then(|store| store.save(revision, &state, &evidence))
            .map_err(|e| e.to_string())?;
        REVISION.set(Some(saved));
        Ok(String::new())
    }
}

#[cfg(test)]
mod tests;
