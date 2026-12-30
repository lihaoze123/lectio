//! Whose work the app stands on, and on what terms. Made by scripts/build-licenses.py.
use nsh_core::prelude::*;
use serde::Deserialize;
use std::sync::LazyLock;

#[derive(Deserialize)]
struct All {
    texts: Vec<String>,
    works: Vec<(String, String, Vec<usize>)>,
}
// Read when somebody asks.
static ALL: LazyLock<All> =
    LazyLock::new(|| serde_json::from_str(include_str!("../licenses.json")).unwrap());

#[derive(Clone, Debug, JsObject)]
pub struct Work {
    pub name: String,
    pub license: String,
}

/// The licenses of all that is in the app.
#[module]
pub struct Works;

#[module]
impl Works {
    /// All of them, by name.
    pub fn list() -> Vec<Work> {
        let of = |(name, license, _): &(String, String, _)| Work {
            name: name.clone(),
            license: license.clone(),
        };
        ALL.works.iter().map(of).collect()
    }
    /// The terms of one of them in full, by its place in the list. Some have several.
    pub fn terms(index: u32) -> Vec<String> {
        let texts = ALL.works.get(index as usize).map(|(_, _, texts)| texts);
        let texts = texts.into_iter().flatten();
        texts.map(|i| ALL.texts[*i].clone()).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everyone_has_terms() {
        let all = Works::list();
        assert!(all.len() > 100);
        for (i, work) in all.iter().enumerate() {
            assert!(!work.license.is_empty(), "{}", work.name);
            assert!(!Works::terms(i as u32).is_empty(), "{}", work.name);
        }
    }
}
