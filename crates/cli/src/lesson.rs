//! Parse the author's limited Markdown/MDX dialect. No HTML generation or script engine.
use crate::diagnostic::{Location, Result, Sources};
use markdown::{
    MdxExpressionKind, MdxSignal, ParseOptions,
    mdast::{AttributeContent, AttributeValue, MdxJsxFlowElement, Node},
    message::Place,
    to_mdast,
};
use serde_json::{Value, json};
use std::{
    cell::Cell,
    collections::{HashMap, HashSet},
    path::Path,
};

const PRIVATE_NOTES: &str = "讲义不支持 HTML 或 MDX 注释。私有备课说明请放在 sources/，不会打包。";

pub fn compile(
    file: &Path,
    source: &str,
    key: &str,
    spec: &Value,
    citations: &HashSet<&str>,
    map: &mut Sources,
) -> Result<Value> {
    for field in spec.as_object().unwrap().keys() {
        if !matches!(field.as_str(), "id" | "title" | "format" | "teaches") {
            return Err(map.issue(
                &format!("{key}.{field}"),
                "UNKNOWN_FIELD",
                format!("未知讲义字段 {field}，可用 id、title、teaches、format"),
            ));
        }
    }
    let teaches = spec["teaches"].as_object().ok_or_else(|| {
        map.issue(
            &format!("{key}.teaches"),
            "TEACHING",
            "teaches 需要按段落锚点列出本段讲解的概念，纯回顾讲义可填空对象",
        )
    })?;
    bound_markup(file, source)?;
    let is_mdx = spec["format"] != "md";
    let mut options = ParseOptions::mdx();
    // Keep block markers visible to the parser even when pasted immediately
    // after prose. Folding them into one paragraph loses teaching structure.
    options.constructs.block_quote = true;
    options.constructs.list_item = true;
    options.constructs.math_flow = true;
    options.constructs.math_text = true;
    options.constructs.gfm_table = true;
    options.mdx_esm_parse = Some(Box::new(|_| MdxSignal::Ok));
    // markdown-rs asks about each candidate '}'. Bound the cumulative
    // prefix scans even on malformed inputs spanning many blank lines.
    let scanned = Cell::new(0usize);
    options.mdx_expression_parse = Some(Box::new(move |value, kind| {
        scanned.set(scanned.get() + value.len());
        if scanned.get() > 32 * 1024 * 1024 {
            return MdxSignal::Error(
                "属性过于复杂，请拆分讲义".into(),
                0,
                Box::new("lectio".into()),
                Box::new("json".into()),
            );
        }
        expression_end(value, kind)
    }));
    let positions = Positions::new(file, source);
    let location = |point: &markdown::unist::Point| positions.at(point.offset);
    let tree = to_mdast(source, &options).map_err(|e| {
        let at = match e.place.as_deref() {
            Some(Place::Point(p)) => location(p),
            Some(Place::Position(p)) => location(&p.start),
            None => Location::start(file),
        };
        if e.reason.contains("to create a comment in MDX") {
            return at.error("SYNTAX", PRIVATE_NOTES);
        }
        at.error(
            "SYNTAX",
            format!("请检查 MDX 标签、引号和括号的配对。{}", e.reason),
        )
    })?;
    let mut headline = None;
    let mut anchors = HashSet::new();
    let mut sections = Vec::new();
    let mut section_path = String::new();
    let mut links = Vec::new();
    for node in tree.children().unwrap() {
        let pos = node.position().unwrap();
        let at = location(&pos.start);
        if let Node::Heading(h) = node {
            let [Node::Text(title)] = h.children.as_slice() else {
                return Err(at.error("HEADING", "标题只接受纯文本"));
            };
            let title_at = title.position.as_ref().map(|p| location(&p.start));
            let title = title.value.trim();
            if headline.is_none() && h.depth == 1 && !title.is_empty() {
                headline = Some(title);
                map.set(format!("{key}.headline"), at);
                continue;
            }
            let invalid = || {
                at.error("HEADING","先写一个 # 主标题，再用 ## anchor 小标题 标记各段。锚点须以小写字母开头，且同一讲义内不可重复")
            };
            let Some((anchor, label)) = title.split_once(char::is_whitespace) else {
                return Err(invalid());
            };
            if headline.is_none()
                || h.depth != 2
                || !anchors.insert(anchor)
                || label.trim().is_empty()
            {
                return Err(invalid());
            }
            section_path = format!("{key}.sections[{}]", sections.len());
            map.set(
                format!("{section_path}.anchor"),
                title_at.unwrap_or_else(|| at.clone()),
            );
            map.set(&section_path, at);
            let taught = teaches.get(anchor).cloned().unwrap_or(json!([]));
            let original = format!("{key}.teaches.{anchor}");
            map.set(format!("{section_path}.teaches"), map.location(&original));
            if let Some(ids) = taught.as_array() {
                for i in 0..ids.len() {
                    map.set(
                        format!("{section_path}.teaches[{i}]"),
                        map.location(&format!("{original}[{i}]")),
                    );
                }
            } else {
                return Err(map.issue(&original, "TEACHING", "请用数组列出本段讲解的概念 ID"));
            }
            sections.push(json!({"anchor":anchor,"title":label.trim(),"teaches":taught,"references":[],"blocks":[]}));
            continue;
        }
        if matches!(node, Node::MdxjsEsm(_) | Node::MdxFlowExpression(_)) {
            if matches!(node, Node::MdxFlowExpression(e) if e.value.trim_start().starts_with("/*"))
            {
                return Err(at.error("DYNAMIC_VALUE", PRIVATE_NOTES));
            }
            return Err(at.error(
                "DYNAMIC_VALUE",
                "讲义禁用 import、export 和脚本表达式。代码示例请放进代码块",
            ));
        }
        let section = sections
            .last_mut()
            .ok_or_else(|| at.error("HEADING", "正文前请写 # 主标题 和 ## anchor 小标题"))?;
        let block_path = format!(
            "{section_path}.blocks[{}]",
            section["blocks"].as_array().unwrap().len()
        );
        map.set(&block_path, at.clone());
        let block = match node {
            Node::List(_) | Node::Blockquote(_) => {
                return Err(at.error(
                    "BLOCK",
                    "列表和引用尚不支持。请分为独立段落，或以围栏代码块保留原格式。",
                ));
            }
            Node::Table(_) => {
                return Err(at.error(
                    "TABLE",
                    "暂不支持 Markdown 表格。请改写成普通段落，或放进围栏代码块保留排版。",
                ));
            }
            Node::Paragraph(p) => {
                let raw = &source[pos.start.offset..pos.end.offset];
                // With whitespace after '=', markdown-rs may return a whole
                // failed JSX tag as prose. Never edit the input to repair it.
                if raw.starts_with('<')
                    && raw.ends_with("/>")
                    && matches!(p.children.first(), Some(Node::Text(_)))
                    && let Some((i, _)) = raw
                        .match_indices('=')
                        .find(|(i, _)| raw[i + 1..].starts_with(char::is_whitespace))
                {
                    return Err(positions.at(pos.start.offset + i).error(
                        "SYNTAX",
                        "属性值请紧接等号，例如 record={true} 或 question=\"first-out\"",
                    ));
                }
                for child in &p.children {
                    let start = &child.position().unwrap().start;
                    let here = location(start);
                    match child {
                        Node::Text(_) if is_mdx => {
                            // The MDX parser can yield an indented module declaration
                            // as text. Check original lines without matching quoted code.
                            let span = child.position().unwrap();
                            let mut offset=span.start.offset;
                            for line in source[offset..span.end.offset].split_inclusive('\n') {
                                let value=line.trim_start();
                                let at=offset + line.len() - value.len();
                                if source[..at].rsplit('\n').next().unwrap_or_default().trim().is_empty()
                                    && ["import","export"].iter().any(|word|value.strip_prefix(word).is_some_and(|v|v.starts_with(char::is_whitespace)||v.starts_with(['{','*','"', '\'']))) {
                                    return Err(positions.at(at).error("DYNAMIC_VALUE","讲义禁用 import 和 export 声明。代码示例请放进代码块"));
                                }
                                offset+=line.len();
                            }
                        }
                        Node::Text(_) | Node::InlineCode(_) => (),
                        Node::InlineMath(formula) => {
                            if let Err(reason) = lectio_protocol::validate_math(&formula.value) {
                                let path = format!("{block_path}.markdown");
                                map.set(&path, here);
                                return Err(map.issue(&path, "INVALID_PACKAGE", reason));
                            }
                        }
                        Node::Strong(b) if plain(&b.children) => (),
                        Node::Link(link) if link.title.is_none() && plain(&link.children) && link.url.starts_with('#') => {
                            let target = &link.url[1..];
                            if target.contains(':') {
                                links.push((target, here, format!("{block_path}.markdown")));
                            } else if !section["teaches"].as_array().unwrap().iter().any(|id| id == target) {
                                let refs = section["references"].as_array_mut().unwrap();
                                if !refs.iter().any(|id| id == target) {
                                    map.set(format!("{section_path}.references[{}]", refs.len()), here);
                                    refs.push(json!(target));
                                }
                            }
                        },
                        Node::Link(_) | Node::Image(_) => return Err(here.error(
                            "LINK",
                            "正文只接受教材内链。来源用 [文字](#cite:来源ID)，图片用独立一行的 <Figure asset=\"图片ID\" alt=\"图意\" />"
                        )),
                        Node::MdxTextExpression(e) if e.value.trim_start().starts_with("/*") => return Err(here.error("DYNAMIC_VALUE", PRIVATE_NOTES)),
                        Node::MdxTextExpression(_) => return Err(here.error("DYNAMIC_VALUE", "正文禁用脚本表达式。展示代码请使用反引号")),
                        _ => return Err(here.error("INLINE", "段内只接受纯文本、**加粗**、行内代码、$公式$ 和内链。组件请独立成段")),
                    }
                }
                let prose = raw.lines().map(str::trim).collect::<Vec<_>>().join(" ");
                json!({"kind":"text","markdown":prose})
            }
            Node::Code(b) if b.meta.is_none() => {
                json!({"kind":"code","language":b.lang.as_deref().unwrap_or("text"),"source":b.value})
            }
            Node::Math(b) if b.meta.is_none() => {
                // CommonMark consumes everything to EOF if a fence is left
                // open. In a teaching project that can silently eat a test.
                let raw = &source[pos.start.offset..pos.end.offset];
                let mut lines = raw.lines();
                if lines.next().map(str::trim) != Some("$$")
                    || lines.next_back().map(str::trim) != Some("$$")
                {
                    return Err(at.error(
                        "MATH_FENCE",
                        "独立公式的开头和结尾各需单独一行 $$，请检查结束位置",
                    ));
                }
                if b.value
                    .lines()
                    .any(|l| l.trim_start().starts_with('<') && l.trim_end().ends_with("/>"))
                {
                    return Err(
                        at.error("MATH_FENCE", "公式中出现了组件，请在它之前补上单独一行 $$")
                    );
                }
                json!({"kind":"math","tex":b.value.lines().collect::<Vec<_>>().join(" ")})
            }
            Node::MdxJsxFlowElement(tag) if is_mdx => {
                component(tag, &at, &positions, &block_path, map)?
            }
            Node::MdxJsxFlowElement(_) => {
                return Err(at.error(
                    "TAG_IN_MARKDOWN",
                    "使用组件请将文件改为 .mdx，并在 book.json 同步修改 format",
                ));
            }
            _ => {
                return Err(at.error(
                    "UNSUPPORTED_BLOCK",
                    "支持段落、二级标题、围栏代码块、独立公式和已登记的静态组件",
                ));
            }
        };
        let blocks = section["blocks"].as_array_mut().unwrap();
        blocks.push(block);
    }
    for id in teaches.keys() {
        if !anchors.contains(id.as_str()) {
            // The typo can be on either side. A heading without teaches is
            // legal, so only point to a malformed token or a sole candidate.
            let mut unlinked = sections.iter().enumerate().filter_map(|(i, section)| {
                let anchor = section["anchor"].as_str()?;
                (!teaches.contains_key(anchor)).then_some((i, anchor))
            });
            let candidate = unlinked
                .clone()
                .find(|(_, anchor)| !crate::project::valid_id(anchor))
                .or_else(|| {
                    let first = unlinked.next()?;
                    unlinked.next().is_none().then_some(first)
                });
            let name = format!("lectures/{}", file.file_name().unwrap().to_string_lossy());
            let (at, context) = if let Some((i, anchor)) = candidate {
                let at = map.location(&format!("{key}.sections[{i}].anchor"));
                let label: String = anchor.chars().take(80).collect();
                let context = format!(
                    "{name}:{}:{} 有「## {label}」，",
                    at.line.unwrap(),
                    at.column.unwrap()
                );
                (at, context)
            } else {
                (Location::start(file), format!("{name} 中"))
            };
            let mut issue = map.issue(
                &format!("{key}.teaches.{id}"),
                "MISSING_ANCHOR",
                format!(
                    "{context}找不到「## {id}」。请核对讲义标题的锚点和 book.json 中的 teaches 键。"
                ),
            );
            issue.related = Some(Box::new(at));
            return Err(issue);
        }
    }
    if sections.is_empty() {
        return Err(Location::start(file).error(
            "HEADING",
            "请至少写一个主标题和一段正文，例如 # 标题、## intro 小标题",
        ));
    }
    // Resolve forward references after the entire lecture, retaining the
    // opening '[' of the specific link even when several share a paragraph.
    let traces = sections
        .iter()
        .flat_map(|section| section["blocks"].as_array().unwrap())
        .filter(|b| b["kind"] == "trace")
        .filter_map(|b| Some((b["id"].as_str()?, b["sequence"].as_array()?.len())))
        .collect();
    for (target, here, path) in links {
        if let Some(reason) = link_issue(target, citations, &traces) {
            map.set(&path, here);
            return Err(map.issue(
                &path,
                "INVALID_PACKAGE",
                format!("内链 #{target} 无效。{reason}"),
            ));
        }
    }
    Ok(json!({"id":spec["id"],"title":spec["title"],"headline":headline,"sections":sections}))
}

