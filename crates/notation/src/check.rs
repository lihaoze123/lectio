//! What an author may write in a formula.
use icu_properties::{
    CodePointMapData, CodePointSetData,
    props::{DefaultIgnorableCodePoint, GeneralCategory},
};

fn visible(c: char) -> bool {
    use GeneralCategory::*;
    if c.is_ascii() {
        return c.is_ascii_graphic();
    }
    !c.is_whitespace()
        && c != '\u{2800}' // BRAILLE PATTERN BLANK
        && !CodePointSetData::new::<DefaultIgnorableCodePoint>().contains(c)
        && !matches!(
            CodePointMapData::<GeneralCategory>::new().get(c),
            Format | NonspacingMark | EnclosingMark | SpacingMark
        )
}

// Allowed TeX display commands, not a general TeX interpreter. No definitions,
// file access, links, environments, HTML, styling, arbitrary macros or expansion.
pub(crate) const COMMANDS: &str = "frac dfrac tfrac sqrt binom overline underline hat bar vec dot ddot tilde widehat \
    text mathrm mathbf mathit mathsf mathtt mathbb mathcal operatorname left right big Big \
    cdot cdots ldots dots vdots ddots times div pm mp ast circ bullet star oplus otimes \
    sum prod coprod int iint oint lim log ln lg exp gcd max min sup inf sin cos tan cot sec csc \
    alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi \
    varpi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega \
    in notin ni subset subseteq supset supseteq cup cap emptyset forall exists neg land lor wedge vee \
    le ge leq geq ne neq approx equiv sim simeq propto ll gg perp parallel mid vert lvert rvert Vert \
    lfloor rfloor lceil rceil langle rangle to mapsto gets rightarrow leftarrow leftrightarrow \
    Rightarrow Leftarrow Leftrightarrow implies iff infty partial nabla quad qquad space";

/// Whether a formula of an author may be set, or why not.
pub fn check(tex: &str) -> Result<(), String> {
    if tex.trim().is_empty() || tex.chars().count() > 512 || tex.contains("^^") {
        return Err("公式须为 1 至 512 字，不支持 ^^ 转义".into());
    }
    let mut tokens = tex.chars().peekable();
    let mut depth = 0usize;
    let mut commands = 0usize;
    let mut content = false;
    while let Some(c) = tokens.next() {
        match c {
            '{' => {
                depth += 1;
                if depth > 12 {
                    return Err("公式花括号嵌套超过 12 层".into());
                }
            }
            '}' => depth = depth.checked_sub(1).ok_or("公式花括号不配对")?,
            '\\' => {
                commands += 1;
                if commands > 32 {
                    return Err("公式命令超过 32 个，请拆分".into());
                }
                let mut command = String::new();
                while let Some(c) = tokens.next_if(char::is_ascii_alphabetic) {
                    command.push(c);
                }
                if command.is_empty() {
                    match tokens.next() {
                        Some(c) if r"|{}%_#&".contains(c) => content = true,
                        Some(c) if r" ,;:!".contains(c) => {}
                        _ => return Err("公式包含不支持的转义".into()),
                    }
                } else if !COMMANDS.split_ascii_whitespace().any(|s| s == command) {
                    return Err(format!("公式不支持命令 \\{command}"));
                } else if !matches!(
                    command.as_str(),
                    "quad"
                        | "qquad"
                        | "space"
                        | "text"
                        | "mathrm"
                        | "mathbf"
                        | "mathit"
                        | "mathsf"
                        | "mathtt"
                        | "mathbb"
                        | "mathcal"
                        | "operatorname"
                        | "left"
                        | "right"
                        | "big"
                        | "Big"
                ) {
                    content = true;
                }
            }
            '$' | '%' | '#' | '&' => return Err("公式含未转义的特殊符号".into()),
            '^' | '_' => {}
            _ => content |= visible(c),
        }
    }
    if depth != 0 {
        return Err("公式花括号不配对".into());
    }
    if !content {
        return Err("公式须有可见内容".into());
    }
    Ok(())
}
