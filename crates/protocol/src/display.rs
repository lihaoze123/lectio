//! Check content without modifying the original text. Joiners, selectors and
//! combining marks remain useful in words. They cannot stand in for a label.
use icu_normalizer::ComposingNormalizer;
use icu_properties::{
    CodePointMapData, CodePointSetData,
    props::{DefaultIgnorableCodePoint, GeneralCategory},
};

pub(super) fn ignorable(c: char) -> bool {
    CodePointSetData::new::<DefaultIgnorableCodePoint>().contains(c)
        || CodePointMapData::<GeneralCategory>::new().get(c) == GeneralCategory::Format
}

pub(super) fn visible(c: char) -> bool {
    if c.is_ascii() {
        return c.is_ascii_graphic();
    }
    !c.is_whitespace()
        && c != '\u{2800}' // BRAILLE PATTERN BLANK
        && !ignorable(c)
        && !matches!(
            CodePointMapData::<GeneralCategory>::new().get(c),
            GeneralCategory::NonspacingMark | GeneralCategory::EnclosingMark | GeneralCategory::SpacingMark
        )
}

pub(super) fn allowed(s: &str, code: bool) -> bool {
    !s.chars().any(|c| {
        (c.is_control() && !(code && matches!(c, '\n' | '\t')))
            || (!code && matches!(c, '\u{2028}' | '\u{2029}'))
            || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}')
    })
}

/// Version labels are also used as identity keys in the local library.
pub(super) fn edition(s: &str) -> bool {
    s.trim() == s && !s.chars().any(|c| ignorable(c) || c == '\u{2800}')
}

pub(super) fn valid_text(s: &str, max: usize, code: bool) -> bool {
    s.chars().count() <= max && s.chars().any(visible) && allowed(s, code)
}

/// Only for comparing answer choices, never for storing text or comparing IDs.
/// Normalize *after* removing format characters so e.g. a joiner cannot prevent
/// an accent from composing with its base.
pub(super) fn option_key(s: &str) -> String {
    let label: String = s
        .chars()
        .filter(|&c| !ignorable(c))
        .map(|c| {
            if c.is_whitespace() || c == '\u{2800}' {
                ' '
            } else {
                c
            }
        })
        .collect();
    ComposingNormalizer::new_nfc()
        .normalize(label.trim())
        .into_owned()
}
