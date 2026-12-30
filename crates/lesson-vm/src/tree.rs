//! What a lesson may draw. Anything not listed here is refused, name by name.
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::Value;
use std::collections::HashSet;

const MAX_NODES: usize = 4000;
const MAX_DEPTH: usize = 48;

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Turn {
    pub tree: Vec<Node>,
    pub problems: Vec<Problem>,
}
/// Something the author has to mend. `at` is "file:line" in a trial run.
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Problem {
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Node {
    pub id: u32,
    #[serde(rename = "type")]
    pub kind: String,
    pub props: Value,
    pub children: Vec<Node>,
}

/// A function stays in the lesson. Only its number comes out.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
#[allow(dead_code)]
struct Call {
    call: String,
}
macro_rules! shapes {
    ($($(#[$meta:meta])* $name:ident { $($(#[$fm:meta])* $field:ident: $type:ty),* $(,)? })*) => { $(
        $(#[$meta])*
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields, rename_all = "camelCase")]
        #[allow(dead_code)]
        struct $name { $($(#[$fm])* $field: $type),* }
    )* };
}
shapes! {
    Title { text: String }
    Heading { text: String, level: u8 }
    Prose { markdown: String, #[serde(default)] calls: Vec<Call> }
    Show { open: bool }
    /// The words of the three below are markdown, as in `Prose`. The outlines of a formula are not here.
    Formula { tex: String }
    Pitfall { markdown: String }
    Example { question: String, steps: Vec<String>, result: String }
    Notes { items: Vec<String> }
    /// `src` is a name the lesson has for a picture. The app looks it up and opens nothing else.
    Photo { src: String, label: String, caption: Option<String>, width: f64, height: f64 }
    /// What only a printed version needs comes last: `prints` and `texts`.
    Board { name: String, label: Option<String>, keep: Option<String>, prints: Option<Vec<Call>> }
    /// `route` comes only while a `<Walk>` is compiled: what is right at every
    /// turning, and which one comes next.
    Question { name: String, route: Option<Vec<Turning>> }
    Turning { right: Vec<String>, to: Vec<usize>, others: Vec<String> }
    Choose { name: String, label: String, labels: Vec<String>, value: usize, on_change: Call }
    Steps { name: String, text: String, first: bool, last: bool, on_previous: Call, on_next: Call, #[serde(default)] play: bool, on_first: Option<Call>, texts: Vec<String>, now: usize, on_step: Call, times: Option<Vec<Option<f64>>>, waits: Option<Vec<Option<f64>>>, prints: Option<Vec<Call>> }
    /// Every picture the steps show. Its children are the one that stands there now.
    Beat { frames: Vec<usize>, #[serde(default)] smooth: bool }
    Film { beats: Vec<Beat>, frames: Vec<Vec<Node>> }
    /// Parts that are lit now, and parts that lead somewhere when pressed.
    Spots { lit: Vec<String>, leads: Vec<String>, on_part: Call }
    Line { id: String, text: String }
    Code { id: String, language: String, lines: Vec<Line>, spots: Option<Spots> }
    Column { id: String, name: String, #[serde(default)] number: bool }
    Row { id: String, cells: Vec<String> }
    Table { id: String, label: String, r#use: Use, columns: Vec<Column>, rows: Vec<Row>, spots: Option<Spots> }
    Sequence { id: String, items: Vec<Line>, reading: Option<usize>, spots: Option<Spots>, edit: Option<Vec<String>>, first: Option<Vec<String>>, on_edit: Option<Call> }
    /// `items` is the row as it stands. With `steps` the app has every row and plays the change.
    Block { id: String, text: String, name: String }
    Blocks { id: String, slots: usize, #[serde(default)] slotted: bool, items: Vec<Block>, #[serde(default)] colored: bool, now: Option<usize>, steps: Option<Vec<Vec<Block>>>, about: Option<Vec<String>>, label: Option<String>, notes: Option<Vec<String>>, note: Option<String>, spots: Option<Spots> }
    Vertex { id: String, x: f64, y: f64, text: String, note: Option<String> }
    Edge { id: String, points: Vec<[f64; 2]>, label: Option<String>, label_at: Option<[f64; 2]>, #[serde(default)] dashed: bool, #[serde(default)] plain: bool }
    Plan { width: f64, height: f64, nodes: Vec<Vertex>, edges: Vec<Edge> }
    Diagram { id: String, label: String, caption: Option<String>, wide: Plan, tall: Plan, spots: Option<Spots> }
    Shape { key: usize, part: Option<String>, shut: bool, path: String, points: Vec<Vec<[f64; 2]>>, fill: Option<String>, stroke: Option<String>, width: Option<f64>, dash: Option<Vec<f64>>, tip: Option<String>, ends: Option<Vec<String>> }
    Word { key: usize, on: Option<String>, part: Option<String>, text: String, x: f64, y: f64, anchor: String, small: bool, strong: bool }
    Spot { id: String, name: String }
    Image { src: String, x: f64, y: f64, width: f64, height: f64 }
    Drawing { id: String, label: String, caption: Option<String>, width: f64, height: f64, photos: Option<Vec<Image>>, shapes: Vec<Shape>, labels: Vec<Word>, parts: Vec<Spot>, spots: Option<Spots> }
    Tick { at: f64, text: String }
    Dot { x: f64, y: f64, text: String, #[serde(default)] below: bool }
    Name { text: String, x: f64, y: f64, anchor: String, #[serde(default)] key: bool }
    Plot { width: f64, height: f64, left: f64, right: f64, top: f64, base: f64, bottom: f64, ticks: Vec<Tick>, columns: Vec<Tick>, dots: Vec<Vec<Dot>>, names: Vec<Name>, bar: Option<f64> }
    Chart { id: String, label: String, caption: Option<String>, x: String, y: Option<String>, series: Vec<String>, rows: Vec<Row>, wide: Plot, narrow: Plot, spots: Option<Spots> }
    Part { part: String, name: String, note: Option<String>, #[serde(default)] lit: bool, on_press: Option<Call>, width: Option<f64>, height: Option<f64>, block: Option<Stand>, turn: Option<f64> }
    Box { direction: Option<Direction>, gap: Option<f64>, align: Option<Align>, justify: Option<Align>, #[serde(default)] wrap: bool, #[serde(default)] grow: bool, #[serde(default)] center: bool, width: Option<f64>, height: Option<f64>, left: Option<f64>, top: Option<f64>, rotate: Option<f64>, padding: Option<f64>, tone: Option<Tone>, round: Option<Round>, label: Option<String> }
    Text { text: String, size: Option<Size>, tone: Option<Tone>, #[serde(default)] live: bool }
    Button { label: String, #[serde(default)] primary: bool, #[serde(default)] disabled: bool, on_press: Call }
    Slider { label: String, min: f64, max: f64, step: f64, value: f64, text: Option<String>, on_change: Call }
}
macro_rules! words {
    ($($name:ident { $($word:ident),* })*) => { $(
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        enum $name { $($word),* }
    )* };
}
words! {
    Use { Lookup, Compare }
    Direction { Row, Column }
    Align { Start, Center, End, Between, Stretch }
    Tone { Plain, Tile, Muted, Action, Selected, Line }
    Round { Small, Control, Full }
    Size { Title, Body, Small }
    Stand { Up, Gone, Tried, Right }
}

fn is<T: DeserializeOwned>(value: &Value) -> Result<T, String> {
    T::deserialize(value).map_err(|e| e.to_string())
}

pub fn check(text: &str) -> Result<Turn, String> {
    let turn: Turn =
        serde_json::from_str(text).map_err(|e| format!("讲义画的内容格式不对：{e}"))?;
    let mut seen = Seen::default();
    for node in &turn.tree {
        seen.node(node, 0, None)?;
    }
    Ok(turn)
}

#[derive(Default)]
struct Seen {
    ids: HashSet<u32>,
    names: HashSet<String>,
    film: bool,
}
impl Seen {
    fn node(&mut self, node: &Node, depth: usize, home: Option<&str>) -> Result<(), String> {
        if depth > MAX_DEPTH || self.ids.len() >= MAX_NODES {
            return Err("讲义画的内容太多".into());
        }
        if !self.ids.insert(node.id) {
            return Err("讲义画的内容编号重复".into());
        }
        let p = &node.props;
        if self.film && matches!(node.kind.as_str(), "Film" | "Steps") {
            return Err("<Steps> 不能放在另一个步骤的 show 里".into());
        }
        let kind = node.kind.as_str();
        let holds = match kind {
            "Title" => is::<Title>(p).map(|_| false),
            "Heading" => is::<Heading>(p).map(|_| false),
            "Prose" => is::<Prose>(p).map(|_| false),
            "Show" => is::<Show>(p).map(|_| true),
            "Formula" => is::<Formula>(p).map(|_| false),
            "Pitfall" => is::<Pitfall>(p).map(|_| false),
            "Example" => is::<Example>(p).map(|_| false),
            "Notes" => is::<Notes>(p).map(|_| false),
            "Photo" => is::<Photo>(p).map(|_| false),
            "Board" => is::<Board>(p).map(|_| true),
            "Question" => is::<Question>(p).map(|_| true),
            "Choose" => is::<Choose>(p).and_then(|c| {
                if c.value < c.labels.len() {
                    Ok(false)
                } else {
                    Err("value 越界".into())
                }
            }),
            "Steps" => is::<Steps>(p).and_then(|s| {
                let fits = |all: &Option<Vec<Option<f64>>>| {
                    all.iter().all(|v| {
                        v.len() == s.texts.len()
                            && v.iter().flatten().all(|n| (0.0..=20.0).contains(n))
                    })
                };
                if s.now >= s.texts.len() {
                    Err("now 越界".into())
                } else if !fits(&s.times) || !fits(&s.waits) {
                    Err("秒数不对".into())
                } else {
                    Ok(false)
                }
            }),
            "Film" => is::<Film>(p).and_then(|f| {
                if f.beats.is_empty()
                    || f.beats
                        .iter()
                        .flat_map(|b| &b.frames)
                        .any(|&i| i >= f.frames.len())
                {
                    return Err("步骤和画面对不上".into());
                }
                // Each is a picture of its own, and the same thing has the same number in all.
                for frame in &f.frames {
                    let mut seen = Seen {
                        film: true,
                        ..Seen::default()
                    };
                    for node in frame {
                        seen.node(node, depth + 1, home)?;
                    }
                }
                Ok(true)
            }),
            "Code" => is::<Code>(p).map(|_| false),
            "Table" => is::<Table>(p).and_then(|t| {
                if t.rows.iter().all(|r| r.cells.len() == t.columns.len()) {
                    Ok(false)
                } else {
                    Err("每行的格数要和表头一样".into())
                }
            }),
            "Sequence" => is::<Sequence>(p).map(|_| false),
            "Blocks" => is::<Blocks>(p).and_then(|b| {
                let (rows, now) = (b.steps.unwrap_or_default(), b.now.unwrap_or(0));
                if (1..=12).contains(&b.slots)
                    && rows.iter().chain([&b.items]).all(|r| r.len() <= b.slots)
                    && (rows.is_empty() || now < rows.len())
                    && b.notes.is_none_or(|n| n.len() == rows.len())
                {
                    Ok(false)
                } else {
                    Err("格数和方块对不上".into())
                }
            }),
            "Diagram" => is::<Diagram>(p).map(|_| false),
            "Drawing" => is::<Drawing>(p).and_then(|d| {
                let plain = |s: &Shape| {
                    s.path
                        .bytes()
                        .all(|b| b"MLCZ -.".contains(&b) || b.is_ascii_digit())
                };
                if d.shapes.iter().all(plain) {
                    Ok(false)
                } else {
                    Err("路径不对".into())
                }
            }),
            "Chart" => is::<Chart>(p).and_then(|c| {
                let (rows, series) = (c.rows.len(), c.series.len());
                let fits = |plot: &Plot| {
                    plot.columns.len() == rows
                        && plot.dots.len() == series
                        && plot.dots.iter().all(|line| line.len() == rows)
                };
                if rows > 1
                    && (1..=4).contains(&series)
                    && c.rows.iter().all(|r| r.cells.len() == series + 1)
                    && [&c.wide, &c.narrow].into_iter().all(fits)
                {
                    Ok(false)
                } else {
                    Err("图和数对不上".into())
                }
            }),
            "Part" => is::<Part>(p).map(|_| true),
            "Box" => is::<Box>(p).map(|_| true),
            "Text" => is::<Text>(p).map(|_| false),
            "Button" => is::<Button>(p).map(|_| false),
            "Slider" => is::<Slider>(p).and_then(|s| {
                if s.min < s.max && s.step > 0.0 && (s.min..=s.max).contains(&s.value) {
                    Ok(false)
                } else {
                    Err("value 要在 min 和 max 之间，step 要大于 0".into())
                }
            }),
            _ => return Err(format!("讲义用了不认识的组件 {kind}")),
        }
        .map_err(|e| format!("<{kind}> 的属性不对：{e}"))?;
        if !holds && !node.children.is_empty() {
            return Err(format!("<{kind}> 里不能放东西"));
        }
        finite(p).map_err(|e| format!("<{kind}> 的属性不对：{e}"))?;
        if matches!(kind, "Board" | "Question") {
            if home.is_some() {
                return Err(format!("<{kind}> 不能放在另一块题板里"));
            }
            let name = p["name"].as_str().unwrap_or_default();
            if !self.names.insert(name.into()) {
                return Err(format!("名字 “{name}” 用了两次"));
            }
        }
        if home.is_none()
            && !matches!(
                kind,
                "Title"
                    | "Heading"
                    | "Prose"
                    | "Show"
                    | "Board"
                    | "Question"
                    | "Formula"
                    | "Pitfall"
                    | "Example"
                    | "Notes"
                    | "Photo"
                    // Content that only illustrates the text needs no board.
                    | "Code"
                    | "Table"
                    | "Sequence"
                    | "Blocks"
                    | "Diagram"
                    | "Drawing"
                    | "Chart"
            )
        {
            return Err(format!("<{kind}> 要放在 <Board> 或题目里"));
        }
        if home.is_some() && matches!(kind, "Pitfall" | "Example" | "Notes") {
            return Err(format!("<{kind}> 直接写在正文里，不能放进题板或题目"));
        }
        let home = if matches!(kind, "Board" | "Question") {
            Some(kind)
        } else {
            home
        };
        node.children
            .iter()
            .try_for_each(|c| self.node(c, depth + 1, home))
    }
}

// Numbers that would throw a layout off, and text nobody could read.
fn finite(value: &Value) -> Result<(), String> {
    match value {
        Value::Number(n) if n.as_f64().is_none_or(|n| n.abs() > 1e6) => Err("数字太大".into()),
        Value::String(s) if s.len() > 64 * 1024 => Err("文字太长".into()),
        Value::Array(a) => a.iter().try_for_each(finite),
        Value::Object(o) => o.values().try_for_each(finite),
        _ => Ok(()),
    }
}
