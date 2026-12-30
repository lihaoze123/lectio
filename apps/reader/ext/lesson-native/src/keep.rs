//! What the app keeps on this device: the courses brought in, one record for each, and the
//! settings. All of it lies in a folder of its own, away from the old reader's.
use crate::books::{STARTER, open};
use nsh_core::prelude::{blocking, module};
use serde::Serialize;
use serde_json::value::RawValue;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
};

/// The last turn written of each file. A write that was overtaken does nothing.
static TURNS: LazyLock<Mutex<HashMap<PathBuf, f64>>> = LazyLock::new(Default::default);

#[derive(Serialize, Default)]
struct Kept {
    settings: Option<Box<RawValue>>,
    records: Vec<Box<RawValue>>,
    /// Each as `Books.open` gives it.
    courses: Vec<String>,
}

fn root() -> Option<PathBuf> {
    Some(nsh_core::data_dir()?.join("Learning"))
}
// The id of a course comes from its author, and may be anything.
fn name(id: &str) -> String {
    Sha256::digest(id)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn record(root: &Path, id: &str) -> PathBuf {
    root.join("records").join(name(id) + ".json")
}
fn course(root: &Path, id: &str) -> PathBuf {
    root.join("courses").join(name(id) + ".lectio")
}
fn before(path: &Path) -> PathBuf {
    path.with_extension("old.json")
}

/// The new file is whole before it takes the place of the last one.
fn replace(path: &Path, bytes: &[u8], old: Option<PathBuf>) -> io::Result<()> {
    let dir = path.parent().unwrap();
    fs::create_dir_all(dir)?;
    let new = path.with_extension("new");
    let mut file = File::create(&new)?;
    let written = file.write_all(bytes).and_then(|()| file.sync_all());
    drop(file);
    if let Err(e) = written {
        let _ = fs::remove_file(&new);
        return Err(e);
    }
    if let Some(old) = old.filter(|_| path.exists()) {
        fs::rename(path, old)?;
    }
    fs::rename(&new, path)?;
    #[cfg(unix)]
    File::open(dir)?.sync_all()?;
    Ok(())
}
fn gone(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

fn write(path: &Path, text: Option<String>, turn: f64) -> io::Result<()> {
    let mut turns = TURNS.lock().unwrap_or_else(|e| e.into_inner());
    if turns.get(path).is_some_and(|last| *last >= turn) {
        return Ok(());
    }
    match text {
        Some(text) => replace(path, text.as_bytes(), Some(before(path)))?,
        // Cleared by the reader, so no copy stays either.
        None => {
            gone(path)?;
            gone(&before(path))?;
        }
    }
    turns.insert(path.to_owned(), turn);
    Ok(())
}
fn json(path: &Path) -> Option<Box<RawValue>> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}
/// As it was last written, or else the time before.
fn read(path: &Path) -> Option<Box<RawValue>> {
    json(path).or_else(|| json(&before(path)))
}
// The files that end so, without the ending, each once and always in the same order.
fn list(dir: &Path, ends: &[&str]) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter_map(|n| {
            ends.iter()
                .find_map(|end| n.strip_suffix(end).map(Into::into))
        })
        .collect();
    names.sort();
    names.dedup();
    names
}
fn load(root: &Path) -> Kept {
    let records = root.join("records");
    let courses = root.join("courses");
    Kept {
        settings: read(&root.join("settings.json")),
        records: list(&records, &[".old.json", ".json"])
            .iter()
            .filter_map(|n| read(&records.join(n.to_owned() + ".json")))
            .collect(),
        courses: list(&courses, &[".lectio"])
            .iter()
            .filter_map(|n| {
                open(fs::read(courses.join(n.to_owned() + ".lectio")).ok()?)
                    .inspect_err(|e| eprintln!("存下的课程 {n} 打不开：{e}"))
                    .ok()
            })
            .collect(),
    }
}
fn at(id: Option<String>) -> Result<PathBuf, String> {
    let root = root().ok_or("没有数据目录")?;
    Ok(id.map_or_else(|| root.join("settings.json"), |id| record(&root, &id)))
}

