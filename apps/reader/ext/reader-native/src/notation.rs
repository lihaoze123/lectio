//! Formulas for the reader. The layout is shared, see `crates/notation`. These
//! types only carry it over to JavaScript.
use lectio_notation::{self as notation, FontId, FontRef, Style, typeset};
use nsh_core::prelude::*;
use std::{collections::HashMap, sync::OnceLock};

/// An outline at the origin of a glyph or stretchable sign, in em.
#[derive(Debug, Clone, JsObject)]
pub struct MathShape {
    pub x: f64,
    pub y: f64,
    pub path: u32,
    pub scale: f64,
    pub stroke: bool,
}

/// An ink rule, including the line above a radical.
#[derive(Debug, Clone, JsObject)]
pub struct MathRule {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub thickness: f64,
}

/// A system-font glyph. Its y coordinate is the baseline.
#[derive(Debug, Clone, JsObject)]
pub struct MathLabel {
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub text: String,
}

/// A line may break before a whole term, never inside it.
#[derive(Debug, Clone, JsObject)]
pub struct MathTerm {
    pub width: f64,
    pub height: f64,
    pub depth: f64,
    pub shapes: Vec<MathShape>,
    pub rules: Vec<MathRule>,
    pub labels: Vec<MathLabel>,
}

/// Geometry is independent of theme, viewport and font scale. A repeated
/// character shares its outline within this expression.
#[derive(Debug, Clone, JsObject)]
pub struct MathPlan {
    pub paths: Vec<String>,
    pub terms: Vec<MathTerm>,
}

fn all<A: Into<B>, B>(from: Vec<A>) -> Vec<B> {
    from.into_iter().map(Into::into).collect()
}
impl From<notation::MathShape> for MathShape {
    fn from(it: notation::MathShape) -> Self {
        Self {
            x: it.x,
            y: it.y,
            path: it.path,
            scale: it.scale,
            stroke: it.stroke,
        }
    }
}
impl From<notation::MathRule> for MathRule {
    fn from(it: notation::MathRule) -> Self {
        Self {
            x: it.x,
            y: it.y,
            width: it.width,
            thickness: it.thickness,
        }
    }
}
impl From<notation::MathLabel> for MathLabel {
    fn from(it: notation::MathLabel) -> Self {
        Self {
            x: it.x,
            y: it.y,
            scale: it.scale,
            text: it.text,
        }
    }
}
impl From<notation::MathTerm> for MathTerm {
    fn from(it: notation::MathTerm) -> Self {
        Self {
            width: it.width,
            height: it.height,
            depth: it.depth,
            shapes: all(it.shapes),
            rules: all(it.rules),
            labels: all(it.labels),
        }
    }
}
impl From<notation::MathPlan> for MathPlan {
    fn from(it: notation::MathPlan) -> Self {
        Self {
            paths: it.paths,
            terms: all(it.terms),
        }
    }
}

/// Local typesetting of previously validated textbook expressions.
#[module]
pub struct Notation;

#[module]
impl Notation {
    /// Returns the complete formula in em, or null if it cannot be rendered.
    /// Optional advances are measured in em with the same face as the canvas.
    pub fn layout(
        tex: String,
        inline: bool,
        widths: Option<HashMap<String, f64>>,
    ) -> Option<MathPlan> {
        typeset(
            &tex,
            &Style {
                inline,
                breaks: "=+−×÷≈≤≥≠∝",
                widths: widths.as_ref(),
                faces: font,
            },
        )
        .map(Into::into)
    }
}

// The order is the NSH 0.11 embedded katex.pack.zst format. Unpack only
// compiled-in data, once. A book cannot supply a font or any path data.
fn font(id: FontId) -> Option<FontRef<'static>> {
    use FontId::*;
    const ORDER: [FontId; 19] = [
        AmsRegular,
        CaligraphicRegular,
        FrakturRegular,
        FrakturBold,
        MainBold,
        MainBoldItalic,
        MainItalic,
        MainRegular,
        MathBoldItalic,
        MathItalic,
        SansSerifBold,
        SansSerifItalic,
        SansSerifRegular,
        ScriptRegular,
        Size1Regular,
        Size2Regular,
        Size3Regular,
        Size4Regular,
        TypewriterRegular,
    ];
    static PACK: OnceLock<Option<Vec<u8>>> = OnceLock::new();
    let mut bytes = PACK
        .get_or_init(|| zstd::decode_all(nsh_base::MATH_FONTS).ok())
        .as_deref()?;
    for family in ORDER {
        let (len, rest) = bytes.split_first_chunk::<4>()?;
        let (face, tail) = rest.split_at_checked(u32::from_le_bytes(*len) as usize)?;
        if family == id {
            return FontRef::new(face).ok();
        }
        bytes = tail;
    }
    None
}
