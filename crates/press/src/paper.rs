//! The printed version. The content is data to one fixed template, so nothing an
//! author wrote is ever read as Typst.
use crate::picture::{self, Marks};
use lectio_book::{
    Book,
    formula::{MARGIN, Plan},
};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, HashMap},
    path::Path,
};
use typst::{
    Library, LibraryExt, World,
    diag::{FileError, FileResult, SourceDiagnostic},
    foundations::{Bytes, Datetime, Duration, Smart},
    syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot},
    text::{Font, FontBook},
    utils::{LazyHash, Scalar},
};
use typst_kit::fonts::{FontStore, scan};
use typst_layout::PagedDocument;
use typst_pdf::{PdfOptions, pdf};
use typst_render::{RenderOptions, render};

const LATIN: [&str; 2] = ["Geist", "Geist Mono"];
/// The first there is. The app brings a cut-down Noto, which has the same shapes.
const HAN: [&str; 2] = ["Source Han Sans SC", "Noto Sans CJK SC"];

struct Desk {
    library: LazyHash<Library>,
    fonts: FontStore,
    main: Source,
    files: HashMap<FileId, Bytes>,
}
fn id(name: &str) -> Result<FileId, String> {
    let path = VirtualPath::new(name).map_err(|e| format!("{e:?}"))?;
    Ok(RootedPath::new(VirtualRoot::Project, path).intern())
}
impl World for Desk {
    fn library(&self) -> &LazyHash<Library> {
        &self.library
    }
    fn book(&self) -> &LazyHash<FontBook> {
        self.fonts.book()
    }
    fn main(&self) -> FileId {
        self.main.id()
    }
    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.main.id() {
            Ok(self.main.clone())
        } else {
            Err(FileError::AccessDenied)
        }
    }
    // Nothing on the disk can be reached from the template.
    fn file(&self, id: FileId) -> FileResult<Bytes> {
        self.files.get(&id).cloned().ok_or(FileError::AccessDenied)
    }
    fn font(&self, index: usize) -> Option<Font> {
        self.fonts.font(index)
    }
    fn today(&self, _: Option<Duration>) -> Option<Datetime> {
        None
    }
}

fn names(value: &Value) -> Vec<String> {
    let all = value.as_array().into_iter().flatten();
    all.filter_map(|x| x.as_str().map(Into::into)).collect()
}

/// Turns pictures into files the template can place.
struct Pictures<'a> {
    made: Vec<(String, String)>,
    /// The photos of the book by file name, and what the lesson being set calls them.
    photos: BTreeMap<&'a str, String>,
    names: &'a BTreeMap<String, String>,
}
impl Pictures<'_> {
    /// An address that holds the photo.
    fn photo(&self, name: &str) -> Result<String, String> {
        let file = self.names.get(name).map(String::as_str);
        file.and_then(|f| self.photos.get(f))
            .cloned()
            .ok_or(format!("教材里没有图片 {name}"))
    }
    fn add(&mut self, svg: String) -> String {
        let name = format!("picture-{}.svg", self.made.len());
        self.made.push((name.clone(), svg));
        name
    }
    // Every formula in the text, wherever it stands.
    fn formulas(&mut self, value: &mut Value) -> Result<(), String> {
        if value.get("paths").is_some() {
            let plan: Plan = serde_json::from_value(value.take())
                .map_err(|e| format!("打印版的公式不对：{e}"))?;
            plan.check()?;
            let terms: Vec<_> = plan
                .terms
                .iter()
                .map(|t| {
                    let name = self.add(plan.draw(t, picture::INK));
                    json!({ "name": name, "width": t.width, "height": t.height, "depth": t.depth, "sign": t.sign })
                })
                .collect();
            *value = json!({ "terms": terms, "margin": MARGIN });
            return Ok(());
        }
        match value {
            Value::Array(all) => all.iter_mut().try_for_each(|v| self.formulas(v)),
            Value::Object(all) => all.values_mut().try_for_each(|v| self.formulas(v)),
            _ => Ok(()),
        }
    }
    fn walk(&mut self, node: &mut Value, marks: &Marks) -> Result<(), String> {
        if let Value::Array(all) = node {
            return all.iter_mut().try_for_each(|n| self.walk(n, marks));
        }
        let kind = node["type"].as_str().unwrap_or_default().to_owned();
        let bad = |e: serde_json::Error| format!("打印版的 <{kind}> 不对：{e}");
        let mut marks = marks.clone();
        if ["Prose", "Pitfall", "Example", "Notes", "Formula"].contains(&kind.as_str()) {
            return self.formulas(&mut node["props"]);
        }
        if kind == "Question" {
            let among = names(&node["props"]["among"]);
            if node["props"]["use"] == "reveal" {
                marks.covered = among;
            } else {
                marks.among = among;
            }
            self.walk(&mut node["props"]["after"], &Marks::default())?;
        }
        if kind == "Board" {
            let figures = node["props"]["figures"].as_array_mut();
            for figure in figures.into_iter().flatten() {
                self.walk(&mut figure["children"], &marks)?;
            }
        }
        if ["Diagram", "Drawing", "Chart"].contains(&kind.as_str()) {
            let p = &node["props"];
            marks.lit = names(&p["lit"]);
            let sheet = |name: String, w: f64, h: f64| json!({ "name": name, "width": w + 6.0, "height": h + 6.0 });
            let mut ways = Vec::new();
            if kind == "Diagram" {
                for way in ["wide", "tall"] {
                    let plan: picture::Plan =
                        serde_json::from_value(p[way].clone()).map_err(bad)?;
                    let name = self.add(picture::diagram(&plan, &marks));
                    ways.push(sheet(name, plan.width, plan.height));
                }
            } else if kind == "Chart" {
                let it: picture::Chart = serde_json::from_value(p.clone()).map_err(bad)?;
                for plot in [&it.wide, &it.narrow] {
                    let name = self.add(picture::chart(&it, plot, &marks));
                    ways.push(sheet(name, plot.width, plot.height));
                }
            } else {
                let mut it: picture::Drawing = serde_json::from_value(p.clone()).map_err(bad)?;
                for photo in &mut it.photos {
                    photo.src = self.photo(&photo.src)?;
                }
                let name = self.add(picture::drawing(&it, &marks));
                ways.push(sheet(name, it.width, it.height));
            }
            node["props"] = json!({ "label": p["label"], "caption": p["caption"], "ways": ways });
        }
        if kind == "Photo" {
            let p = &node["props"];
            let of = |name: &str| p[name].as_f64().unwrap_or_default();
            let (width, height) = (of("width"), of("height"));
            let src = self.photo(p["src"].as_str().unwrap_or_default())?;
            let name = self.add(picture::photo(&src, width, height));
            node["props"] = json!({ "label": p["label"], "caption": p["caption"], "ways": [{ "name": name, "width": width, "height": height }] });
        }
        match node.get_mut("children") {
            Some(children) => self.walk(children, &marks),
            None => Ok(()),
        }
    }
}

