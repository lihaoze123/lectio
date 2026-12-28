//! Sets a TeX formula as outlines, rules and labels, in em. Whoever draws it needs
//! no TeX. RaTeX has the outlines of KaTeX's fonts and positions the glyphs they
//! lack, including inside fractions, accents and scripts. These stay labels, to be
//! painted with the reading font.
use icu_properties::{
    CodePointMapData, CodePointSetData,
    props::{DefaultIgnorableCodePoint, GeneralCategory, GeneralCategoryGroup},
};
pub use ratex_font::FontId;
use ratex_layout::{
    FallbackGlyphMetrics, LayoutBox, LayoutOptions, hbox::make_hbox, layout_box::BoxContent,
    layout_with_fallback_metrics, to_display_list, validate_layout,
};
use ratex_types::{DisplayItem, MathStyle, PathCommand};
use serde::{Deserialize, Serialize};
pub use skrifa::FontRef;
use skrifa::{
    MetadataProvider,
    instance::{LocationRef, Size},
    outline::{DrawSettings, OutlinePen, pen::SvgPen},
    raw::TableProvider,
};
use std::collections::{HashMap, HashSet};

/// An outline at the origin of a glyph or stretchable sign, in em.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MathShape {
    pub x: f64,
    pub y: f64,
    pub path: u32,
    pub scale: f64,
    pub stroke: bool,
}

/// An ink rule, including the line above a radical.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MathRule {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub thickness: f64,
}

/// A system-font glyph. Its y coordinate is the baseline.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MathLabel {
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub text: String,
}

/// A line may break before a whole term, never inside it.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MathTerm {
    pub width: f64,
    pub height: f64,
    pub depth: f64,
    /// The sign it begins with, when that is what it was broken off at.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sign: Option<char>,
    pub shapes: Vec<MathShape>,
    pub rules: Vec<MathRule>,
    pub labels: Vec<MathLabel>,
}

/// Geometry is independent of theme, viewport and font scale. A repeated
/// character shares its outline within this expression.
#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MathPlan {
    pub paths: Vec<String>,
    pub terms: Vec<MathTerm>,
}

// Keep the resource checks at the boundary even for direct native calls.
// Count a literal text group as one atom, as the reading-order parser does.
fn bounded(tex: &str, literals: &mut HashSet<char>) -> bool {
    if tex.len() > 4 * 512
        || tex.encode_utf16().count() > 512
        || lectio_protocol::validate_math(tex).is_err()
        || tex.chars().any(|ch| {
            ch.is_control()
                || matches!(ch, '\u{2028}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}')
        })
    {
        return false;
    }
    let mut input = tex.chars().peekable();
    let mut nesting = Vec::new();
    let mut atoms = 0usize;
    while let Some(c) = input.next() {
        match c {
            '{' | '(' | '[' => {
                nesting.push((c, false));
                while input.next_if(|c| c.is_whitespace()).is_some() {}
                if nesting.len() > 6 || matches!(input.peek(), Some('}' | ']' | ')')) {
                    return false;
                }
            }
            '}' | ')' | ']' => {
                let Some((open, comma)) = nesting.pop() else {
                    return false;
                };
                if !matches!((open, c), ('{', '}') | ('(', ')') | ('[', ']'))
                    && !(comma && matches!(open, '(' | '[') && matches!(c, ')' | ']'))
                {
                    return false;
                }
            }
            ',' => {
                atoms += 1;
                if let Some((_, comma)) = nesting.last_mut() {
                    *comma = true;
                }
            }
            '\\' => {
                atoms += 1;
                let mut cmd = String::new();
                while let Some(letter) = input.next_if(char::is_ascii_alphabetic) {
                    cmd.push(letter);
                }
                if cmd.is_empty() {
                    input.next();
                } else if matches!(cmd.as_str(), "frac" | "dfrac" | "tfrac" | "binom") {
                    while input.next_if(|c| c.is_whitespace()).is_some() {}
                    if input.peek() != Some(&'{') {
                        return false;
                    }
                } else if cmd == "text" {
                    while input.next_if(|c| c.is_whitespace()).is_some() {}
                    if input.next() != Some('{') {
                        return false;
                    }
                    let mut visible = false;
                    while let Some(ch) = input.next() {
                        match ch {
                            '}' => break,
                            '\\' => match input.next() {
                                Some('%' | '_' | '#' | '&' | '{' | '}') => visible = true,
                                Some(' ') => {}
                                _ => return false,
                            },
                            '{' | '_' | '^' => return false,
                            _ => {
                                visible |= !ch.is_whitespace();
                                if !ch.is_ascii() {
                                    literals.insert(ch);
                                }
                            }
                        }
                    }
                    if !visible {
                        return false;
                    }
                }
            }
            '^' | '_' => {
                while input.next_if(|c| c.is_whitespace()).is_some() {}
                if matches!(input.peek(), Some('(' | '[')) {
                    return false;
                }
            }
            _ => atoms += usize::from(!c.is_whitespace()),
        }
    }
    atoms <= 256 && nesting.is_empty()
}

