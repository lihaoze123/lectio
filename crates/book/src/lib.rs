//! The archive: what goes in, and what is checked before anything is used.
pub mod formula;
use base64::{Engine, prelude::BASE64_STANDARD};
use formula::Plan;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    cmp::Ordering,
    collections::{BTreeMap, BTreeSet, HashSet},
    io::{Cursor, Read, Write},
};
use zip::{CompressionMethod, DateTime, ZipArchive, ZipWriter, write::SimpleFileOptions};

const FORMAT: &str = "lectio-1";
const SDK: &str = "0.1";
const MAX_PACKAGE: usize = 32 * 1024 * 1024;
const MAX_FILE: u64 = 8 * 1024 * 1024;
const MAX_ALL: u64 = 64 * 1024 * 1024;
/// Of one picture, the cover too.
const MAX_PICTURE: usize = 4 * 1024 * 1024;
const MAX_FILES: usize = 4000;
pub const COVERS: [&str; 3] = ["cover.png", "cover.jpg", "cover.webp"];

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub format: String,
    pub sdk: String,
    pub id: String,
    pub title: String,
    pub version: String,
    pub authors: Vec<String>,
    /// The one it is written in. Books packed before this was asked are Chinese.
    #[serde(default = "chinese")]
    pub language: String,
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
    pub sets: Vec<Set>,
}
/// Questions the author put together, to be done as one. Each is "lesson/name".
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Set {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub questions: Vec<String>,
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
    /// What the map calls it. The title may be a question.
    pub name: String,
    /// Whether the lesson draws its own title.
    pub headed: bool,
    pub headings: Value,
    pub points: Vec<Point>,
    pub questions: Value,
    pub text: Vec<Passage>,
    /// By what the author wrote, with its dollar signs.
    pub formulas: BTreeMap<String, Plan>,
    /// Photos, by the name the program has for them: the file under pictures/.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub pictures: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub practice: Option<Practice>,
    /// The questions at the end of the section, by name.
    pub drill: Vec<String>,
}
/// One thing to learn. A reader's record goes by its id.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub goal: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub aliases: Option<String>,
    /// The heading it is taught under.
    pub under: String,
}
/// The questions of a lesson that stand in a file of their own.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Practice {
    pub questions: Value,
    pub formulas: BTreeMap<String, Plan>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub pictures: BTreeMap<String, String>,
}
impl Practice {
    /// The name of each question, and the heading it is about.
    fn asked(&self) -> Option<Vec<(&str, &str)>> {
        let questions = self.questions.as_array()?.iter();
        questions
            .map(|q| q["name"].as_str().zip(q["under"].as_str()))
            .collect()
    }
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
    /// Photos of the lessons, by file name.
    pictures: BTreeMap<String, Vec<u8>>,
    cover: Option<Cover>,
}
/// Its name, which is one of COVERS, and the picture.
pub type Cover = (String, Vec<u8>);

/// Zips the files. The same files always give the same bytes. `pictures` are the
/// cover and what lies under pictures/.
pub fn pack(
    files: &BTreeMap<String, String>,
    pictures: &BTreeMap<String, Vec<u8>>,
) -> Result<Vec<u8>, String> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let plain = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .last_modified_time(DateTime::default())
        .unix_permissions(0o644);
    let texts = files.iter().map(|(name, text)| (name, text.as_bytes()));
    for (name, bytes) in texts.chain(pictures.iter().map(|(name, bytes)| (name, &bytes[..]))) {
        zip.start_file(name, plain).map_err(|e| e.to_string())?;
        zip.write_all(bytes).map_err(|e| e.to_string())?;
    }
    let bytes = zip.finish().map_err(|e| e.to_string())?.into_inner();
    Book::read(bytes.clone())?;
    Ok(bytes)
}

/// Why a file could not be read, for one who only wants to learn from it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Trouble {
    /// A course, but not all of it is there or in order.
    Broken,
    /// Something else altogether.
    Alien,
    /// Made for a later version of the app than this one.
    Ahead,
    /// Made with tools this one no longer goes with.
    Behind,
}

