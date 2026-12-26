//! The index is a selection, not the source of an edition's identity. Both
//! previews and commits check for prior installations under the library lock.
use super::*;
use std::collections::HashSet;

pub(super) struct Import<'a> {
    pub action: &'static str,
    pub previous: Option<&'a Entry>,
    pub confirmation: String,
}

impl Import<'_> {
    fn simple(action: &'static str) -> Self {
        Self {
            action,
            previous: None,
            confirmation: action.into(),
        }
    }
}

// A damaged copy has no readable manifest. A snapshot bound to its full
// digest plus versioned evidence can warn about a collision. Neither can
// supply the missing package or authorize a different file's registration.
fn recorded_edition(state: &Path, hash: &str, entry: &Entry) -> bool {
    let Ok(store) = Store::registered(state) else {
        return false;
    };
    let session = store.session();
    if session.state["editionKey"] != hash || session.state["active"] != entry.id {
        return false;
    }
    session.evidence.iter().any(|e| evidence::belongs(e, entry))
        || session.state["progress"][&entry.id]["drafts"]
            .as_array()
            .is_some_and(|drafts| {
                drafts.iter().any(|d| {
                    d["drill"]["book"] == entry.id && d["drill"]["version"] == entry.version
                })
            })
}

// A preview must expire if either edition is replaced, repaired or used
// between inspecting the file and accepting a switch. The app only sees
// the digest, never journal contents or the paths of individual records.
fn stamp(path: &Path) -> Outcome<Value> {
    let meta = match path.symlink_metadata() {
        Ok(m) => m,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Value::Null),
        Err(e) => return Err(problem("无法核对本机教材和学习记录。", e)),
    };
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        Ok(json!([
            meta.dev(),
            meta.ino(),
            meta.len(),
            meta.ctime(),
            meta.ctime_nsec()
        ]))
    }
    #[cfg(not(unix))]
    Ok(json!([meta.len(), meta.modified().map_err(err)?]))
}

impl Library {
    fn check_unlisted(&self, entry: &Entry, candidates: &[String]) -> Outcome<()> {
        let listed = self
            .catalog
            .books
            .iter()
            .map(|b| &b.key)
            .collect::<HashSet<_>>();
        for hash in candidates {
            if hash == &entry.key || listed.contains(hash) {
                continue;
            }
            let same_edition = match verified(&self.package(hash)?, hash)? {
                Some(bytes) => parse_package(&bytes).is_ok_and(|p| {
                    p["book"]["id"] == entry.id && p["book"]["version"] == entry.version
                }),
                None => recorded_edition(&self.state(hash)?, hash, entry),
            };
            if same_edition {
                return Err(format!(
                    "UNREGISTERED_CONFLICT {hash}\n《{}》{} 在本机有同标识、同版本的未登记教材。请先在教材库核对并补回，或选择指纹以 {} 开头的原件。学习记录已保留。",
                    entry.title,
                    entry.version,
                    &hash[..12]
                ));
            }
        }
        Ok(())
    }

    fn switching<'a>(&self, entry: &Entry, previous: &'a Entry) -> Outcome<Import<'a>> {
        let mut target = entry.clone();
        recovery::remember(&self.root, std::slice::from_mut(&mut target));
        let dir = self.records(&target)?;
        let store = Store::registered(&dir).map_err(|e| Self::read_fault(entry, e))?;
        Self::check_session(entry, &store)?;
        let action = if verified(&self.package(&entry.key)?, &entry.key)?.is_some() {
            "recover"
        } else if store.session().state["editionKey"] == entry.key {
            "recoverRepair"
        } else {
            return Err("无法核对原件指纹与学习记录，请先从备份恢复教材副本。".into());
        };
        let mut stamps = vec![];
        for hash in [&entry.key, &previous.key] {
            let state = self.state(hash)?;
            for path in [
                self.package(hash)?,
                state.join("state.json"),
                state.join("evidence.jsonl"),
            ] {
                stamps.push(stamp(&path)?);
            }
        }
        let decision = serde_json::to_vec(&(action, &entry.key, previous, stamps)).map_err(err)?;
        Ok(Import {
            action,
            previous: Some(previous),
            confirmation: key(&decision),
        })
    }

    pub(super) fn preview(&self, entry: &Entry) -> Outcome<Import<'_>> {
        if let Ok(existing) = self.find(&entry.key) {
            if verified(&self.package(&entry.key)?, &entry.key)?.is_none() {
                return Ok(Import::simple("repair"));
            }
            return Ok(Import::simple(if existing.archived {
                "restore"
            } else {
                "open"
            }));
        }
        let candidates = recovery::candidates(&self.root)?;
        let local = candidates.contains(&entry.key);
        if let Some(existing) = self
            .catalog
            .books
            .iter()
            .find(|other| other.id == entry.id && other.version == entry.version)
        {
            if local {
                return self.switching(entry, existing);
            }
            return Err(format!(
                "EDITION_CONFLICT {}\n《{}》{} 已有同标识、同版本的另一份文件。重新打包也会改变文件指纹。原书和学习记录已保留。若教材内容有更新，请作者修改版本号。\n教材标识　{}",
                existing.key, existing.title, existing.version, existing.id
            ));
        }
        self.check_unlisted(entry, &candidates)?;
        if local && verified(&self.package(&entry.key)?, &entry.key)?.is_none() {
            return Ok(Import::simple("repair"));
        }
        Ok(Import::simple("add"))
    }
}
