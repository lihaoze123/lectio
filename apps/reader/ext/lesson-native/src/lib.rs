//! Opens and keeps courses, and hands their lessons to the sandbox.
mod books;
#[cfg(all(target_os = "linux", not(test)))]
mod draw;
mod export;
mod keep;
mod place;
mod works;

use lectio_lesson_vm::{Lesson, Turn};
use nsh_core::prelude::*;
use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex, MutexGuard},
};

#[native_module("lesson-native")]
fn native(registry: &mut Registry) {
    registry.module::<Lessons>();
    registry.module::<books::Books>();
    registry.module::<keep::Keep>();
    registry.module::<place::Place>();
    registry.module::<export::Export>();
    registry.module::<works::Works>();
}

const MAX_OPEN: usize = 32;
type Open = HashMap<u32, Lesson>;
static OPEN: LazyLock<Mutex<(u32, Open)>> = LazyLock::new(Default::default);
fn open_lessons() -> MutexGuard<'static, (u32, Open)> {
    OPEN.lock().unwrap_or_else(|e| e.into_inner())
}
fn text(turn: &Turn) -> Result<String, String> {
    serde_json::to_string(turn).map_err(|e| e.to_string())
}

/// A started lesson and what it draws first, as checked JSON.
#[derive(Clone, Debug, JsObject)]
pub struct Started {
    pub id: u32,
    pub turn: String,
}

/// Compiled lessons, each in an interpreter of its own.
#[module]
pub struct Lessons;

#[module]
impl Lessons {
    /// Starts a lesson. It reaches no file, network or part of the app.
    pub fn open(sdk: String, program: String) -> Result<Started, String> {
        if open_lessons().1.len() >= MAX_OPEN {
            return Err("打开的讲义太多".into());
        }
        let (lesson, turn) = Lesson::open(sdk, program)?;
        let turn = text(&turn)?;
        let mut open = open_lessons();
        open.0 = open.0.wrapping_add(1);
        let id = open.0;
        open.1.insert(id, lesson);
        Ok(Started { id, turn })
    }

    /// Makes the next `open` quick. It returns at once.
    pub fn prepare(sdk: String) -> Result<(), String> {
        Lesson::prepare(sdk)
    }

    /// Passes one event on and gives back the whole tree, checked. An error ends the lesson.
    pub fn send(id: u32, event: String) -> Result<String, String> {
        let mut open = open_lessons();
        let result = open
            .1
            .get_mut(&id)
            .ok_or("讲义已经关上")?
            .send(event)
            .and_then(|turn| text(&turn));
        if result.is_err() {
            open.1.remove(&id);
        }
        result
    }

    /// Ends a lesson and frees what it held.
    pub fn close(id: u32) {
        open_lessons().1.remove(&id);
    }
}
