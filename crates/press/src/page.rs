//! One html that opens from a disk, without a network. The page itself was built
//! before (scripts/build-page.sh); only the lessons are put in here.
use crate::book::Book;
use base64::{Engine, prelude::BASE64_STANDARD};
use serde_json::json;

const PARAMS: &str = "<!--lectio:params-->";
const PACKAGE: &str = "<!--lectio:package-->";
const LANGUAGE: &str = "<!--lectio:language-->";
const TITLE: &str = "<!--lectio:title-->";

pub fn page(book: &Book, shell: &str) -> Result<String, String> {
    let lessons: serde_json::Map<_, _> = book
        .lessons()
        .map(|l| {
            let questions = json!({ "program": book.program(&l.id), "questions": l.questions, "formulas": l.formulas, "pictures": l.pictures });
            (l.id.clone(), questions)
        })
        .collect();
    let chapters: Vec<_> = book
        .outline
        .chapters
        .iter()
        .map(|c| {
            let lessons: Vec<_> = c
                .lessons
                .iter()
                .map(|l| json!({ "number": l.number, "id": l.id, "title": l.title, "headed": l.headed }))
                .collect();
            json!({ "title": c.title, "lessons": lessons })
        })
        .collect();
    let m = &book.manifest;
    let file = format!(
        "{}.lectio",
        m.title
            .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], " ")
    );
    let params = json!({
        "title": m.title,
        "authors": m.authors,
        "version": m.version,
        "language": m.language,
        "license": m.license,
        "homepage": m.homepage,
        "cut": book.cut,
        "file": if book.cut { None } else { Some(file) },
        "chapters": chapters,
        "lessons": lessons,
        "pictures": book.pictures(),
    });
    // Inside a script element only these could end it early.
    let params = params.to_string().replace('<', "\\u003c");
    let title = if book.cut {
        book.lessons().next().map_or("", |l| &l.title)
    } else {
        &m.title
    };
    let title = title.replace('&', "&amp;").replace('<', "&lt;");
    let package = BASE64_STANDARD.encode(&book.bytes);
    let mut out = String::with_capacity(shell.len() + params.len() + package.len());
    let mut rest = shell;
    for (mark, text) in [
        (LANGUAGE, &m.language),
        (TITLE, &title),
        (PARAMS, &params),
        (PACKAGE, &package),
    ] {
        let (before, after) = rest
            .split_once(mark)
            .ok_or("网页壳不对，请重新运行 scripts/build-page.sh")?;
        out.push_str(before);
        out.push_str(text);
        rest = after;
    }
    out.push_str(rest);
    Ok(out)
}
