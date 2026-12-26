//! Rebuild only on explicit request. Publication never changes a book, an
//! interrupted import marker, a learning record or the original damaged bytes.
use super::*;
use std::collections::HashSet;

const BROKEN: &str = "书库索引损坏。可以从本机备份和教材副本恢复，原文件会保留。";
const LOST: &str = "书库索引缺失。可以从本机备份和教材副本恢复。";
const BACKUP: &str = "library.backup.json";

fn decode(data: &[u8]) -> Outcome<Catalog> {
    let catalog: Catalog = serde_json::from_slice(data).map_err(|_| BROKEN)?;
    let mut hashes = HashSet::new();
    let mut editions = HashSet::new();
    for entry in &catalog.books {
        if checked(&entry.key).is_err()
            || !hashes.insert(&entry.key)
            || !editions.insert((&entry.id, &entry.version))
        {
            return Err(BROKEN.into());
        }
    }
    if catalog
        .selected
        .as_ref()
        .is_some_and(|v| !hashes.contains(v))
        || !(catalog.preferences.is_null() || catalog.preferences.is_object())
    {
        return Err(BROKEN.into());
    }
    Ok(catalog)
}

// A hint only. Never derive a path, edition or restoration decision from
// an unverified title or learning record. A short digest also works when
// both catalogues and the corresponding state have been damaged.
fn copy_hint(vault: &Path, hash: &str) -> String {
    let prefix = &hash[..12];
    let active = || -> Option<String> {
        let dir = vault.join("packages").join(hash);
        if !dir.symlink_metadata().ok()?.is_dir() {
            return None;
        }
        let file = dir.join("state.json");
        let meta = file.symlink_metadata().ok()?;
        if !meta.is_file() || meta.len() > 8 * 1024 * 1024 {
            return None;
        }
        let saved: Value = serde_json::from_slice(&read_optional(&file).ok()??).ok()?;
        if saved["format"] != 1 || saved["state"]["editionKey"] != hash {
            return None;
        }
        let name = saved["state"]["active"].as_str()?;
        if name.is_empty()
            || name.len() > 80
            || !name
                .bytes()
                .all(|ch| ch.is_ascii_alphanumeric() || b".-_".contains(&ch))
        {
            return None;
        }
        Some(name.to_owned())
    };
    match active() {
        Some(id) => format!("{id}（{prefix}）"),
        None => prefix.to_owned(),
    }
}

fn empty() -> Catalog {
    Catalog {
        selected: None,
        books: vec![],
        preferences: Value::Null,
    }
}

pub(super) fn candidates(root: &Path) -> Outcome<Vec<String>> {
    let books = root.join("Library");
    let mut out = vec![];
    // The installation directory survives loss of the copy. A snapshot
    // alone is a clue for choosing an original, never a book to open.
    for item in fs::read_dir(root.join("Vault/packages")).map_err(|e| problem(RECORD_READ, e))? {
        let entry = item.map_err(|e| problem(INDEX_READ, e))?;
        let name = entry.file_name();
        let Some(hash) = name.to_str().and_then(|s| checked(s).ok()) else {
            continue;
        };
        if !entry
            .file_type()
            .map_err(|e| problem(RECORD_READ, e))?
            .is_dir()
            || !books
                .join(format!(".adding-{hash}"))
                .symlink_metadata()
                .is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound)
        {
            continue;
        }
        let copy = books.join(format!("{hash}.lectio"));
        let eligible = match copy.symlink_metadata() {
            Ok(m) => m.is_file(),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => entry
                .path()
                .join("state.json")
                .symlink_metadata()
                .is_ok_and(|m| m.is_file()),
            Err(e) => return Err(problem(INDEX_READ, e)),
        };
        if eligible {
            out.push(hash.to_owned());
        }
    }
    out.sort();
    Ok(out)
}

// Only report an opportunity to repair. A valid primary index always
// governs which books are opened until the user asks for reconciliation.
pub(super) fn extra_copies(root: &Path, catalog: &Catalog) -> bool {
    let known = catalog
        .books
        .iter()
        .map(|b| b.key.as_str())
        .collect::<HashSet<_>>();
    candidates(root).is_ok_and(|items| items.iter().any(|k| !known.contains(k.as_str())))
}

#[derive(Serialize)]
pub(super) struct LooseCopy {
    file: PathBuf,
    entry: Entry,
}