// Some TeX scopes need no braces (for instance nested \left| or
// \hat). Check them in the parsed tree before recursive layout.
fn within_depth(node: &ratex_parser::ParseNode, depth: usize) -> bool {
    use ratex_parser::ParseNode::*;
    if depth > 6 {
        return false;
    }
    let child = |n| within_depth(n, depth + 1);
    match node {
        OrdGroup { body, .. } => body.iter().all(|n| within_depth(n, depth)),
        LeftRight { body, .. } | OperatorName { body, .. } => {
            !body.is_empty() && body.iter().all(child)
        }
        SupSub { base, sub, sup, .. } => {
            base.as_deref().is_some_and(|n| within_depth(n, depth))
                && sub.as_deref().is_none_or(child)
                && sup.as_deref().is_none_or(child)
        }
        GenFrac { numer, denom, .. } => child(numer) && child(denom),
        Sqrt { body, index, .. } => child(body) && index.as_deref().is_none_or(child),
        Accent { base, .. } => child(base),
        Font { body, .. } | Overline { body, .. } | Underline { body, .. } => child(body),
        _ => true,
    }
}

// RaTeX identifies wide CJK fallbacks itself. Narrow glyphs such as μ, ³
// and ℃ can still be tagged Main-Regular despite having no KaTeX outline.
// Only consider printable characters from validated literal text. Never
// synthesize a replacement for a missing mathematical outline or a command.
fn printable(ch: char) -> bool {
    let category = CodePointMapData::<GeneralCategory>::new().get(ch);
    !GeneralCategoryGroup::Other.contains(category)
        && !GeneralCategoryGroup::Mark.contains(category)
        && !CodePointSetData::new::<DefaultIgnorableCodePoint>().contains(ch)
        && !matches!(ch, '\u{2800}' | '\u{fffd}')
}

/// Reads a KaTeX font that is part of the program, never one a book brings along.
pub type Faces = fn(FontId) -> Option<FontRef<'static>>;

/// How to set a formula.
pub struct Style<'a> {
    pub inline: bool,
    /// The signs a line may break before.
    pub breaks: &'a str,
    /// Advances of labels in em, measured with the face that will paint them.
    pub widths: Option<&'a HashMap<String, f64>>,
    pub faces: Faces,
}

/// Returns the complete formula, or none if any of it cannot be drawn.
pub fn typeset(tex: &str, how: &Style) -> Option<MathPlan> {
    let mut literals = HashSet::new();
    if !bounded(tex, &mut literals) {
        return None;
    }
    let ast = ratex_parser::parse(tex).ok()?;
    if !ast.iter().all(|node| within_depth(node, 0)) {
        return None;
    }
    let options = LayoutOptions {
        style: if how.inline {
            MathStyle::Text
        } else {
            MathStyle::Display
        },
        ..Default::default()
    };
    // Reserve each fallback advance before layout, not just when painting.
    // Include descent above fraction rules and when aligning nested scripts.
    let metrics = tex
        .chars()
        .filter(|ch| !ch.is_ascii())
        .map(|ch| {
            let width = how
                .widths
                .and_then(|map| map.get(&ch.to_string()).copied())
                .filter(|width| (0.05..=2.0).contains(width))
                .unwrap_or(1.0);
            (
                ch,
                FallbackGlyphMetrics {
                    width,
                    height: 0.88,
                    depth: if ch.is_lowercase() { 0.2 } else { 0.12 },
                },
            )
        })
        .collect::<HashMap<_, _>>();
    let root = layout_with_fallback_metrics(&ast, &options, metrics.into());
    validate_layout(&root).ok()?;
    let BoxContent::HBox(children) = root.content else {
        return None;
    };
    let mut plan = MathPlan::default();
    let mut outlines = HashMap::new();
    let mut term = vec![];
    let mut depth = 0usize;
    let mut in_bars = false;
    let mut sign = None;
    for child in children {
        if let BoxContent::Glyph { char_code, .. } = child.content {
            let ch = char::from_u32(char_code)?;
            match ch {
                '(' | '[' | '{' | '⟨' | '⌊' | '⌈' => depth += 1,
                ')' | ']' | '}' | '⟩' | '⌋' | '⌉' => depth = depth.saturating_sub(1),
                '|' | '∣' | '‖' | '∥' if depth == 0 => in_bars = !in_bars,
                _ if how.breaks.contains(ch)
                    && depth == 0
                    && !in_bars
                    && term.len() > 1
                    && matches!(
                        term.last(),
                        Some(LayoutBox {
                            content: BoxContent::Kern,
                            ..
                        })
                    ) =>
                {
                    plan.push_term(
                        sign,
                        std::mem::take(&mut term),
                        &mut outlines,
                        &literals,
                        how.faces,
                    )?;
                    sign = Some(ch);
                }
                _ => {}
            }
        }
        term.push(child);
    }
    plan.push_term(sign, term, &mut outlines, &literals, how.faces)?;
    Some(plan)
}

