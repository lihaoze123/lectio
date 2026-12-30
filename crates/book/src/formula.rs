//! Formulas as the compiler set them: outlines, rules and labels in em. See
//! crates/notation. They come from a package, so they are checked before use.
use serde::{Deserialize, Serialize};
use std::fmt::Write;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Plan {
    pub paths: Vec<String>,
    pub terms: Vec<Term>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Term {
    pub width: f64,
    pub height: f64,
    pub depth: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sign: Option<char>,
    shapes: Vec<Shape>,
    rules: Vec<Rule>,
    labels: Vec<Label>,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Shape {
    x: f64,
    y: f64,
    path: usize,
    scale: f64,
    stroke: bool,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    x: f64,
    y: f64,
    width: f64,
    thickness: f64,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Label {
    x: f64,
    y: f64,
    scale: f64,
    text: String,
}

/// Room around a term, in em. Slanted letters reach past their own width.
pub const MARGIN: f64 = 0.1;

pub fn safe(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

impl Plan {
    pub fn check(&self) -> Result<(), String> {
        let plain = |p: &String| {
            p.bytes()
                .all(|b| b"MLQCZ ,.-".contains(&b) || b.is_ascii_digit())
        };
        let near = |n: f64| n.is_finite() && n.abs() <= 1024.0;
        let fits = |t: &Term| {
            [t.width, t.height, t.depth]
                .iter()
                .all(|n| near(*n) && *n >= 0.0)
                && t.shapes
                    .iter()
                    .all(|s| s.path < self.paths.len() && [s.x, s.y, s.scale].into_iter().all(near))
                && t.rules
                    .iter()
                    .all(|r| [r.x, r.y, r.width, r.thickness].into_iter().all(near))
                && t.labels.iter().all(|l| {
                    [l.x, l.y, l.scale].into_iter().all(near) && l.text.chars().count() == 1
                })
        };
        if self.paths.iter().all(plain) && self.terms.iter().all(fits) && !self.terms.is_empty() {
            Ok(())
        } else {
            Err("公式的图形不对".into())
        }
    }

    pub fn draw(&self, term: &Term, ink: &str) -> String {
        let (w, h) = (
            term.width + 2.0 * MARGIN,
            term.height + term.depth + 2.0 * MARGIN,
        );
        let mut out = format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" width="{}" height="{}" viewBox="{} {} {w} {h}" fill="{ink}">"#,
            w * 100.0,
            h * 100.0,
            -MARGIN,
            -MARGIN
        );
        for s in &term.shapes {
            let paint = if s.stroke {
                format!(r#"fill="none" stroke="{ink}" stroke-width=".04""#)
            } else {
                String::new()
            };
            let _ = write!(
                out,
                r#"<path transform="translate({} {}) scale({} {})" d="{}" {paint}/>"#,
                s.x,
                s.y,
                s.scale.abs(),
                s.scale,
                self.paths[s.path]
            );
        }
        for r in &term.rules {
            let _ = write!(
                out,
                r#"<rect x="{}" y="{}" width="{}" height="{}"/>"#,
                r.x,
                r.y - r.thickness / 2.0,
                r.width,
                r.thickness
            );
        }
        for l in &term.labels {
            let _ = write!(
                out,
                r#"<text x="{}" y="{}" font-family="Source Han Sans SC" font-size="{}">{}</text>"#,
                l.x,
                l.y,
                l.scale,
                safe(&l.text)
            );
        }
        out + "</svg>"
    }
}
