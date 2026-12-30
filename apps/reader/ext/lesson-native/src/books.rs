//! A .lectio as the app takes it: checked as a whole, then handed over as one JSON.
use lectio_book::{Book, Manifest, Outline, Trouble, address, trouble};
use nsh_core::prelude::{blocking, module};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

/// Made by scripts/build-starter.sh. A course like any other.
pub(crate) const STARTER: &[u8] = include_bytes!("../starter.lectio");

#[derive(Serialize)]
struct Opened<'a> {
    /// Tells two files apart that call themselves the same version.
    print: String,
    manifest: &'a Manifest,
    outline: &'a Outline,
    /// By lesson. Nothing of them has run.
    programs: BTreeMap<&'a str, &'a str>,
    practices: BTreeMap<&'a str, &'a str>,
    pictures: BTreeMap<&'a str, String>,
    cover: Option<String>,
}

pub(crate) fn open(bytes: Vec<u8>) -> Result<String, String> {
    let print = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    let book = Book::read(bytes)?;
    let ids = || book.lessons().map(|l| &*l.id);
    serde_json::to_string(&Opened {
        print,
        manifest: &book.manifest,
        outline: &book.outline,
        programs: ids().map(|id| (id, book.program(id))).collect(),
        practices: ids()
            .filter_map(|id| Some((id, book.practice(id)?)))
            .collect(),
        pictures: book.pictures(),
        cover: book.cover().map(|(name, bytes)| address(name, bytes)),
    })
    .map_err(|e| e.to_string())
}

/// Courses as files.
#[module]
pub struct Books;

#[module]
impl Books {
    /// Reads a course and checks all of it. It fails when the file is not one.
    pub async fn open(bytes: Vec<u8>) -> Result<String, String> {
        blocking(move || open(bytes))
            .await
            .map_err(|e| e.to_string())?
    }
    /// Why `open` failed: "broken", "alien", "ahead" or "behind".
    pub async fn trouble(bytes: Vec<u8>) -> Result<String, String> {
        let kind = blocking(move || trouble(&bytes))
            .await
            .map_err(|e| e.to_string())?;
        Ok(match kind {
            Trouble::Broken => "broken",
            Trouble::Alien => "alien",
            Trouble::Ahead => "ahead",
            Trouble::Behind => "behind",
        }
        .into())
    }
    /// The one that comes with the app.
    pub fn starter() -> Result<String, String> {
        open(STARTER.to_vec())
    }
}
