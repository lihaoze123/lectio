//! Publish the index last, while holding the library lock. Staging both files
//! first keeps permission and space failures out of the commit window.
use super::*;
use std::io::{self, ErrorKind};

const COPY_WRITE: &str = "书库副本无法保存。请检查 Library 的写入权限和剩余空间后重试。";
const COPY_READ: &str = "书库副本无法读取。请检查 Library 的读取权限后重试。";
const RECORD_WRITE: &str = "学习记录无法创建。请检查 Vault/packages 的写入权限和剩余空间后重试。";

pub(super) const DAMAGED: &str = "书库副本已损坏或缺失。请重新添加原文件以修复。学习记录已保留。";
pub(super) const INDEX_WRITE: &str = "书库索引无法保存。请检查 Vault 的写入权限和剩余空间后重试。";
pub(super) const INDEX_SYNC: &str = "书库索引已更新，但无法确认写入磁盘。请重新打开教材库核对。";

pub(super) fn problem(message: &str, cause: impl std::fmt::Display) -> String {
    format!("{message}\n{cause}")
}

// A missing or invalid copy can be repaired. A read failure is not proof
// that a copy has changed, and must never authorize replacing it.
pub(super) fn verified(path: &Path, k: &str) -> Outcome<Option<Vec<u8>>> {
    match path.symlink_metadata() {
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(problem(COPY_READ, e)),
        Ok(meta) if !meta.is_file() => return Err(problem(COPY_READ, "副本必须是普通文件")),
        Ok(_) => {}
    }
    match lectio_protocol::read_bytes_detailed(path) {
        Ok(bytes) => Ok((key(&bytes) == k).then_some(bytes)),
        Err(e) if e.code == "PACKAGE_LIMIT" => Ok(None),
        Err(e) => Err(problem(COPY_READ, e)),
    }
}

pub(super) struct Staged(PathBuf);

impl Staged {
    pub(super) fn new(dir: &Path, bytes: &[u8]) -> io::Result<Self> {
        let path = dir.join(format!(".{}.tmp", unique_name()));
        write_new(&path, bytes)?;
        Ok(Self(path))
    }

    pub(super) fn publish(self, dest: &Path) -> io::Result<()> {
        fs::rename(&self.0, dest)
    }
}

impl Drop for Staged {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn sync(dir: &Path) -> io::Result<()> {
    File::open(dir)?.sync_all()
}

// A temporary hard link identifies precisely the file we published. Even
// after a crash, never infer ownership from a file name or its contents.
#[cfg(unix)]
fn same_file(a: &Path, b: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    match (a.symlink_metadata(), b.symlink_metadata()) {
        (Ok(a), Ok(b)) => a.is_file() && b.is_file() && a.dev() == b.dev() && a.ino() == b.ino(),
        _ => false,
    }
}

#[cfg(not(unix))]
fn same_file(_a: &Path, _b: &Path) -> bool {
    false
}

impl Library {
    pub(super) fn recover_imports(&self) -> Outcome<()> {
        let dir = self.root.join("Library");
        for item in fs::read_dir(&dir).map_err(|e| problem(COPY_READ, e))? {
            let item = item.map_err(|e| problem(COPY_READ, e))?;
            let name = item.file_name();
            let Some(k) = name
                .to_str()
                .and_then(|v| v.strip_prefix(".adding-"))
                .and_then(|v| checked(v).ok())
            else {
                continue;
            };
            let marker = item.path();
            let dest = self.package(k)?;
            if self.find(k).is_err() && same_file(&marker, &dest) {
                fs::remove_file(&dest).map_err(|e| problem(COPY_WRITE, e))?;
            }
            fs::remove_file(&marker).map_err(|e| problem(COPY_WRITE, e))?;
            sync(&dir).map_err(|e| problem(COPY_WRITE, e))?;
        }
        Ok(())
    }

