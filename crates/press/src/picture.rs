//! Diagrams and drawings as SVG for paper. What is lit also gets a heavier
//! line, so that it can still be told apart without colour.
use serde::Deserialize;
use std::fmt::Write;

pub const INK: &str = "#1C1C1E";
const SOFT: &str = "#5A5A5E";
const LINE: &str = "#87878A";
/// Around a photo, whose edge may be as white as the paper.
const HAIR: &str = "#C9C9CC";
const ACTION: &str = "#3455DE";
const LIT: &str = "#E9EEFF";
/// Red in a red-black tree. On paper without color it stays lighter than black.
const RED: &str = "#C0392B";

/// Parts that stand out: lit ones, ones to choose from, ones hidden until the answers.
#[derive(Clone, Default)]
pub struct Marks {
    pub lit: Vec<String>,
    pub among: Vec<String>,
    pub covered: Vec<String>,
}
impl Marks {
    fn lit(&self, id: &str) -> bool {
        self.lit.iter().any(|x| x == id)
    }
    fn among(&self, id: &str) -> bool {
        self.among.iter().any(|x| x == id)
    }
    fn covered(&self, id: &str) -> bool {
        self.covered.iter().any(|x| x == id)
    }
}

#[derive(Deserialize)]
pub struct Plan {
    pub width: f64,
    pub height: f64,
    nodes: Vec<Vertex>,
    edges: Vec<Edge>,
}
#[derive(Deserialize)]
struct Vertex {
    id: String,
    x: f64,
    y: f64,
    text: String,
    note: Option<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Edge {
    id: String,
    points: Vec<[f64; 2]>,
    label: Option<String>,
    label_at: Option<[f64; 2]>,
    #[serde(default)]
    dashed: bool,
    #[serde(default)]
    plain: bool,
}
#[derive(Deserialize)]
pub struct Drawing {
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub photos: Vec<Photo>,
    shapes: Vec<Shape>,
    labels: Vec<Word>,
}
#[derive(Deserialize)]
pub struct Photo {
    /// The name the lesson has for it, and later an address that holds the picture.
    pub src: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}
impl Photo {
    fn holds(&self, x: f64, y: f64) -> bool {
        (self.x..=self.x + self.width).contains(&x) && (self.y..=self.y + self.height).contains(&y)
    }
}
#[derive(Deserialize)]
struct Shape {
    part: Option<String>,
    shut: bool,
    path: String,
    points: Vec<Vec<[f64; 2]>>,
    fill: Option<String>,
    stroke: Option<String>,
    width: Option<f64>,
    dash: Option<Vec<f64>>,
    tip: Option<String>,
}
#[derive(Deserialize)]
struct Word {
    on: Option<String>,
    part: Option<String>,
    text: String,
    x: f64,
    y: f64,
    anchor: String,
    small: bool,
    strong: bool,
}

#[derive(Deserialize)]
struct Tick {
    at: f64,
    text: String,
}
#[derive(Deserialize)]
struct Dot {
    x: f64,
    y: f64,
    text: String,
    #[serde(default)]
    below: bool,
}
#[derive(Deserialize)]
struct Name {
    text: String,
    x: f64,
    y: f64,
    anchor: String,
    #[serde(default)]
    key: bool,
}
#[derive(Deserialize)]
pub struct Plot {
    pub width: f64,
    pub height: f64,
    left: f64,
    right: f64,
    base: f64,
    bottom: f64,
    ticks: Vec<Tick>,
    columns: Vec<Tick>,
    dots: Vec<Vec<Dot>>,
    names: Vec<Name>,
    bar: Option<f64>,
}
#[derive(Deserialize)]
struct Row {
    id: String,
    cells: Vec<String>,
}
#[derive(Deserialize)]
pub struct Chart {
    x: String,
    y: Option<String>,
    series: Vec<String>,
    rows: Vec<Row>,
    pub wide: Plot,
    pub narrow: Plot,
}
/// The colors of a chart, and what tells its lines apart without color.
const SERIES: [(&str, &str); 4] = [
    ("#3455DE", ""),
    ("#C2571A", "7 5"),
    ("#0F8A6D", "1 5"),
    ("#8A4FBF", "10 4 1 4"),
];

pub fn safe(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
fn hole(c: char) -> bool {
    ('\u{e000}'..='\u{f8ff}').contains(&c)
}
struct Say<'a> {
    text: &'a str,
    at: [f64; 2],
    size: f64,
    anchor: &'a str,
    strong: bool,
    ink: &'a str,
}
fn say(out: &mut String, it: &Say) {
    let [x, y] = it.at;
    if it.text.contains(hole) {
        // A blank to write in.
        let left = match it.anchor {
            "middle" => x - 22.0,
            "end" => x - 44.0,
            _ => x,
        };
        let _ = write!(
            out,
            r##"<rect x="{left}" y="{}" width="44" height="24" rx="4" fill="#fff" stroke="{INK}"/>"##,
            y - 12.0
        );
        return;
    }
    let family = if it.text.is_ascii() {
        "Geist"
    } else {
        "Source Han Sans SC"
    };
    let _ = write!(
        out,
        r#"<text x="{x}" y="{}" font-family="{family}" font-size="{}" font-weight="{}" text-anchor="{}" fill="{}">{}</text>"#,
        y + it.size * 0.35,
        it.size,
        if it.strong { 500 } else { 400 },
        it.anchor,
        it.ink,
        safe(it.text)
    );
}
fn tip(out: &mut String, to: [f64; 2], from: [f64; 2], ink: &str, width: f64) {
    let angle = (to[1] - from[1]).atan2(to[0] - from[0]);
    let end = |turn: f64| {
        [
            to[0] - 8.0 * (angle + turn).cos(),
            to[1] - 8.0 * (angle + turn).sin(),
        ]
    };
    let ([a, b], [c, d]) = (end(-0.75), end(0.75));
    let _ = write!(
        out,
        r#"<path d="M{a} {b}L{} {}L{c} {d}" fill="none" stroke="{ink}" stroke-width="{width}"/>"#,
        to[0], to[1]
    );
}
fn sheet(width: f64, height: f64, inside: &str) -> String {
    // A little room, so that lines on the edge are not cut in half.
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 {} {}" width="{}" height="{}" stroke-linecap="round" stroke-linejoin="round">{inside}</svg>"#,
        width + 6.0,
        height + 6.0,
        width + 6.0,
        height + 6.0
    )
}