/// Looks again at what `Book::read` has turned away. A later format may fail there
/// anywhere, so this goes by what the file says of itself.
pub fn trouble(bytes: &[u8]) -> Trouble {
    if bytes.starts_with(b"{") {
        let old = serde_json::from_slice::<Value>(bytes).is_ok_and(|v| v["format"] == "lectio");
        return if old { Trouble::Behind } else { Trouble::Alien };
    }
    // Too large for any course, or not even the beginning of one.
    if bytes.len() > MAX_PACKAGE || !(bytes.is_empty() || bytes.starts_with(b"PK")) {
        return Trouble::Alien;
    }
    let Ok(mut zip) = ZipArchive::new(Cursor::new(bytes)) else {
        return Trouble::Broken;
    };
    let mut text = String::new();
    let Ok(entry) = zip.by_name("manifest.json") else {
        return Trouble::Alien;
    };
    if entry.take(MAX_FILE).read_to_string(&mut text).is_err() {
        return Trouble::Broken;
    }
    let Ok(value) = serde_json::from_str::<Value>(&text) else {
        return Trouble::Broken;
    };
    let numbers = |text: &str| -> Option<Vec<u32>> {
        let text = text.strip_prefix("lectio-").unwrap_or(text);
        text.split('.').map(|n| n.parse().ok()).collect()
    };
    for (key, ours) in [("format", FORMAT), ("sdk", SDK)] {
        let Some(its) = value[key].as_str().and_then(numbers) else {
            return Trouble::Alien;
        };
        match its.cmp(&numbers(ours).unwrap()) {
            Ordering::Greater => return Trouble::Ahead,
            Ordering::Less => return Trouble::Behind,
            Ordering::Equal => {}
        }
    }
    Trouble::Broken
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
        let mut cover = None;
        let mut pictures = BTreeMap::new();
        let mut left = MAX_ALL;
        for i in 0..zip.len() {
            let entry = zip.by_index(i).map_err(|e| format!("教材读不出来：{e}"))?;
            let name = entry.name().to_owned();
            // The size in the archive is a claim, so the reading itself is bounded.
            let most = MAX_FILE.min(left);
            let mut bytes = Vec::new();
            entry
                .take(most + 1)
                .read_to_end(&mut bytes)
                .map_err(|e| format!("教材里的 {name} 读不出来：{e}"))?;
            if bytes.len() as u64 > most {
                return Err("教材的内容太大".into());
            }
            left -= bytes.len() as u64;
            if COVERS.contains(&&*name) {
                check_picture(&name, &bytes)?;
                if cover.replace((name, bytes)).is_some() {
                    return Err("教材里有两张封面".into());
                }
                continue;
            }
            if let Some(file) = name.strip_prefix("pictures/") {
                check_picture(file, &bytes)?;
                if pictures.insert(file.to_owned(), bytes).is_some() {
                    return Err(format!("教材里有两个 {name}"));
                }
                continue;
            }
            let text = String::from_utf8(bytes).map_err(|_| format!("教材里的 {name} 不是文字"))?;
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
            let practised = lesson.practice.iter().flat_map(|p| p.formulas.values());
            for plan in lesson.formulas.values().chain(practised) {
                plan.check()?;
            }
            if lesson.practice.is_some() {
                let name = practice(&lesson.id);
                if !files.contains_key(&name) {
                    return Err(format!("教材缺少 {name}"));
                }
                known.insert(name);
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
        outline.check()?;
        let used = outline.pictures();
        if let Some(lost) = used.iter().find(|p| !pictures.contains_key(**p)) {
            return Err(format!("教材缺少 pictures/{lost}"));
        }
        if let Some(more) = pictures.keys().find(|p| !used.contains(p.as_str())) {
            return Err(format!("教材里有不认识的文件 pictures/{more}"));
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
            pictures,
            cover,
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
        // An exported lesson comes without its practice.
        self.outline.sets.clear();
        self.cover = None;
        for lesson in self
            .outline
            .chapters
            .iter_mut()
            .flat_map(|c| &mut c.lessons)
        {
            lesson.practice = None;
            lesson.drill.clear();
        }
        // Nothing of the other lessons is left to slip out.
        self.bytes = Vec::new();
        let kept: HashSet<_> = self
            .lessons()
            .flat_map(|l| [program(&l.id), handout(&l.id)])
            .collect();
        self.files.retain(|name, _| kept.contains(name));
        let used = self.outline.pictures();
        self.pictures.retain(|name, _| used.contains(name.as_str()));
        Ok(self)
    }

    pub fn lessons(&self) -> impl Iterator<Item = &Entry> {
        self.outline.chapters.iter().flat_map(|c| &c.lessons)
    }
    pub fn program(&self, id: &str) -> &str {
        &self.files[&program(id)]
    }
    pub fn practice(&self, id: &str) -> Option<&str> {
        self.files.get(&practice(id)).map(|p| &**p)
    }
    /// The photos of the lessons, each as an address that holds it.
    pub fn pictures(&self) -> BTreeMap<&str, String> {
        self.pictures
            .iter()
            .map(|(name, bytes)| (name.as_str(), address(name, bytes)))
            .collect()
    }
    pub fn cover(&self) -> Option<&Cover> {
        self.cover.as_ref()
    }
    /// What a reader's record goes by. A later version should still have them.
    pub fn names(&self) -> BTreeSet<String> {
        let points = self
            .lessons()
            .flat_map(|l| &l.points)
            .map(|p| format!("知识点 {}", p.id));
        let questions = self
            .outline
            .asked()
            .into_iter()
            .map(|q| format!("题目 {q}"));
        points.chain(questions).collect()
    }
    pub fn handout(&self, id: &str) -> Result<Value, String> {
        serde_json::from_str(&self.files[&handout(id)])
            .map_err(|e| format!("{} 不对：{e}", handout(id)))
    }
}

/// An address that holds the picture itself.
pub fn address(name: &str, bytes: &[u8]) -> String {
    let kind = name.rsplit('.').next().unwrap_or_default();
    let kind = if kind == "jpg" { "jpeg" } else { kind };
    format!("data:image/{kind};base64,{}", BASE64_STANDARD.encode(bytes))
}

impl Outline {
    /// The files of all the photos in the lessons and their practices.
    fn pictures(&self) -> BTreeSet<&str> {
        let lessons = self.chapters.iter().flat_map(|c| &c.lessons);
        lessons
            .flat_map(|l| {
                let practice = l.practice.iter().flat_map(|p| p.pictures.values());
                l.pictures.values().chain(practice)
            })
            .map(String::as_str)
            .collect()
    }
    /// Every question to practise, as "lesson/name".
    fn asked(&self) -> BTreeSet<String> {
        let lessons = self.chapters.iter().flat_map(|c| &c.lessons);
        lessons
            .flat_map(|l| {
                let asked = l.practice.as_ref().and_then(Practice::asked);
                let names = asked.unwrap_or_default().into_iter();
                names.map(|(name, _)| format!("{}/{name}", l.id))
            })
            .collect()
    }
    /// Every name leads somewhere, and to one thing only.
    fn check(&self) -> Result<(), String> {
        let mut points = HashSet::new();
        for lesson in self.chapters.iter().flat_map(|c| &c.lessons) {
            for point in &lesson.points {
                if !points.insert(&point.id) {
                    return Err(format!("知识点 {} 出现了两次", point.id));
                }
            }
            let asked = match &lesson.practice {
                Some(p) => p.asked().ok_or(format!("讲义 {} 的练习不对", lesson.id))?,
                None => Vec::new(),
            };
            let mut names = HashSet::new();
            for (name, under) in asked {
                if !names.insert(name) {
                    return Err(format!("题目 {}/{name} 出现了两次", lesson.id));
                }
                if !lesson.points.iter().any(|p| p.under == under) {
                    return Err(format!("题目 {}/{name} 没有对应的知识点", lesson.id));
                }
            }
            if let Some(lost) = lesson.drill.iter().find(|q| !names.contains(&***q)) {
                return Err(format!("小节练习里的 {}/{lost} 找不到", lesson.id));
            }
        }
        let asked = self.asked();
        let mut ids = HashSet::new();
        for set in &self.sets {
            if !ids.insert(&set.id) {
                return Err(format!("题集 {} 出现了两次", set.id));
            }
            if let Some(lost) = set.questions.iter().find(|q| !asked.contains(*q)) {
                return Err(format!("题集里的 {lost} 找不到"));
            }
        }
        Ok(())
    }
}

/// Whether it is the picture its name says.
fn check_picture(name: &str, bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_PICTURE {
        return Err(format!("图片 {name} 太大，最多 4 MB"));
    }
    let right = match name.rsplit('.').next() {
        Some("png") => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        Some("jpg") => bytes.starts_with(b"\xff\xd8\xff"),
        _ => bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP"),
    };
    if right {
        Ok(())
    } else {
        Err(format!("{name} 的内容和扩展名不是同一种图片"))
    }
}

fn practice(id: &str) -> String {
    format!("practice/{id}.js")
}
fn program(id: &str) -> String {
    format!("lessons/{id}.js")
}
fn handout(id: &str) -> String {
    format!("handout/{id}.json")
}

fn chinese() -> String {
    "zh-CN".into()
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
    // It goes into the page as it stands.
    if !made
        .language
        .split('-')
        .all(|p| (1..=8).contains(&p.len()) && p.bytes().all(|b| b.is_ascii_alphanumeric()))
    {
        return Err("language 要写成语言代号，例如 zh-CN".into());
    }
    Ok(made)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zip(name: &str, text: &str) -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file(name, SimpleFileOptions::default()).unwrap();
        zip.write_all(text.as_bytes()).unwrap();
        zip.finish().unwrap().into_inner()
    }
    fn made(format: &str, sdk: &str) -> Trouble {
        let text = format!(r#"{{"format":"{format}","sdk":"{sdk}"}}"#);
        trouble(&zip("manifest.json", &text))
    }

    #[test]
    fn a_file_says_why_it_is_turned_away() {
        assert_eq!(trouble(b""), Trouble::Broken);
        assert_eq!(trouble(b"%PDF-1.7"), Trouble::Alien);
        assert_eq!(trouble(b"{\"a\":1}"), Trouble::Alien);
        assert_eq!(trouble(b"{\"format\":\"lectio\"}"), Trouble::Behind);
        assert_eq!(trouble(&zip("word/document.xml", "")), Trouble::Alien);
        assert_eq!(trouble(&zip("manifest.json", "{}")), Trouble::Alien);
        let whole = zip("manifest.json", "{}");
        assert_eq!(trouble(&whole[..whole.len() / 2]), Trouble::Broken);
        assert_eq!(made(FORMAT, SDK), Trouble::Broken);
        assert_eq!(made("lectio-2", SDK), Trouble::Ahead);
        assert_eq!(made(FORMAT, "0.10"), Trouble::Ahead);
        assert_eq!(made(FORMAT, "0.0"), Trouble::Behind);
    }
}
