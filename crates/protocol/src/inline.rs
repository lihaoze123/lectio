//! No HTML, URL resolution, expression evaluation, or third-party renderer here.
//! Only the listed nodes can reach the reader's inline Markdown renderer.
use crate::display::{allowed, visible};
use markdown::{ParseOptions, mdast::Node, to_mdast};

// Entity decoding can introduce invisible characters or forbidden controls
// even when the source looks nonempty (e.g. &#8203;).
fn visible_plain(items: &[Node]) -> bool {
    items
        .iter()
        .all(|n| matches!(n, Node::Text(t) if allowed(&t.value, false)))
        && items
            .iter()
            .any(|n| matches!(n, Node::Text(t) if t.value.chars().any(visible)))
}

pub(super) fn markdown(
    source: &str,
    mut link: impl FnMut(&str) -> Result<(), String>,
) -> Result<(), String> {
    // Bound work and nesting before constructing the syntax tree. Alternative
    // formula delimiters would let a display engine reinterpret plain text.
    let markers = source.bytes().filter(u8::is_ascii_punctuation).count();
    if markers > 256 {
        return Err("单段 Markdown 标记过多，请拆分正文".into());
    }
    // A plain line with no ASCII punctuation cannot open any Markdown
    // construct. Keep this common path cheap for long Chinese books.
    if markers == 0 && !source.starts_with("    ") {
        return Ok(());
    }
    let mut options = ParseOptions::gfm();
    options.gfm_strikethrough_single_tilde = false;
    options.constructs.math_text = true;
    options.constructs.math_flow = true;
    let root = to_mdast(source, &options).map_err(|_| "无效 Markdown")?;
    let [Node::Paragraph(paragraph)] = root.children().map(Vec::as_slice).unwrap_or_default()
    else {
        return Err("正文块须为单个行内段落".into());
    };
    let mut content = false;
    for node in &paragraph.children {
        if !matches!(node, Node::InlineCode(_)) {
            let pos = node.position().ok_or("无法定位正文")?;
            let raw = &source[pos.start.offset..pos.end.offset];
            if raw.contains(r"\(") || raw.contains(r"\[") {
                return Err("行内公式只使用 $…$，请勿使用其他公式分隔符".into());
            }
        }
        match node {
            Node::Text(n) => {
                if !allowed(&n.value, false) {
                    return Err("正文解码后含控制符或换行".into());
                }
                content |= n.value.chars().any(visible);
            }
            Node::InlineCode(n) => {
                if !n.value.chars().any(visible) {
                    return Err("行内代码须有可见内容".into());
                }
                content = true;
            }
            Node::Strong(n) => {
                if !visible_plain(&n.children) {
                    return Err("加粗内容须为可见纯文本".into());
                }
                content = true;
            }
            Node::InlineMath(n) => {
                let pos = n.position.as_ref().ok_or("无法定位行内公式")?;
                let raw = &source[pos.start.offset..pos.end.offset];
                if !raw
                    .strip_prefix('$')
                    .and_then(|s| s.strip_suffix('$'))
                    .is_some_and(|s| s == n.value && s.trim() == s && !s.contains('$'))
                    || source[pos.end.offset..].starts_with(|c: char| c.is_ascii_digit())
                {
                    return Err("行内公式请写为 $x$，内侧不留空格，右侧数字前请留空格".into());
                }
                math(&n.value)?;
                content = true;
            }
            Node::Link(n) if n.title.is_none() => {
                if !visible_plain(&n.children) {
                    return Err("内链文字须为可见纯文本".into());
                }
                let target = n
                    .url
                    .strip_prefix('#')
                    .ok_or("正文只允许 # 开头的教材内链")?;
                let pos = n.position.as_ref().ok_or("无法定位内链")?;
                let raw = &source[pos.start.offset..pos.end.offset];
                if !raw.starts_with('[') || !raw.ends_with(&format!("]({})", n.url)) {
                    return Err("请使用 [文字](#目标) 形式的教材内链".into());
                }
                link(target)?;
                content = true;
            }
            _ => {
                return Err(
                    "只允许文字、加粗、行内代码、行内公式与教材内链，图片请用独立图片块".into(),
                );
            }
        }
    }
    if !content {
        return Err("正文解码后须有可见内容".into());
    }
    Ok(())
}

// Allowed TeX display commands, not a general TeX interpreter. No definitions,
// file access, links, environments, HTML, styling, arbitrary macros or expansion.
const COMMANDS: &str = "frac dfrac tfrac sqrt binom overline underline hat bar vec dot ddot tilde widehat \
    text mathrm mathbf mathit mathsf mathtt mathbb mathcal operatorname left right big Big \
    cdot cdots ldots dots vdots ddots times div pm mp ast circ bullet star oplus otimes \
    sum prod coprod int iint oint lim log ln lg exp gcd max min sup inf sin cos tan cot sec csc \
    alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi \
    varpi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega \
    in notin ni subset subseteq supset supseteq cup cap emptyset forall exists neg land lor wedge vee \
    le ge leq geq ne neq approx equiv sim simeq propto ll gg perp parallel mid vert lvert rvert Vert \
    lfloor rfloor lceil rceil langle rangle to mapsto gets rightarrow leftarrow leftrightarrow \
    Rightarrow Leftarrow Leftrightarrow implies iff infty partial nabla quad qquad space";

pub fn math(tex: &str) -> Result<(), String> {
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

#[test]
fn portable_formula_command_list_matches_loader() {
    let published = include_str!("../tests/fixtures/tex-commands.txt");
    assert!(
        COMMANDS
            .split_ascii_whitespace()
            .eq(published.split_ascii_whitespace())
    );
}