// Reject excessive parser work and nesting before allocating the markdown-rs tree.
// Fences can contain arbitrary code. Content inside a real fence stays opaque.
fn bound_markup(file: &Path, source: &str) -> Result<()> {
    let mut fence: Option<(u8, usize, usize)> = None;
    let mut delimiters = 0;
    let mut angle = 0;
    for (i, raw) in source.lines().enumerate() {
        let line = raw.trim();
        if let Some((mark, width, _)) = fence {
            if line.len() >= width && line.bytes().all(|c| c == mark) {
                fence = None;
            }
            continue;
        }
        if line.is_empty() {
            delimiters = 0;
            continue;
        }
        if let Some(mark @ (b'\x60' | b'~')) = line.bytes().next() {
            let count = line.bytes().take_while(|b| *b == mark).count();
            if count >= 3 && (mark != b'\x60' || !line[count..].contains('\x60')) {
                fence = Some((mark, count, i + 1));
                continue;
            }
        }
        delimiters += line
            .bytes()
            .filter(|c| matches!(c, b'[' | b']' | b'*' | b'_' | b'<' | b'>' | b'|' | b'\x60'))
            .count();
        // A supported component never opens a container.
        angle += line
            .matches('<')
            .count()
            .saturating_sub(usize::from(line.ends_with("/>")));
        if delimiters > 512 || angle > 512 {
            return Err(Location::at(file, i + 1, 1).error(
                "INPUT_LIMIT",
                "标记过密或标签嵌套过深。请分段，组件单独成段，代码示例放在围栏代码块中",
            ));
        }
    }
    if let Some((_, _, line)) = fence {
        return Err(Location::at(file, line, 1).error("FENCE", "缺少代码块的结束围栏"));
    }
    Ok(())
}

