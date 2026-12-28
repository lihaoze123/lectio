//! The compiler's way to set formulas. Reads [{"tex","inline"}], writes one plan or
//! one reason for each.
use lectio_notation::{Style, faces, typeset};
use serde::Deserialize;
use serde_json::{Value, json};
use std::io;

#[derive(Deserialize)]
struct Asked {
    tex: String,
    inline: bool,
}

// A line breaks before a sum or a relation. A product stays in one piece.
const BREAKS: &str = "=+−≈≤≥≠∝";

fn set(it: &Asked) -> Value {
    if let Err(why) = lectio_protocol::validate_math(&it.tex) {
        return json!({ "error": why });
    }
    let style = Style {
        inline: it.inline,
        breaks: BREAKS,
        widths: None,
        faces,
    };
    match typeset(&it.tex, &style) {
        Some(plan) => json!({ "plan": plan }),
        None => json!({ "error": "排不出来，检查括号是否成对，或把公式拆短" }),
    }
}

fn main() -> io::Result<()> {
    let asked: Vec<Asked> = serde_json::from_reader(io::stdin().lock())?;
    let made: Vec<_> = asked.iter().map(set).collect();
    println!("{}", serde_json::to_string(&made)?);
    Ok(())
}