// Discovery is separate from index recovery: these books have no learning
// directory. Only an explicit import may adopt one and start a new history.
pub(super) fn loose_copies(root: &Path, catalog: &Catalog) -> Vec<LooseCopy> {
    let books = root.join("Library");
    let records = root.join("Vault/packages");
    let Ok(files) = fs::read_dir(&books) else {
        return vec![];
    };
    let known: HashSet<_> = catalog.books.iter().map(|b| b.key.as_str()).collect();
    let absent = |path: &Path| {
        path.symlink_metadata()
            .is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound)
    };
    let mut loose = vec![];
    for item in files.flatten() {
        let name = item.file_name();
        let Some(hash) = name
            .to_str()
            .and_then(|s| s.strip_suffix(".lectio"))
            .and_then(|s| checked(s).ok())
        else {
            continue;
        };
        // Even in a large library, registered or archived books need only
        // a name lookup. Links, read errors and interrupted copies are not
        // evidence that a volume is safe to start over.
        if known.contains(hash)
            || !item.file_type().is_ok_and(|t| t.is_file())
            || !absent(&records.join(hash))
            || !absent(&books.join(format!(".adding-{hash}")))
        {
            continue;
        }
        let file = item.path();
        if !file.is_absolute() || file.to_str().is_none() {
            continue;
        }
        // Validate a single bounded file at a time. A corrupt sibling must
        // neither hide valid copies nor prevent the normal library loading.
        if let Ok(Some(bytes)) = verified(&file, hash)
            && let Ok(package) = parse_package(&bytes)
        {
            loose.push(LooseCopy {
                file,
                entry: Entry::from(&package, hash.to_owned()),
            });
        }
    }
    loose.sort_unstable_by(|a, b| {
        (&a.entry.title, &a.entry.version, &a.entry.key).cmp(&(
            &b.entry.title,
            &b.entry.version,
            &b.entry.key,
        ))
    });
    loose
}

// The primary controls membership, order and preferences. A committed
// snapshot marker is monotone for a content digest, even across rollback.
fn inherit_markers(entries: &mut [Entry], other: &Catalog) {
    let recorded: HashSet<_> = other
        .books
        .iter()
        .filter(|e| e.recorded)
        .map(|e| e.key.as_str())
        .collect();
    for entry in entries {
        entry.recorded |= recorded.contains(entry.key.as_str());
    }
}

pub(super) fn remember(root: &Path, entries: &mut [Entry]) {
    if let Ok(Some(bytes)) = read_optional(&root.join("Vault").join(BACKUP))
        && let Ok(other) = decode(&bytes)
    {
        inherit_markers(entries, &other);
    }
}

pub(super) fn load(root: &Path) -> Outcome<Catalog> {
    let vault = root.join("Vault");
    if let Some(bytes) =
        read_optional(&vault.join("library.json")).map_err(|e| problem(INDEX_READ, e))?
    {
        let mut catalog = decode(&bytes)?;
        remember(root, &mut catalog.books);
        return Ok(catalog);
    }
    if vault
        .join(BACKUP)
        .try_exists()
        .map_err(|e| problem(INDEX_READ, e))?
        || !candidates(root)?.is_empty()
    {
        return Err(LOST.into());
    }
    Ok(empty())
}

fn keep(vault: &Path, name: &str, data: &[u8]) -> Outcome<()> {
    let archive = vault.join(format!("{name}.{}.bak", unique_name()));
    write_new(&archive, data)
        .and_then(|()| File::open(vault)?.sync_all())
        .map_err(|e| problem(INDEX_WRITE, e))
}

impl Library {
    // The primary transaction has already committed. A mirror failure cannot
    // be reported as a failed import or cause the caller to replay an event.
    pub(super) fn mirror(&self) {
        let vault = self.root.join("Vault");
        let path = vault.join(BACKUP);
        let Ok(old) = read_optional(&path) else {
            return;
        };
        let mut mirror = self.catalog.clone();
        if let Some(bytes) = old {
            match decode(&bytes) {
                Ok(old) => {
                    inherit_markers(&mut mirror.books, &old);
                    // An unrelated preference change must not erase the
                    // last evidence of a missing edition before explicit repair.
                    let known: HashSet<_> = mirror.books.iter().map(|e| e.key.clone()).collect();
                    let editions: HashSet<_> = mirror
                        .books
                        .iter()
                        .map(|e| (e.id.clone(), e.version.clone()))
                        .collect();
                    for prior in old.books {
                        if prior.recorded && !known.contains(&prior.key) {
                            if editions.contains(&(prior.id.clone(), prior.version.clone())) {
                                if keep(&vault, BACKUP, &bytes).is_err() {
                                    return;
                                }
                                continue;
                            }
                            mirror.books.push(prior);
                        }
                    }
                }
                Err(_) => {
                    if keep(&vault, BACKUP, &bytes).is_err() {
                        return;
                    }
                }
            }
        }
        if let Ok(data) = serde_json::to_vec_pretty(&mirror) {
            let _ = atomic_write(&path, &data);
        }
    }