fn plain(children: &[Node]) -> bool {
    !children.is_empty() && children.iter().all(|v| matches!(v, Node::Text(_)))
}

// markdown-rs exposes absolute byte offsets. Index line breaks and extra UTF-8
// bytes once so finding a later token never rescans a long line of JSON.
struct Positions<'a> {
    file: &'a Path,
    source: &'a str,
    starts: Vec<usize>,
    continuations: Vec<usize>,
}

impl<'a> Positions<'a> {
    fn new(file: &'a Path, source: &'a str) -> Self {
        let mut starts = vec![0];
        let mut continuations = Vec::new();
        for (i, b) in source.bytes().enumerate() {
            if b == b'\n' || (b == b'\r' && source.as_bytes().get(i + 1) != Some(&b'\n')) {
                starts.push(i + 1);
            } else if b & 0xc0 == 0x80 {
                continuations.push(i);
            }
        }
        Self {
            file,
            source,
            starts,
            continuations,
        }
    }

    fn at(&self, offset: usize) -> Location {
        let line = self.starts.partition_point(|&start| start <= offset);
        let start = self.starts[line - 1];
        let chars = |n| n - self.continuations.partition_point(|&i| i < n);
        Location::at(self.file, line, chars(offset) - chars(start) + 1)
    }
}