pub fn diagram(plan: &Plan, marks: &Marks) -> String {
    let mut out = String::new();
    let mut edges: Vec<_> = plan.edges.iter().collect();
    edges.sort_by_key(|e| marks.lit(&e.id));
    for e in edges {
        let lit = marks.lit(&e.id);
        let (ink, width) = if lit { (ACTION, 3.0) } else { (LINE, 1.5) };
        let path: Vec<_> = e.points.iter().map(|[x, y]| format!("{x} {y}")).collect();
        let _ = write!(
            out,
            r#"<path d="M{}" fill="none" stroke="{ink}" stroke-width="{width}"{}/>"#,
            path.join("L"),
            if e.dashed {
                r#" stroke-dasharray="6 5""#
            } else {
                ""
            }
        );
        if let (false, [.., from, to]) = (e.plain, e.points.as_slice()) {
            tip(&mut out, *to, *from, ink, width);
        }
        if let (Some(text), Some([x, y])) = (&e.label, e.label_at) {
            say(
                &mut out,
                &Say {
                    text,
                    at: [x, y],
                    size: 13.0,
                    anchor: "middle",
                    strong: false,
                    ink: if lit { ACTION } else { SOFT },
                },
            );
        }
    }
    for n in &plan.nodes {
        let (lit, covered) = (marks.lit(&n.id), marks.covered(&n.id));
        let _ = write!(
            out,
            r##"<rect x="{}" y="{}" width="96" height="56" rx="10" fill="{}" stroke="{}" stroke-width="{}"{}/>"##,
            n.x,
            n.y,
            if lit { LIT } else { "#fff" },
            if lit { ACTION } else { LINE },
            if lit { 2.5 } else { 1.2 },
            if marks.among(&n.id) || covered {
                r#" stroke-dasharray="4 3""#
            } else {
                ""
            }
        );
        if covered {
            continue;
        }
        let middle = n.x + 48.0;
        let up = if n.note.is_some() { 20.0 } else { 28.0 };
        // Twelve pixels a word at most, or a long one leaves its box.
        let wide: f64 = n
            .text
            .chars()
            .map(|c| if c.is_ascii() { 0.6 } else { 1.0 })
            .sum();
        say(
            &mut out,
            &Say {
                text: &n.text,
                at: [middle, n.y + up],
                size: (88.0 / wide.max(1.0)).min(15.0),
                anchor: "middle",
                strong: true,
                ink: INK,
            },
        );
        if let Some(note) = &n.note {
            say(
                &mut out,
                &Say {
                    text: note,
                    at: [middle, n.y + 39.0],
                    size: 12.0,
                    anchor: "middle",
                    strong: false,
                    ink: SOFT,
                },
            );
        }
    }
    sheet(plan.width, plan.height, &out)
}