type Outlines = HashMap<(FontId, u32), (u32, f64)>;
impl MathPlan {
    fn add_path(&mut self, pen: SvgPen) -> Option<u32> {
        if pen.is_empty() {
            return None;
        }
        let index = self.paths.len() as u32;
        self.paths.push(pen.into());
        Some(index)
    }
    fn push_term(
        &mut self,
        sign: Option<char>,
        children: Vec<LayoutBox>,
        outlines: &mut Outlines,
        literals: &HashSet<char>,
        faces: Faces,
    ) -> Option<()> {
        let list = to_display_list(&make_hbox(children));
        if !(0.0..=1024.).contains(&list.width)
            || !(0.0..=128.).contains(&list.total_height())
            || list.items.is_empty()
            || list.items.len() > 1024
        {
            return None;
        }
        let mut term = MathTerm {
            width: list.width,
            height: list.height,
            depth: list.depth,
            sign,
            shapes: vec![],
            labels: vec![],
            rules: vec![],
        };
        for item in list.items {
            match item {
                DisplayItem::GlyphPath {
                    x,
                    y,
                    scale,
                    font: family,
                    char_code,
                    ..
                } => {
                    let id = FontId::parse(&family)?;
                    let ch = ratex_font::katex_ttf_glyph_char(id, char_code);
                    if ch.is_whitespace() {
                        continue;
                    }
                    if matches!(id, FontId::CjkRegular | FontId::CjkFallback)
                        || (literals.contains(&ch)
                            && ratex_font::get_char_metrics(id, char_code).is_none()
                            && printable(ch))
                    {
                        term.labels.push(MathLabel {
                            x,
                            y,
                            scale,
                            text: ch.to_string(),
                        });
                        continue;
                    }
                    let (path, units) = match outlines.get(&(id, char_code)) {
                        Some(&pair) => pair,
                        None => {
                            let face = faces(id)?;
                            let glyph = face.charmap().map(ch)?;
                            let units = f64::from(face.head().ok()?.units_per_em());
                            let mut pen = SvgPen::new();
                            let settings =
                                DrawSettings::unhinted(Size::unscaled(), LocationRef::default());
                            face.outline_glyphs()
                                .get(glyph)?
                                .draw(settings, &mut pen)
                                .ok()?;
                            let pair = (self.add_path(pen)?, units);
                            outlines.insert((id, char_code), pair);
                            pair
                        }
                    };
                    // Negative scale denotes a path in font units, positive y up.
                    term.shapes.push(MathShape {
                        x,
                        y,
                        scale: -scale / units,
                        path,
                        stroke: false,
                    });
                }
                DisplayItem::Line {
                    x,
                    y,
                    width,
                    thickness,
                    dashed: false,
                    ..
                } => term.rules.push(MathRule {
                    x,
                    y,
                    width,
                    thickness,
                }),
                DisplayItem::Path {
                    x,
                    y,
                    commands,
                    fill,
                    ..
                } => {
                    let mut pen = SvgPen::with_precision(5);
                    for command in commands {
                        match command {
                            PathCommand::MoveTo { x, y } => pen.move_to(x as f32, y as f32),
                            PathCommand::LineTo { x, y } => pen.line_to(x as f32, y as f32),
                            PathCommand::QuadTo { x1, y1, x, y } => {
                                pen.quad_to(x1 as f32, y1 as f32, x as f32, y as f32)
                            }
                            PathCommand::CubicTo {
                                x1,
                                y1,
                                x2,
                                y2,
                                x,
                                y,
                            } => pen.curve_to(
                                x1 as f32, y1 as f32, x2 as f32, y2 as f32, x as f32, y as f32,
                            ),
                            PathCommand::Close => pen.close(),
                        }
                    }
                    term.shapes.push(MathShape {
                        x,
                        y,
                        scale: 1.,
                        path: self.add_path(pen)?,
                        stroke: !fill,
                    });
                }
                _ => return None,
            }
        }
        self.terms.push(term);
        Some(())
    }
}