/// Where the file of a course is. NSH knows the folder on the engine thread only, so this
/// is asked before the work goes to another.
pub(crate) fn place(id: &str) -> Result<PathBuf, String> {
    Ok(course(&root().ok_or("没有数据目录")?, id))
}
/// The course as it came. The one that comes with the app is not among the files.
pub(crate) fn file(path: &Path, id: &str) -> Result<Vec<u8>, String> {
    match fs::read(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            let own = lectio_book::Book::read(STARTER.to_vec())?;
            (own.manifest.id == id)
                .then(|| STARTER.to_vec())
                .ok_or_else(|| e.to_string())
        }
        read => read.map_err(|e| e.to_string()),
    }
}

/// What stays when the app is closed.
#[module]
pub struct Keep;

#[module]
impl Keep {
    /// All that is kept, as one JSON. Nothing where the app has no folder of its own.
    pub fn load() -> Result<Option<String>, String> {
        root()
            .map(|root| serde_json::to_string(&load(&root)).map_err(|e| e.to_string()))
            .transpose()
    }
    /// Writes the record of a course, or the settings without an `id`. No `text`: it is erased.
    pub async fn write(id: Option<String>, text: Option<String>, turn: f64) -> Result<(), String> {
        let path = at(id)?;
        blocking(move || write(&path, text, turn))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())
    }
    /// The same at once, as the app is about to end.
    pub fn write_now(id: Option<String>, text: Option<String>, turn: f64) -> Result<(), String> {
        write(&at(id)?, text, turn).map_err(|e| e.to_string())
    }
    /// Keeps the file of a course, in place of its last edition.
    pub async fn add(id: String, bytes: Vec<u8>) -> Result<(), String> {
        let path = place(&id)?;
        blocking(move || replace(&path, &bytes, None))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())
    }
    /// Takes the file of a course away. Its record stays.
    pub fn remove(id: String) -> Result<(), String> {
        gone(&place(&id)?).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn folder(name: &str) -> Folder {
        let dir = std::env::temp_dir().join(format!("lectio-keep-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Folder(dir)
    }
    fn put(root: &Path, id: &str, text: &str, turn: f64) {
        write(&record(root, id), Some(text.into()), turn).unwrap();
    }
    fn records(root: &Path) -> Vec<String> {
        load(root)
            .records
            .iter()
            .map(|r| r.get().to_owned())
            .collect()
    }

    #[test]
    fn nothing_yet() {
        let dir = folder("empty");
        let kept = load(&dir.0);
        assert!(kept.settings.is_none() && kept.records.is_empty() && kept.courses.is_empty());
    }

    #[test]
    fn a_broken_record_goes_back_to_the_copy() {
        let dir = folder("copy");
        put(&dir.0, "a", "1", 1.);
        put(&dir.0, "a", "2", 2.);
        assert_eq!(records(&dir.0), ["2"]);
        fs::write(record(&dir.0, "a"), "{\"half").unwrap();
        assert_eq!(records(&dir.0), ["1"]);
        // As when it all ended between the two steps of a write.
        fs::remove_file(record(&dir.0, "a")).unwrap();
        assert_eq!(records(&dir.0), ["1"]);
    }

    #[test]
    fn an_overtaken_write_does_nothing() {
        let dir = folder("turn");
        put(&dir.0, "a", "2", 2.);
        put(&dir.0, "a", "1", 1.);
        assert_eq!(records(&dir.0), ["2"]);
    }

    #[test]
    fn cleared_leaves_nothing() {
        let dir = folder("clear");
        put(&dir.0, "a", "1", 1.);
        put(&dir.0, "a", "2", 2.);
        write(&record(&dir.0, "a"), None, 3.).unwrap();
        assert_eq!(fs::read_dir(dir.0.join("records")).unwrap().count(), 0);
    }

    #[test]
    fn courses_stay_inside_and_a_broken_one_is_left_out() {
        let dir = folder("courses");
        let id = "../../away";
        replace(&course(&dir.0, id), crate::books::STARTER, None).unwrap();
        replace(&course(&dir.0, "b"), b"no", None).unwrap();
        assert_eq!(fs::read_dir(dir.0.join("courses")).unwrap().count(), 2);
        assert_eq!(load(&dir.0).courses.len(), 1);
        gone(&course(&dir.0, id)).unwrap();
        gone(&course(&dir.0, id)).unwrap();
        assert!(load(&dir.0).courses.is_empty());
    }
}