/// The book as a PDF for A4. `fonts` are the folders to take fonts from.
pub fn paper<'a>(
    book: &Book,
    fonts: impl IntoIterator<Item = &'a Path>,
) -> Result<Vec<u8>, String> {
    let document = lay_out(book, fonts)?;
    let options = PdfOptions {
        ident: Smart::Custom(format!("{} {}", book.manifest.id, book.manifest.version)),
        creator: Smart::Custom(Some("Lectio".into())),
        ..Default::default()
    };
    pdf(&document, &options).map_err(|errors| {
        let all: Vec<_> = errors.iter().map(|e| e.message.to_string()).collect();
        format!("排版出错：{}", all.join("\n"))
    })
}

/// The same pages as PNGs, for whoever checks how it looks.
pub fn sheets<'a>(
    book: &Book,
    fonts: impl IntoIterator<Item = &'a Path>,
) -> Result<Vec<Vec<u8>>, String> {
    let options = RenderOptions {
        pixel_per_pt: Scalar::new(1.5),
        ..Default::default()
    };
    lay_out(book, fonts)?
        .pages()
        .iter()
        .map(|page| {
            render(page, &options)
                .encode_png()
                .map_err(|e| e.to_string())
        })
        .collect()
}

fn lay_out<'a>(
    book: &Book,
    fonts: impl IntoIterator<Item = &'a Path>,
) -> Result<PagedDocument, String> {
    let mut store = FontStore::new();
    for folder in fonts {
        store.extend(scan(folder));
    }
    let has = |family: &&str| store.book().contains_family(&family.to_lowercase());
    let missing = |family: &str| {
        format!(
            "找不到字体 {family}。请在 nix develop 里运行，或用 LECTIO_PRINT_FONTS 指明字体文件夹"
        )
    };
    if let Some(family) = LATIN.iter().find(|f| !has(f)) {
        return Err(missing(family));
    }
    let han = *HAN.iter().find(|f| has(f)).ok_or_else(|| missing(HAN[0]))?;
    let nothing = BTreeMap::new();
    let mut pictures = Pictures {
        made: Vec::new(),
        photos: book.pictures(),
        names: &nothing,
    };
    let mut chapters = Vec::new();
    for chapter in &book.outline.chapters {
        let mut lessons = Vec::new();
        for l in &chapter.lessons {
            let mut nodes = book.handout(&l.id)?;
            pictures.names = &l.pictures;
            pictures.walk(&mut nodes, &Marks::default())?;
            lessons
                .push(json!({ "id": l.id, "number": l.number, "title": l.title, "nodes": nodes }));
        }
        chapters.push(json!({ "title": chapter.title, "lessons": lessons }));
    }
    let data = json!({ "book": book.manifest, "han": han, "cut": book.cut, "chapters": chapters });
    let mut files = HashMap::from([(id("book.json")?, Bytes::from_string(data.to_string()))]);
    for (name, svg) in pictures.made {
        files.insert(id(&name)?, Bytes::from_string(svg));
    }
    let desk = Desk {
        library: LazyHash::new(Library::default()),
        fonts: store,
        main: Source::new(id("paper.typ")?, include_str!("paper.typ").into()),
        files,
    };
    let explain = |errors: &[SourceDiagnostic]| {
        let all: Vec<_> = errors
            .iter()
            .map(|e| {
                let line = typst::WorldExt::range(&desk, e.span)
                    .and_then(|r| desk.main.lines().byte_to_line(r.start));
                match line {
                    Some(n) => format!("paper.typ:{} {}", n + 1, e.message),
                    None => e.message.to_string(),
                }
            })
            .collect();
        format!("排版出错：{}", all.join("\n"))
    };
    let made = typst::compile::<PagedDocument>(&desk);
    let document = made.output.map_err(|e| explain(&e))?;
    // A missing letter would print as an empty box.
    if !made.warnings.is_empty() {
        return Err(explain(&made.warnings));
    }
    Ok(document)
}