/// KaTeX's fonts, built in.
#[cfg(feature = "fonts")]
pub fn faces(id: FontId) -> Option<FontRef<'static>> {
    let name = format!("KaTeX_{}.ttf", id.as_str());
    match ratex_katex_fonts::ttf_bytes(&name)? {
        std::borrow::Cow::Borrowed(bytes) => FontRef::new(bytes).ok(),
        std::borrow::Cow::Owned(_) => None,
    }
}

#[cfg(all(test, feature = "fonts"))]
mod tests {
    use super::*;
    fn typeset(tex: &str, inline: bool) -> Option<MathPlan> {
        measured(tex, inline, None)
    }
    fn measured(
        tex: &str,
        inline: bool,
        widths: Option<&HashMap<String, f64>>,
    ) -> Option<MathPlan> {
        super::typeset(
            tex,
            &Style {
                inline,
                breaks: "=+−×÷≈≤≥≠∝",
                widths,
                faces: super::faces,
            },
        )
    }
    #[test]
    fn safe_limits_are_checked_before_layout() {
        for expr in [
            "\\input{a}",
            "\\href{a}{b}",
            "\\text{甲",
            "甲^^5c",
            "甲\u{0000}乙",
            "甲\u{202e}乙",
            "甲\u{2066}乙",
            "甲\u{2028}乙",
            "_i",
            &format!("{}甲{}", r"\left|".repeat(7), r"\right|".repeat(7)),
            &format!("{}甲", r"\hat".repeat(7)),
            &format!("{}甲{}", "\\sqrt{".repeat(7), "}".repeat(7)),
            r"甲\frac{1}{}",
            r"甲\frac12",
            r"甲^(i+1)",
            r"甲\sqrt[]{2}",
            r"甲\left(1\right]",
            r"甲\text{\alpha}",
            &"x".repeat(257),
            &"\\pi".repeat(33),
            &format!("\\text{{{}}}", "甲".repeat(512)),
        ] {
            assert!(typeset(expr, false).is_none(), "{expr}");
        }
    }
    #[test]
    fn exact_limits_allow_complete_expressions() {
        for expr in [
            &format!("{}甲{}", r"\left|".repeat(6), r"\right|".repeat(6)),
            &format!("{}甲{}", r"\sqrt{".repeat(6), "}".repeat(6)),
            &"x".repeat(256),
            &"\\pi".repeat(32),
            &format!("\\text{{{}}}", "甲".repeat(505)),
        ] {
            assert!(typeset(expr, false).is_some(), "{expr}");
        }
    }

    #[test]
    fn literal_units_keep_their_own_advance_and_drawing_order() {
        let widths = HashMap::from([("μ".to_owned(), 0.6), ("²".to_owned(), 0.4)]);
        for inline in [true, false] {
            let plan = measured(r"\text{μm²、℃}", inline, Some(&widths)).unwrap();
            let term = &plan.terms[0];
            assert_eq!(
                term.labels
                    .iter()
                    .map(|g| g.text.as_str())
                    .collect::<String>(),
                "μ²、℃"
            );
            let [mu, square, comma, celsius] = &term.labels[..] else {
                panic!("missing labels")
            };
            let [metre] = &term.shapes[..] else {
                panic!("missing metre")
            };
            assert!((metre.x - mu.x - 0.6).abs() < 1e-6);
            assert!(metre.x < square.x);
            assert!((comma.x - square.x - 0.4).abs() < 1e-6);
            assert!(comma.x < celsius.x && celsius.x < term.width);
            assert!(term.labels.iter().all(|g| g.y == metre.y));
        }
    }