    pub(super) fn install(
        &mut self,
        entry: Entry,
        bytes: &[u8],
        confirmation: &str,
    ) -> Outcome<String> {
        self.recover_imports()?;
        let plan = self.preview(&entry)?;
        if confirmation != plan.confirmation || key(bytes) != entry.key {
            return Err("教材或书库已经变化，请重新选择文件".into());
        }
        let action = plan.action;
        let k = &entry.key;
        let dest = self.package(k)?;
        let dir = self.root.join("Library");
        let state = self.state(k)?;
        let vault = self.root.join("Vault");
        let mut next = self.catalog.clone();
        if let Some(same) = next.books.iter_mut().find(|e| e.key == *k) {
            self.records(same)?;
            // Re-adding an edition may repair its immutable copy, never its records.
            same.archived = false;
        } else {
            let mut recovered = entry.clone();
            recovery::remember(&self.root, std::slice::from_mut(&mut recovered));
            if recovered.recorded {
                self.records(&recovered)?;
            } else if state.symlink_metadata().is_ok_and(|m| m.is_dir()) {
                recovered.recorded = match state.join("state.json").symlink_metadata() {
                    Ok(_) => true,
                    Err(e) if e.kind() == ErrorKind::NotFound => false,
                    Err(e) => return Err(problem(INDEX_READ, e)),
                };
            }
            if let Some(previous) = plan.previous {
                // Only the registration moves. Both editions keep their own
                // immutable copy, snapshot and journal under the full digest.
                let slot = next
                    .books
                    .iter_mut()
                    .find(|b| b.key == previous.key)
                    .ok_or("教材已不在书库中")?;
                *slot = recovered;
                if next.selected.as_ref() == Some(&previous.key) {
                    next.selected = Some(k.clone());
                }
            } else {
                next.books.insert(0, recovered);
            }
        }
        let index = self.prepare_index(&next)?;
        let exists = dest.try_exists().map_err(|e| problem(COPY_READ, e))?;
        let fresh = !exists && self.find(k).is_err();
        let replacement = match action {
            "add" if exists => {
                if verified(&dest, k)?.is_none() {
                    return Err(
                        "书库副本与教材不符。已保留原文件，请检查 Library 中的同名文件。".into(),
                    );
                }
                None // A copy from an older, interrupted installation.
            }
            "add" | "repair" | "recoverRepair" => {
                Some(Staged::new(&dir, bytes).map_err(|e| problem(COPY_WRITE, e))?)
            }
            _ => None,
        };
        // Creation is exclusive. Only our own, still-empty directory is
        // eligible for removal if installation does not reach the index.
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
        let created = if action != "add" {
            false
        } else {
            match builder.create(&state) {
                Ok(()) => true,
                Err(e) if e.kind() == ErrorKind::AlreadyExists => false,
                Err(e) => return Err(problem(RECORD_WRITE, e)),
            }
        };
        let marker = dir.join(format!(".adding-{k}"));
        let mut backup = None;
        let mut linked = false;
        let result = (|| {
            let store = Store::registered(&state).map_err(|e| Self::read_fault(&entry, e))?;
            Self::check_session(&entry, &store)?;
            if !store.pending().is_empty() {
                let package = parse_package(bytes)?;
                evidence::batch(
                    &package["book"],
                    &store.session().state["progress"][&entry.id],
                    store.pending(),
                )
                .map_err(|e| Self::read_fault(&entry, std::io::Error::other(e)))?;
            }
            let probe = Staged::new(&state, b"").map_err(|e| problem(RECORD_WRITE, e))?;
            drop(probe);
            if created {
                sync(&vault.join("packages")).map_err(|e| problem(RECORD_WRITE, e))?;
            }
            if let Some(file) = replacement {
                if fresh {
                    file.publish(&marker).map_err(|e| problem(COPY_WRITE, e))?;
                    linked = true;
                    fs::hard_link(&marker, &dest).map_err(|e| problem(COPY_WRITE, e))?;
                } else {
                    if exists {
                        let path = dest.with_extension(format!("{}.bak", unique_name()));
                        fs::hard_link(&dest, &path).map_err(|e| problem(COPY_WRITE, e))?;
                        backup = Some(path);
                    }
                    file.publish(&dest).map_err(|e| problem(COPY_WRITE, e))?;
                }
                sync(&dir).map_err(|e| problem(COPY_WRITE, e))?;
            }
            index
                .publish(&vault.join("library.json"))
                .map_err(|e| problem(INDEX_WRITE, e))
        })();
        if let Err(e) = result {
            if created {
                let _ = fs::remove_dir(state);
            }
            if let Some(backup) = backup {
                fs::rename(backup, &dest).map_err(|e| problem(COPY_WRITE, e))?;
            }
            if linked {
                self.recover_imports()?;
            }
            return Err(e);
        }
        // Never roll back a visible index after a directory-sync error.
        self.catalog = next;
        sync(&vault).map_err(|e| problem(INDEX_SYNC, e))?;
        if linked {
            let _ = fs::remove_file(marker);
        }
        self.mirror();
        self.list()
    }
}
