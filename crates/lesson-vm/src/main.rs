//! The compiler's trial run: the same interpreter and the same checks as the app.
//! One JSON value a line. First {"sdk","program"}, then events.
use lectio_lesson_vm::Lesson;
use serde::Deserialize;
use std::io::{self, BufRead, Write};

#[derive(Deserialize)]
struct Start {
    sdk: String,
    program: String,
}

fn main() -> io::Result<()> {
    let mut lines = io::stdin().lock().lines();
    let mut out = io::stdout().lock();
    let Some(first) = lines.next() else {
        return Ok(());
    };
    let Start { sdk, program } = serde_json::from_str(&first?)?;
    let mut say = |result: Result<_, String>| -> io::Result<()> {
        let line = match result {
            Ok(turn) => serde_json::to_string(&turn)?,
            Err(error) => serde_json::json!({ "error": error }).to_string(),
        };
        writeln!(out, "{line}")?;
        out.flush()
    };
    match Lesson::open(sdk, program) {
        Err(error) => say(Err(error)),
        Ok((mut lesson, turn)) => {
            say(Ok(turn))?;
            for line in lines {
                say(lesson.send(line?))?;
            }
            Ok(())
        }
    }
}