fn link_issue(
    target: &str,
    citations: &HashSet<&str>,
    traces: &HashMap<&str, usize>,
) -> Option<String> {
    let mut parts = target.split(':');
    match (parts.next(), parts.next(), parts.next(), parts.next()) {
        (Some("cite"), Some(id), None, None) => (!citations.contains(id))
            .then(|| format!("请在 book.json 的 citations 中登记来源 {id}")),
        (Some(kind @ ("seek" | "frames")), Some(id), Some(param), view) => {
            if view.is_some()
                && (kind != "seek"
                    || !matches!(view, Some("3" | "4" | "both"))
                    || parts.next().is_some())
            {
                return Some("只有 #seek:轨迹ID:步骤 后能指定 3、4 或 both".into());
            }
            let Some(length) = traces.get(id) else {
                return Some(format!("本讲义中没有轨迹 {id}，请核对 Trace 的 id"));
            };
            if kind == "frames" {
                (!matches!(param, "3" | "4")).then(|| "页框数只能是 3 或 4".into())
            } else {
                (!param
                    .parse::<usize>()
                    .is_ok_and(|n| (1..=*length).contains(&n) && param == n.to_string()))
                .then(|| format!("轨迹 {id} 的步骤须为 1 至 {length}"))
            }
        }
        _ => Some("请用 #cite:来源ID、#seek:轨迹ID:步骤 或 #frames:轨迹ID:页框数".into()),
    }
}