    #[test]
    fn scientific_units_stay_inside_fractions_and_scripts() {
        let tex = r"x_{\text{μm}}^{\text{℃}}=\frac{3\,\text{µm}}{5\,\text{m³}}";
        for inline in [true, false] {
            let plan = typeset(tex, inline).unwrap();
            let [variable, fraction] = &plan.terms[..] else {
                panic!("lost term")
            };
            let [upper, lower] = &variable.labels[..] else {
                panic!("lost script")
            };
            assert_eq!((&*upper.text, &*lower.text), ("℃", "μ"));
            assert!(upper.y < variable.shapes[0].y && variable.shapes[0].y < lower.y);
            assert!(upper.scale < 1.0 && lower.scale < 1.0);
            let [top, bottom] = &fraction.labels[..] else {
                panic!("lost unit")
            };
            assert_eq!((&*top.text, &*bottom.text), ("µ", "³"));
            let [bar] = &fraction.rules[..] else {
                panic!("lost fraction rule")
            };
            assert!(top.y < bar.y && bottom.y > bar.y);
            assert!(top.x >= bar.x && bottom.x < bar.x + bar.width);
            assert_eq!(top.scale < 1.0, inline);
            assert_eq!(top.scale, bottom.scale);
        }
    }

    #[test]
    fn text_fallback_cannot_supply_commands_invisible_ink_or_external_geometry() {
        for tex in [
            r"\text{μ\alpha}",
            r"\text{℃\input{x}}",
            "\\text{m³\u{202e}}",
            "\\text{m³\u{200b}}",
            "\\text{m³\u{e501}}",
            "\\text{m³\u{0378}}",
            r"\text{μm}\unknown",
            r"\text{m^3}",
        ] {
            assert!(typeset(tex, false).is_none(), "{tex}");
        }
        let source = r"\text{μ}";
        for width in [0., -1., f64::NAN, f64::INFINITY, 1e99] {
            let widths = HashMap::from([("μ".to_owned(), width)]);
            let plan = measured(source, false, Some(&widths)).unwrap();
            assert_eq!(plan.terms[0].width, 1.);
        }
    }

    #[test]
    fn label_escapes_and_atomic_absolute_values() {
        for inline in [true, false] {
            let plan = typeset(r"\text{比例 50\%}=\lvert a+b+c+d \rvert", inline).unwrap();
            assert_eq!(plan.terms.len(), 2);
            assert_eq!(plan.terms[0].labels.len(), 2);
            assert!(!plan.terms[0].shapes.is_empty());
        }
    }

    #[test]
    fn both_modes_keep_labels_at_their_own_baselines() {
        for inline in [true, false] {
            let plan = typeset(r"\text{速度}=\frac{\text{千米}}{\text{小时}}", inline).unwrap();
            assert_eq!(plan.terms.len(), 2);
            let ratio = &plan.terms[1];
            assert_eq!(
                ratio
                    .labels
                    .iter()
                    .map(|g| g.text.as_str())
                    .collect::<String>(),
                "千米小时"
            );
            assert_eq!(ratio.rules.len(), 1);
            assert!(ratio.labels[0].y < ratio.rules[0].y && ratio.labels[2].y > ratio.rules[0].y);
            assert!(!plan.paths.is_empty());
        }
    }

    #[test]
    fn all_four_accents_survive_a_long_root() {
        let marked =
            r"\text{观测}=\sqrt{(x_1-\bar{x})^2+(x_2-\bar{x})^2+(x_3-\bar{x})^2+(x_4-\bar{x})^2}";
        for inline in [false, true] {
            let plan = typeset(marked, inline).unwrap();
            let plain = typeset(&marked.replace(r"\bar{x}", "x"), inline).unwrap();
            assert_eq!(plan.terms.len(), 2);
            let root = &plan.terms[1];
            let other = &plain.terms[1];
            assert_eq!(
                root.shapes.len() + root.rules.len(),
                other.shapes.len() + other.rules.len() + 4
            );
            assert!(root.labels.is_empty());
        }
    }

    #[test]
    fn protocol_commands_work_with_labels_in_both_styles() {
        let mut missing = Vec::new();
        for cmd in
            include_str!("../../protocol/tests/fixtures/tex-commands.txt").split_ascii_whitespace()
        {
            let body = match cmd {
                "text" | "mathrm" | "mathbf" | "mathit" | "mathsf" | "mathtt" | "mathbb"
                | "mathcal" | "operatorname" | "overline" | "underline" | "hat" | "bar" | "vec"
                | "dot" | "ddot" | "tilde" | "widehat" | "sqrt" => "{x}",
                "frac" | "dfrac" | "tfrac" | "binom" => "{1}{x}",
                "left" => "(x\\right)",
                "right" => continue,
                "big" | "Big" => "(x)",
                _ => " x",
            };
            let tex = format!("\\text{{测试}}=A\\{cmd}{body}");
            if typeset(&tex, true).is_none() || typeset(&tex, false).is_none() {
                missing.push(cmd);
            }
        }
        assert!(missing.is_empty(), "{missing:?}");
    }
}
