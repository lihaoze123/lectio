//! The archive: what goes in, and what is checked before anything is used.
use crate::formula::Plan;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashSet},
    io::{Cursor, Read, Write},
};
use zip::{CompressionMethod, DateTime, ZipArchive, ZipWriter, write::SimpleFileOptions};

const FORMAT: &str = "lectio-trial-1";
const SDK: &str = "0.1";
const MAX_PACKAGE: usize = 32 * 1024 * 1024;
const MAX_FILE: u64 = 8 * 1024 * 1024;
const MAX_ALL: u64 = 64 * 1024 * 1024;
const MAX_FILES: usize = 4000;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub format: String,
    pub sdk: String,
    pub id: String,
    pub title: String,
    pub version: String,
    pub authors: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub license: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub homepage: Option<String>,
    pub source: bool,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Outline {
    pub chapters: Vec<Chapter>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Chapter {
    pub title: String,
    pub lessons: Vec<Entry>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Entry {
    pub number: String,
    pub id: String,
    pub title: String,
    /// Whether the lesson draws its own title.
    pub headed: bool,
    pub headings: Value,
    pub questions: Value,
    pub text: Vec<Passage>,
    /// By what the author wrote, with its dollar signs.
    pub formulas: BTreeMap<String, Plan>,
}
/// One paragraph, heading, table row or line of code, as it is found by its words.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Passage {
    pub text: String,
    /// The heading of the first or second level it stands under.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub under: Option<String>,
    /// The board it is on.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub board: Option<String>,
}

/// An opened package. Nothing in it has been run.
#[derive(Debug)]
pub struct Book {
    pub manifest: Manifest,
    pub outline: Outline,
    /// The bytes it was read from.
    pub bytes: Vec<u8>,
    /// Only a part of the lessons is kept.
    pub cut: bool,
    files: BTreeMap<String, String>,
}

/// Zips the files. The same files always give the same bytes.
pub fn pack(files: &BTreeMap<String, String>) -> Result<Vec<u8>, String> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let plain = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .last_modified_time(DateTime::default())
        .unix_permissions(0o644);
    for (name, text) in files {
        zip.start_file(name, plain).map_err(|e| e.to_string())?;
        zip.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    }
    let bytes = zip.finish().map_err(|e| e.to_string())?.into_inner();
    Book::read(bytes.clone())?;
    Ok(bytes)
}

fn plain_id(id: &str) -> bool {
    id.starts_with(|c: char| c.is_ascii_alphanumeric())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

impl Book {
    pub fn read(bytes: Vec<u8>) -> Result<Self, String> {
        if bytes.len() > MAX_PACKAGE {
            return Err("教材文件太大".into());
        }
        if bytes.starts_with(b"{") {
            return Err("这是旧格式的教材，需要作者重新构建".into());
        }
        let mut zip = ZipArchive::new(Cursor::new(&bytes))
            .map_err(|_| "这不是 .lectio 教材，或者文件已经损坏")?;
        if zip.len() > MAX_FILES {
            return Err("教材里的文件太多".into());
        }
        let mut files = BTreeMap::new();
        let mut left = MAX_ALL;
        for i in 0..zip.len() {
            let entry = zip.by_index(i).map_err(|e| format!("教材读不出来：{e}"))?;
            let name = entry.name().to_owned();
            // The size in the archive is a claim, so the reading itself is bounded.
            let most = MAX_FILE.min(left);
            let mut text = String::new();
            entry
                .take(most + 1)
                .read_to_string(&mut text)
                .map_err(|e| format!("教材里的 {name} 读不出来：{e}"))?;
            if text.len() as u64 > most {
                return Err("教材的内容太大".into());
            }
            left -= text.len() as u64;
            if files.insert(name.clone(), text).is_some() {
                return Err(format!("教材里有两个 {name}"));
            }
        }
        let manifest = manifest(files.get("manifest.json").ok_or("教材缺少 manifest.json")?)?;
        let outline: Outline =
            serde_json::from_str(files.get("outline.json").ok_or("教材缺少 outline.json")?)
                .map_err(|e| format!("outline.json 不对：{e}"))?;
        let mut known: HashSet<String> = ["manifest.json", "outline.json"].map(Into::into).into();
        for lesson in outline.chapters.iter().flat_map(|c| &c.lessons) {
            if !plain_id(&lesson.id) {
                return Err(format!("讲义的名字 “{}” 不对", lesson.id));
            }
            for plan in lesson.formulas.values() {
                plan.check()?;
            }
            for name in [program(&lesson.id), handout(&lesson.id)] {
                if !files.contains_key(&name) {
                    return Err(format!("教材缺少 {name}"));
                }
                if !known.insert(name) {
                    return Err(format!("讲义 {} 出现了两次", lesson.id));
                }
            }
        }
        if known.len() == 2 {
            return Err("教材里没有讲义".into());
        }
        for name in files.keys() {
            if !known.contains(name) && !(manifest.source && name.starts_with("source/")) {
                return Err(format!("教材里有不认识的文件 {name}"));
            }
        }
        Ok(Self {
            manifest,
            outline,
            bytes,
            cut: false,
            files,
        })
    }

    /// Keeps one lesson, by the number a reader sees.
    pub fn only(mut self, number: &str) -> Result<Self, String> {
        let numbers: Vec<_> = self.lessons().map(|l| l.number.clone()).collect();
        for chapter in &mut self.outline.chapters {
            chapter.lessons.retain(|l| l.number == number);
        }
        self.outline.chapters.retain(|c| !c.lessons.is_empty());
        if self.outline.chapters.is_empty() {
            return Err(format!(
                "没有 {number} 这一节，可用的有：{}",
                numbers.join("、")
            ));
        }
        self.cut = true;
        // Nothing of the other lessons is left to slip out.
        self.bytes = Vec::new();
        let kept: HashSet<_> = self
            .lessons()
            .flat_map(|l| [program(&l.id), handout(&l.id)])
            .collect();
        self.files.retain(|name, _| kept.contains(name));
        Ok(self)
    }

    pub fn lessons(&self) -> impl Iterator<Item = &Entry> {
        self.outline.chapters.iter().flat_map(|c| &c.lessons)
    }
    pub fn program(&self, id: &str) -> &str {
        &self.files[&program(id)]
    }
    pub fn handout(&self, id: &str) -> Result<Value, String> {
        serde_json::from_str(&self.files[&handout(id)])
            .map_err(|e| format!("{} 不对：{e}", handout(id)))
    }
}

fn program(id: &str) -> String {
    format!("lessons/{id}.js")
}
fn handout(id: &str) -> String {
    format!("handout/{id}.json")
}

fn manifest(text: &str) -> Result<Manifest, String> {
    let value: Value =
        serde_json::from_str(text).map_err(|e| format!("manifest.json 不对：{e}"))?;
    // Told apart first: the rest of another version may look different.
    if value["format"] != FORMAT || value["sdk"] != SDK {
        return Err("这份教材是用另一个版本做的，需要作者重新构建".into());
    }
    let made: Manifest =
        serde_json::from_value(value).map_err(|e| format!("manifest.json 不对：{e}"))?;
    if let Some(home) = &made.homepage
        && !(home.starts_with("https://") || home.starts_with("http://"))
    {
        return Err("homepage 要写成 http(s) 网址".into());
    }
    Ok(made)
}