    pub(super) fn restore_catalog(root: &Path) -> Outcome<String> {
        let guard = Self::acquire_root(root)?;
        let vault = root.join("Vault");
        let damaged =
            read_optional(&vault.join("library.json")).map_err(|e| problem(INDEX_READ, e))?;
        let primary = damaged.as_deref().and_then(|data| decode(data).ok());
        if let Some(current) = primary.as_ref()
            && !extra_copies(root, current)
        {
            return Ok("本机教材副本已全部登记。".into());
        }
        let reconciling = primary.is_some();
        let from = if reconciling {
            primary
        } else {
            read_optional(&vault.join(BACKUP))
                .map_err(|e| problem(INDEX_READ, e))?
                .and_then(|old| decode(&old).ok())
        };
        let used_backup = from.is_some();
        let mut catalog = from.unwrap_or_else(empty);
        let before = catalog.books.len();
        let mut ids = catalog
            .books
            .iter()
            .map(|b| (b.id.clone(), b.version.clone()))
            .collect::<HashSet<_>>();
        let mut missing = Vec::new();
        // Revalidate even mirrored copies. Retain registered damaged editions
        // for explicit repair against their original digest.
        for b in &catalog.books {
            let file = root.join("Library").join(format!("{}.lectio", b.key));
            if !verified(&file, &b.key)
                .ok()
                .flatten()
                .and_then(|data| parse_package(&data).ok())
                .is_some_and(|v| v["book"]["id"] == b.id && v["book"]["version"] == b.version)
            {
                missing.push(b.key.clone());
            }
        }
        let known = catalog
            .books
            .iter()
            .map(|b| b.key.clone())
            .collect::<HashSet<_>>();
        for hash in candidates(root)? {
            if known.contains(&hash) {
                continue;
            }
            let path = root.join("Library").join(format!("{hash}.lectio"));
            let Some(value) = verified(&path, &hash)?.and_then(|data| parse_package(&data).ok())
            else {
                missing.push(hash);
                continue;
            };
            let entry = Entry::from(&value, hash);
            if ids.insert((entry.id.clone(), entry.version.clone())) {
                catalog.books.push(entry);
            } else {
                missing.push(entry.key);
            }
        }
        remember(root, &mut catalog.books);
        // The last readable mirror can predate the first save, or be
        // unavailable. Reconstruct the monotonic snapshot marker for both
        // mirrored entries and editions found while scanning the directory.
        for entry in &mut catalog.books {
            let dir = vault.join("packages").join(&entry.key);
            if !entry.recorded && dir.symlink_metadata().is_ok_and(|m| m.is_dir()) {
                entry.recorded = match dir.join("state.json").symlink_metadata() {
                    Ok(_) => true,
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
                    Err(e) => return Err(problem(INDEX_READ, e)),
                };
            }
        }
        let mut clues = String::new();
        if !missing.is_empty() {
            let shown = missing
                .iter()
                .take(6)
                .map(|h| copy_hint(&vault, h))
                .collect::<Vec<_>>()
                .join("、");
            let more = if missing.len() > 6 { "等" } else { "" };
            clues = format!(
                "有 {} 份副本需要核对，分别为 {shown}{more}。括号内或单列的 12 位是 Library 文件名前缀。请添加对应版次的 .lectio 原件。",
                missing.len()
            );
        }
        if reconciling && catalog.books.len() == before && !clues.is_empty() {
            return Ok(format!(
                "没有可补录的教材。{clues}如有同版冲突，请检查原件。"
            ));
        }
        if reconciling && catalog.books.len() == before {
            return Ok(
                "没有可补录的教材。请添加对应版次的 .lectio 原件，核对副本或版本冲突。".into(),
            );
        }
        if catalog.books.is_empty() && missing.is_empty() {
            return Err("书库索引损坏。没有找到可用的备份或完整的教材副本。请先还原 Vault/library.json 再重试。".into());
        }
        if let Some(bytes) = damaged {
            keep(&vault, "library.json", &bytes)?;
        }
        let lib = Self {
            root: root.to_owned(),
            _guard: guard,
            catalog,
        };
        lib.write()?;
        let count = if reconciling {
            lib.catalog.books.len() - before
        } else {
            lib.catalog.books.len()
        };
        if count == 0 {
            return Ok(format!(
                "还需要教材原件。学习记录和损坏的副本已保留。{clues}"
            ));
        }
        let mut note = format!("已找回 {count} 本教材。");
        if !used_backup {
            note.push_str("已从教材副本重建，请重新确认归档和阅读偏好。");
        }
        note.push_str(&clues);
        Ok(note)
    }
}