// This callback identifies only the outer brace. No expression is evaluated.
// Every accepted attribute body still goes through the strict JSON parser.
fn expression_end(value: &str, kind: &MdxExpressionKind) -> MdxSignal {
    if !matches!(kind, MdxExpressionKind::AttributeValueExpression) {
        return MdxSignal::Ok;
    }
    let mut quoted = false;
    let mut depth = 0usize;
    let mut bytes = value.bytes();
    while let Some(b) = bytes.next() {
        match b {
            b'\\' if quoted => {
                bytes.next();
            }
            b'"' => quoted = !quoted,
            b'{' if !quoted => depth += 1,
            b'}' if !quoted => depth = depth.saturating_sub(1),
            _ => (),
        }
    }
    if quoted || depth > 0 {
        MdxSignal::Eof(
            "请检查 JSON 字符串的引号和对象的结束括号".into(),
            Box::new("lectio".into()),
            Box::new("json".into()),
        )
    } else {
        MdxSignal::Ok
    }
}

fn json_offset(value: &str, line: usize, col: usize) -> Option<usize> {
    let start = std::iter::once(0)
        .chain(value.match_indices('\n').map(|(i, _)| i + 1))
        .nth(line.checked_sub(1)?)?;
    let row = value[start..].split('\n').next()?;
    let within = row
        .char_indices()
        .nth(col.checked_sub(1)?)
        .map_or(row.len(), |(i, _)| i);
    Some(start + within)
}