/// A photo by itself, with a hair line around it.
pub fn photo(src: &str, width: f64, height: f64) -> String {
    // The line has to be there after a large photo has been made small.
    let hair = width / 900.0;
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}"><image width="{width}" height="{height}" href="{}"/><rect x="{}" y="{}" width="{}" height="{}" fill="none" stroke="{HAIR}" stroke-width="{hair}"/></svg>"#,
        safe(src),
        hair / 2.0,
        hair / 2.0,
        width - hair,
        height - hair
    )
}

pub fn drawing(it: &Drawing, marks: &Marks) -> String {
    let mut out = String::new();
    let has = |part: &Option<String>, test: fn(&Marks, &str) -> bool| {
        part.as_deref().is_some_and(|id| test(marks, id))
    };
    for p in &it.photos {
        let place = format!(
            r#"x="{}" y="{}" width="{}" height="{}""#,
            p.x, p.y, p.width, p.height
        );
        let _ = write!(
            out,
            r#"<image {place} href="{}"/><rect {place} fill="none" stroke="{HAIR}" stroke-width=".7"/>"#,
            safe(&p.src)
        );
    }
    for s in &it.shapes {
        let (lit, covered) = (has(&s.part, Marks::lit), has(&s.part, Marks::covered));
        if covered && !s.shut {
            continue;
        }
        // On a photo a frame has no ground, but it still has to hide what is asked for.
        let hides = covered && !it.photos.is_empty();
        let filled = s.shut && (hides || s.fill.as_deref() != Some("none"));
        let fill = match (filled, lit, s.fill.as_deref()) {
            (false, ..) => "none",
            (_, _, Some("red")) if !covered => RED,
            (_, _, Some("black")) if !covered => INK,
            (_, true, _) => LIT,
            (_, _, Some("ink")) if !covered => INK,
            _ => "#fff",
        };
        let line = if s.stroke.as_deref() == Some("none") && !lit {
            "none"
        } else if lit {
            ACTION
        } else {
            LINE
        };
        let width = if lit { 3.0 } else { s.width.unwrap_or(1.5) };
        let dash = match &s.dash {
            Some(d) => d.iter().map(f64::to_string).collect::<Vec<_>>().join(" "),
            None if covered || (s.shut && has(&s.part, Marks::among)) => "4 3".into(),
            None => String::new(),
        };
        // The path holds only commands and numbers: the compiler wrote it, and it is checked again here.
        let plain = |b: u8| b"MLCZ -.".contains(&b) || b.is_ascii_digit();
        if !s.path.bytes().all(plain) {
            continue;
        }
        if !it.photos.is_empty() && line != "none" {
            // Whatever the photo looks like there, the line stands out from it.
            let _ = write!(
                out,
                r##"<path d="{}" fill="none" stroke="#fff" stroke-width="{}"/>"##,
                s.path,
                width + 3.0
            );
        }
        let _ = write!(
            out,
            r#"<path d="{}" fill="{fill}" stroke="{line}" stroke-width="{width}"{}/>"#,
            s.path,
            if dash.is_empty() {
                String::new()
            } else {
                format!(r#" stroke-dasharray="{dash}""#)
            }
        );
        let tips = s.tip.as_deref();
        if let (Some("end" | "both"), Some([.., from, to])) =
            (tips, s.points.last().map(Vec::as_slice))
        {
            tip(&mut out, *to, *from, line, width);
        }
        if let (Some("start" | "both"), Some([to, from, ..])) =
            (tips, s.points.first().map(Vec::as_slice))
        {
            tip(&mut out, *to, *from, line, width);
        }
    }
    for w in &it.labels {
        if has(&w.part, Marks::covered) {
            continue;
        }
        let size = if w.small { 13.0 } else { 16.0 };
        if w.on.is_none() && it.photos.iter().any(|p| p.holds(w.x, w.y)) {
            let letter = |c: char| if c.is_ascii() { 0.58 } else { 1.0 };
            let wide = w.text.chars().map(letter).sum::<f64>() * size + 8.0;
            let left = match w.anchor.as_str() {
                "middle" => w.x - wide / 2.0,
                "end" => w.x + 4.0 - wide,
                _ => w.x - 4.0,
            };
            let _ = write!(
                out,
                r##"<rect x="{left}" y="{}" width="{wide}" height="{}" rx="4" fill="#fff"/>"##,
                w.y - size * 0.75,
                size * 1.5
            );
        }
        say(
            &mut out,
            &Say {
                text: &w.text,
                at: [w.x, w.y],
                size,
                anchor: &w.anchor,
                strong: w.strong || has(&w.part, Marks::lit),
                ink: match w.on.as_deref() {
                    Some("ink") if has(&w.part, Marks::lit) => INK,
                    Some(_) => "#fff",
                    None if w.small => SOFT,
                    None => INK,
                },
            },
        );
    }
    sheet(it.width, it.height, &out)
}

pub fn chart(it: &Chart, plot: &Plot, marks: &Marks) -> String {
    let mut out = String::new();
    let word = |out: &mut String, text: &str, x: f64, y: f64, anchor: &str, ink: &str| {
        let strong = ink == INK;
        say(
            out,
            &Say {
                text,
                at: [x, y],
                size: 13.0,
                anchor,
                strong,
                ink,
            },
        );
    };
    let rule = |out: &mut String, y: f64, ink: &str| {
        let _ = write!(
            out,
            r#"<path d="M{} {y}H{}" stroke="{ink}" stroke-width="1"/>"#,
            plot.left, plot.right
        );
    };
    for t in &plot.ticks {
        rule(&mut out, t.at, "#E3E3E5");
        word(&mut out, &t.text, plot.left - 8.0, t.at, "end", SOFT);
    }
    rule(&mut out, plot.base, LINE);
    for c in &plot.columns {
        word(&mut out, &c.text, c.at, plot.bottom + 14.0, "middle", SOFT);
    }
    let middle = (plot.left + plot.right) / 2.0;
    word(&mut out, &it.x, middle, plot.bottom + 34.0, "middle", SOFT);
    if let Some(y) = &it.y {
        word(&mut out, y, 0.0, 9.0, "start", SOFT);
    }
    for (s, line) in plot.dots.iter().enumerate() {
        let (ink, dash) = SERIES[s % SERIES.len()];
        if plot.bar.is_none() {
            let path: Vec<_> = line.iter().map(|d| format!("{} {}", d.x, d.y)).collect();
            let _ = write!(
                out,
                r#"<path d="M{}" fill="none" stroke="{ink}" stroke-width="2" stroke-dasharray="{}"/>"#,
                path.join("L"),
                if dash.is_empty() { "none" } else { dash }
            );
        }
        for (dot, row) in line.iter().zip(&it.rows) {
            let part = if it.series.len() > 1 {
                format!("{}-{}", it.series[s], row.id)
            } else {
                row.id.clone()
            };
            let lit = marks.lit(&part) || marks.lit(&row.id);
            let covered = marks.covered(&part);
            if let Some(wide) = plot.bar {
                let (top, high) = (dot.y.min(plot.base), (dot.y - plot.base).abs());
                let _ = write!(
                    out,
                    r##"<rect x="{}" y="{top}" width="{wide}" height="{high}" fill="{}" stroke="{}" stroke-width="{}"/>"##,
                    dot.x - wide / 2.0,
                    if covered { "#fff" } else { ink },
                    if lit { INK } else { ink },
                    if lit { 2.5 } else { 0.0 },
                );
            } else {
                let _ = write!(
                    out,
                    r##"<circle cx="{}" cy="{}" r="{}" fill="{}" stroke="{}" stroke-width="2"/>"##,
                    dot.x,
                    dot.y,
                    if lit { 6.0 } else { 4.0 },
                    if marks.among(&part) || covered {
                        "#fff"
                    } else {
                        ink
                    },
                    if marks.among(&part) || covered {
                        ink
                    } else {
                        "#fff"
                    },
                );
            }
            let text = if lit { &row.cells[s + 1] } else { &dot.text };
            if !covered && !text.is_empty() {
                let off = if dot.below { 16.0 } else { -16.0 };
                word(&mut out, text, dot.x, dot.y + off, "middle", INK);
            }
        }
    }
    for (s, n) in plot.names.iter().enumerate() {
        let (ink, dash) = SERIES[s % SERIES.len()];
        if n.key {
            let _ = write!(
                out,
                r#"<path d="M{} {}h18" stroke="{ink}" stroke-width="{}" stroke-dasharray="{}"/>"#,
                n.x - 26.0,
                n.y,
                if plot.bar.is_some() { 10 } else { 2 },
                if dash.is_empty() || plot.bar.is_some() {
                    "none"
                } else {
                    dash
                }
            );
        }
        word(&mut out, &n.text, n.x, n.y, &n.anchor, INK);
    }
    sheet(plot.width, plot.height, &out)
}