fn component(
    tag: &MdxJsxFlowElement,
    at: &Location,
    positions: &Positions,
    path: &str,
    map: &mut Sources,
) -> Result<Value> {
    let name = tag.name.as_deref().unwrap_or_default();
    let kind = match name {
        "Trace" => "trace",
        "Steps" => "steps",
        "Activity" => "activity",
        "Cite" => "cite",
        "Reflect" => "reflect",
        "Figure" => "image",
        "Fallback" => "fallback",
        _ => return Err(at.error(
            "UNKNOWN_COMPONENT",
            format!("未登记的组件 <{name}>。不支持的能力请写成 <Fallback capability=\"能力名称\" alt=\"替代讲解\" />")
        )),
    };
    if !tag.children.is_empty() {
        return Err(at.error(
            "NESTED_COMPONENT",
            "组件须独立成段，不能嵌套。请使用自闭合标签 <名称 ... />",
        ));
    }
    let mut block = json!({"kind":kind});
    // mdast omits positions on literal attributes. Walk only the already
    // parsed name, separator and quoted token, without decoding them again.
    let source = positions.source;
    let mut tail = &source[tag.position.as_ref().unwrap().start.offset + 1 + name.len()..];
    for attr in &tag.attributes {
        tail = tail.trim_start();
        let attribute = positions.at(source.len() - tail.len());
        let AttributeContent::Property(prop) = attr else {
            return Err(attribute.error("DYNAMIC_VALUE", "禁止展开属性，请逐项写明静态属性"));
        };
        let key = &prop.name;
        if block.get(key).is_some() || key.starts_with("on") || key == "style" {
            return Err(attribute.error("INVALID_ATTRIBUTE", format!("不允许或重复的属性 {key}")));
        }
        let field = format!("{path}.{key}");
        tail = tail.strip_prefix(key).unwrap_or(tail).trim_start();
        tail = tail.strip_prefix('=').unwrap_or(tail).trim_start();
        let here = positions.at(source.len() - tail.len());
        map.set(&field, here.clone());
        block[key] = match &prop.value {
            Some(AttributeValue::Literal(s)) => {
                if let Some(quote @ ('"' | '\'')) = tail.chars().next()
                    && let Some((_, rest)) = tail[1..].split_once(quote)
                {
                    tail = rest;
                }
                json!(s)
            }
            Some(AttributeValue::Expression(e)) => {
                let absolute = |offset| {
                    let end = e.stops.partition_point(|&(relative, _)| relative <= offset);
                    e.stops[..end]
                        .last()
                        .map(|&(relative, base)| base + (offset - relative))
                };
                let locate =
                    |offset| absolute(offset).map_or_else(|| here.clone(), |i| positions.at(i));
                let value =
                    lectio_protocol::parse_json_detailed(e.value.as_bytes()).map_err(|err| {
                        if let Some(offset) = err
                            .line
                            .zip(err.column)
                            .and_then(|(line, col)| json_offset(&e.value, line, col))
                        {
                            map.set(&field, locate(offset));
                        }
                        map.issue(
                            &field,
                            "DYNAMIC_VALUE",
                            format!("{key} 只接受静态 JSON，禁止脚本。{}", err.message),
                        )
                    })?;
                map.index_expression(positions.file, &field, &e.value, &locate);
                if let Some(rest) = absolute(e.value.len()).and_then(|i| source.get(i + 1..)) {
                    tail = rest;
                }
                value
            }
            None => {
                return Err(attribute.error(
                    "INVALID_ATTRIBUTE",
                    format!("属性 {key} 缺少值。布尔值请写成 {{true}} 或 {{false}}"),
                ));
            }
        };
    }
    // A plain id is shorthand for the like-named public port. Explicit
    // objects are passed through intact for independent loader validation.
    if kind == "trace"
        && let Some(bind) = block.get_mut("bind")
    {
        for field in ["step", "frames"] {
            if let Some(port) = bind.get_mut(field)
                && let Some(id) = port.as_str()
            {
                *port = json!({"trace":id,"field":field});
            }
        }
    }
    Ok(block)
}
