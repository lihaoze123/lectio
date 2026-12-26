//! Run only after the complete closed shape has been checked. Indices borrow string
//! slices from the original document. Neither graph size nor lesson count is a stack bound.
use std::collections::{HashMap, HashSet};

use serde_json::Value;
use url::Url;

use crate::{PackageError, assets, inline};

mod binding;
mod response;

pub use binding::fifo_capture;

/// Activities without an objective grade. Only explicit ratings carry a level.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReviewMode {
    SelfAssessed,
    Unscored,
}

/// Classify a response part after shape validation. The original recall card
/// includes a checklist and a rating. A writing-only recall has no rating.
pub fn review_mode(part: &Value) -> Option<ReviewMode> {
    match part["kind"].as_str()? {
        "recall" if part.get("criteria").is_some() => Some(ReviewMode::SelfAssessed),
        "self-assess" => Some(ReviewMode::SelfAssessed),
        "recall" | "reveal" | "rubric" => Some(ReviewMode::Unscored),
        _ => None,
    }
}

fn invalid(path: &str, message: impl Into<String>) -> PackageError {
    PackageError::at("PACKAGE_SEMANTIC", path, message)
}

type Index<'a> = HashMap<&'a str, usize>;
type Sections<'a> = HashMap<(&'a str, &'a str), HashSet<&'a str>>;

fn text(v: &Value) -> &str {
    v.as_str().expect("string checked by the package shape")
}

fn list(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}

fn index<'a>(items: &'a [Value], path: &str) -> Result<Index<'a>, PackageError> {
    let mut result = HashMap::new();
    for (i, item) in items.iter().enumerate() {
        let id = text(&item["id"]);
        if let Some(previous) = result.insert(id, i) {
            return Err(invalid(
                &format!("{path}[{i}].id"),
                format!("与第 {} 项的 ID {id} 重复", previous + 1),
            ));
        }
    }
    Ok(result)
}

fn unique(items: &[Value], path: &str) -> Result<(), PackageError> {
    let mut seen = HashSet::new();
    for (i, item) in items.iter().enumerate() {
        if !seen.insert(text(item).trim()) {
            return Err(invalid(&format!("{path}[{i}]"), "不可重复"));
        }
    }
    Ok(())
}

fn check_graph(concepts: &[Value], ids: &Index, field: &str) -> Result<(), PackageError> {
    let mut edges = vec![Vec::new(); concepts.len()];
    for (i, concept) in concepts.iter().enumerate() {
        let path = format!("book.concepts[{i}].{field}");
        let refs = list(&concept[field]);
        unique(refs, &path)?;
        for (j, id) in refs.iter().map(text).enumerate() {
            let Some(&next) = ids.get(id) else {
                return Err(invalid(
                    &format!("{path}[{j}]"),
                    format!("概念 {id} 不存在"),
                ));
            };
            if next == i {
                return Err(invalid(&format!("{path}[{j}]"), "概念不可指向自己"));
            }
            edges[i].push(next);
        }
    }
    if field == "related" {
        return Ok(());
    }
    // An explicit DFS stack locates the edge closing a cycle, even in a long chain.
    let mut active = vec![false; concepts.len()];
    let mut done = vec![false; concepts.len()];
    for start in 0..concepts.len() {
        if done[start] {
            continue;
        }
        let mut stack = vec![(start, 0)];
        while let Some((i, j)) = stack.pop() {
            active[i] = true;
            if let Some(&next) = edges[i].get(j) {
                if active[next] {
                    return Err(invalid(
                        &format!("book.concepts[{i}].{field}[{j}]"),
                        format!("与概念 {} 的关系成环", text(&concepts[next]["id"])),
                    ));
                }
                stack.push((i, j + 1));
                if !done[next] {
                    stack.push((next, 0));
                }
            } else {
                active[i] = false;
                done[i] = true;
            }
        }
    }
    Ok(())
}

fn objectives<'a>(
    concepts: &'a [Value],
    ids: &Index<'a>,
) -> Result<HashMap<&'a str, &'a str>, PackageError> {
    let mut owner = HashMap::new();
    for (i, concept) in concepts.iter().enumerate() {
        let id = text(&concept["id"]);
        owner.insert(id, id);
        unique(
            list(&concept["aliases"]),
            &format!("book.concepts[{i}].aliases"),
        )?;
        for (j, target) in list(&concept["objectives"]).iter().map(text).enumerate() {
            if ids.contains_key(target) || owner.insert(target, id).is_some() {
                return Err(invalid(
                    &format!("book.concepts[{i}].objectives[{j}]"),
                    format!("目标 {target} 与概念或其他目标重名"),
                ));
            }
        }
    }
    Ok(owner)
}

fn citations(book: &Value) -> Result<Index<'_>, PackageError> {
    let sources = list(&book["citations"]);
    for (i, source) in sources.iter().enumerate() {
        if let Some(raw) = source["url"].as_str() {
            let valid = raw.split_once("://").is_some_and(|(scheme, rest)| {
                matches!(scheme, "http" | "https") && !rest.starts_with(['/', '?', '#'])
            }) && !raw.contains(char::is_whitespace)
                && !raw.contains(['\\', '<', '>', '"'])
                && Url::parse(raw).is_ok_and(|url| {
                    url.has_host() && url.username().is_empty() && url.password().is_none()
                });
            if !valid {
                return Err(invalid(
                    &format!("book.citations[{i}].url"),
                    "来源限无账户信息的 http 或 https 网址，仅作文字展示",
                ));
            }
        }
    }
    index(sources, "book.citations")
}

struct Catalog<'a> {
    concepts: Index<'a>,
    targets: HashMap<&'a str, &'a str>,
    sources: Index<'a>,
    assets: Index<'a>,
    questions: &'a [Value],
    question_ids: Index<'a>,
    plans: Index<'a>,
}

impl<'a> Catalog<'a> {
    fn new(book: &'a Value, assets: &'a [Value]) -> Result<Self, PackageError> {
        let definitions = list(&book["concepts"]);
        let concepts = index(definitions, "book.concepts")?;
        for kind in ["requires", "partOf", "related"] {
            check_graph(definitions, &concepts, kind)?;
        }
        let questions = list(&book["questions"]);
        // Resolve the question's own source before checking inline embeddings.
        let lectures: HashSet<_> = list(&book["lectures"])
            .iter()
            .map(|l| text(&l["id"]))
            .collect();
        for (i, q) in questions.iter().enumerate() {
            let id = text(&q["lecture"]);
            if !lectures.contains(id) {
                return Err(invalid(
                    &format!("book.questions[{i}].lecture"),
                    format!("无效来源段落，讲义 {id} 不存在"),
                ));
            }
        }
        Ok(Self {
            targets: objectives(definitions, &concepts)?,
            concepts,
            sources: citations(book)?,
            assets: index(assets, "assets")?,
            question_ids: index(questions, "book.questions")?,
            questions,
            plans: index(list(&book["plans"]), "book.plans")?,
        })
    }

    fn questions(&self, sections: &Sections, placed: &HashSet<&str>) -> Result<(), PackageError> {
        for (i, q) in self.questions.iter().enumerate() {
            let path = format!("book.questions[{i}]");
            let origin = (text(&q["lecture"]), text(&q["anchor"]));
            let Some(topics) = sections.get(&origin) else {
                return Err(invalid(
                    &format!("{path}.anchor"),
                    format!("无效来源段落 {}/{}", origin.0, origin.1),
                ));
            };
            let targets = list(&q["targets"]);
            unique(targets, &format!("{path}.targets"))?;
            for (j, target) in targets.iter().map(text).enumerate() {
                let Some(topic) = self.targets.get(target) else {
                    return Err(invalid(
                        &format!("{path}.targets[{j}]"),
                        format!("找不到考察目标 {target}"),
                    ));
                };
                if !topics.contains(topic) {
                    return Err(invalid(
                        &format!("{path}.targets[{j}]"),
                        format!("来源段落未讲解或提及概念 {topic}"),
                    ));
                }
            }
            binding::question(q, &path)?;
            response::validate(q, &path)?;
            if q["scope"] == "inline" && !placed.contains(text(&q["id"])) {
                return Err(invalid(
                    &format!("{path}.scope"),
                    "随文题缺少原位 activity 块",
                ));
            }
        }
        Ok(())
    }

    fn standalone(&self, id: &str) -> Option<&Value> {
        self.question_ids
            .get(id)
            .map(|&i| &self.questions[i])
            .filter(|q| q["scope"] == "standalone")
    }

    fn plans(&self, plans: &[Value], placed: &HashSet<&str>) -> Result<(), PackageError> {
        // Look ahead so the result is independent of declaration order.
        let reserved: HashSet<&str> = plans
            .iter()
            .filter(|p| p["mode"] == "exam" && p["reserve"] == true)
            .flat_map(|p| list(&p["questions"]).iter().map(text))
            .collect();
        for (i, plan) in plans.iter().enumerate() {
            let path = format!("book.plans[{i}]");
            let id = text(&plan["id"]);
            if matches!(id, "retry" | "mistakes") || id.starts_with("topic-") {
                return Err(invalid(
                    &format!("{path}.id"),
                    format!("计划 ID {id} 为宿主保留"),
                ));
            }
            if plan.get("reserve").is_some() && plan["mode"] != "exam" {
                return Err(invalid(
                    &format!("{path}.reserve"),
                    "只有考试可以保留专用题",
                ));
            }
            let slots = list(&plan["questions"]);
            unique(slots, &format!("{path}.questions"))?;
            for (j, id) in slots.iter().map(text).enumerate() {
                let slot = format!("{path}.questions[{j}]");
                let q = self
                    .standalone(id)
                    .ok_or_else(|| invalid(&slot, format!("题目 {id} 不存在或不可独立抽取")))?;
                if reserved.contains(id) && (plan["mode"] != "exam" || placed.contains(id)) {
                    return Err(invalid(
                        &slot,
                        format!("考试专用题 {id} 不可用于练习或随文互动"),
                    ));
                }
                if plan["mode"] == "exam" {
                    response::exam(q, &slot)?;
                }
            }
            if let Some(review) = plan.get("review") {
                if plan["mode"] == "exam" {
                    return Err(invalid(&format!("{path}.review"), "考试不支持中途替换题目"));
                }
                if slots.len() < 3 || slots[0] != review["missed"] {
                    return Err(invalid(
                        &format!("{path}.review.missed"),
                        "巩固须对应首题，且计划至少有 3 题",
                    ));
                }
                let id = text(&review["variant"]);
                if reserved.contains(id) {
                    return Err(invalid(
                        &format!("{path}.review.variant"),
                        format!("考试专用题 {id} 不可用于巩固"),
                    ));
                }
                let variant = self.standalone(id).ok_or_else(|| {
                    invalid(
                        &format!("{path}.review.variant"),
                        format!("巩固题 {id} 不存在或不可独立抽取"),
                    )
                })?;
                let missed = self.standalone(text(&slots[0])).unwrap();
                if slots.contains(&review["variant"]) || missed["targets"] != variant["targets"] {
                    return Err(invalid(
                        &format!("{path}.review.variant"),
                        "巩固题不可占用已有题位，考察目标须与首题一致",
                    ));
                }
            }
        }
        Ok(())
    }

    fn path(&self, nodes: &[Value]) -> Result<(), PackageError> {
        let mut concepts = HashSet::new();
        let mut plans = HashSet::new();
        for (i, node) in nodes.iter().enumerate() {
            if let Some(id) = node["concept"].as_str() {
                if !self.concepts.contains_key(id) || !concepts.insert(id) {
                    return Err(invalid(
                        &format!("book.path[{i}].concept"),
                        format!("路径概念 {id} 不存在或重复"),
                    ));
                }
            } else {
                let id = text(&node["plan"]);
                if !self.plans.contains_key(id) || !plans.insert(id) {
                    return Err(invalid(
                        &format!("book.path[{i}].plan"),
                        format!("路径计划 {id} 不存在或重复"),
                    ));
                }
            }
        }
        if let Some(id) = self
            .concepts
            .keys()
            .filter(|id| !concepts.contains(**id))
            .min()
        {
            return Err(invalid("book.path", format!("路径缺少概念 {id}")));
        }
        Ok(())
    }
}

#[derive(Default)]
struct Lessons<'a> {
    sections: Sections<'a>,
    taught: HashSet<&'a str>,
    placed: HashSet<&'a str>,
    pictures: Index<'a>,
}

fn traces<'a>(sections: &'a [Value], path: &str) -> Result<Index<'a>, PackageError> {
    let mut traces = HashMap::new();
    let mut count = 0;
    for (i, section) in sections.iter().enumerate() {
        let blocks = list(&section["blocks"]);
        count += blocks.len();
        if count > 1024 {
            return Err(invalid(
                &format!("{path}.sections[{i}].blocks"),
                "一篇讲义不得超过 1024 块，请拆分讲义",
            ));
        }
        for (j, block) in blocks.iter().enumerate() {
            if block["kind"] == "trace" {
                let id = text(&block["id"]);
                if traces.insert(id, list(&block["sequence"]).len()).is_some() {
                    return Err(invalid(
                        &format!("{path}.sections[{i}].blocks[{j}].id"),
                        format!("本讲义已有轨迹 {id}"),
                    ));
                }
            }
        }
    }
    Ok(traces)
}

struct Section<'a, 'b> {
    origin: (&'a str, &'a str),
    catalog: &'b Catalog<'a>,
    traces: &'b Index<'a>,
    topics: HashSet<&'a str>,
    linked: HashSet<&'a str>,
}

impl<'a> Section<'a, '_> {
    fn link(&mut self, target: &str) -> Result<(), String> {
        let mut parts = target.split(':');
        match (parts.next(), parts.next(), parts.next(), parts.next()) {
            (Some(id), None, None, None) => {
                let Some(&topic) = self.topics.get(id) else {
                    return Err("内链概念不存在或未在本段 teaches / references 中声明".into());
                };
                self.linked.insert(topic);
            }
            (Some("cite"), Some(id), None, None) if self.catalog.sources.contains_key(id) => {}
            (Some("seek"), Some(id), Some(step), view) => {
                if !matches!(view, None | Some("3" | "4" | "both")) || parts.next().is_some() {
                    return Err("步骤后的呈现参数只能是 3、4 或 both".into());
                }
                let length = *self.traces.get(id).ok_or("内链未指向本讲义中的轨迹")?;
                if !step
                    .parse::<usize>()
                    .is_ok_and(|n| (1..=length).contains(&n) && step == n.to_string())
                {
                    return Err(format!("轨迹步骤须为 1 至 {length}"));
                }
            }
            (Some("frames"), Some(id), Some("3" | "4"), None) if self.traces.contains_key(id) => {}
            _ => return Err("无效教材内链，请核对来源、轨迹 ID 和步骤或页框参数".into()),
        }
        Ok(())
    }

    fn block(
        &mut self,
        block: &'a Value,
        path: &str,
        lessons: &mut Lessons<'a>,
    ) -> Result<(), PackageError> {
        match text(&block["kind"]) {
            "text" => inline::markdown(text(&block["markdown"]), |target| self.link(target))
                .map_err(|e| invalid(&format!("{path}.markdown"), e))?,
            "math" => {
                inline::math(text(&block["tex"])).map_err(|e| invalid(&format!("{path}.tex"), e))?
            }
            "image" => {
                let id = text(&block["asset"]);
                if !self.catalog.assets.contains_key(id) {
                    return Err(invalid(
                        &format!("{path}.asset"),
                        format!("图片 {id} 不存在"),
                    ));
                }
                *lessons.pictures.entry(id).or_default() += 1;
            }
            "cite" => {
                let id = text(&block["citation"]);
                if !self.catalog.sources.contains_key(id) {
                    return Err(invalid(
                        &format!("{path}.citation"),
                        format!("来源 {id} 不存在"),
                    ));
                }
            }
            "activity" => {
                let id = text(&block["question"]);
                let Some(&i) = self.catalog.question_ids.get(id) else {
                    return Err(invalid(
                        &format!("{path}.question"),
                        format!("题目 {id} 不存在"),
                    ));
                };
                let question = &self.catalog.questions[i];
                if question["lecture"] != self.origin.0 || question["anchor"] != self.origin.1 {
                    return Err(invalid(
                        &format!("{path}.question"),
                        format!("活动与题目 {id} 的来源段落不一致"),
                    ));
                }
                if !lessons.placed.insert(id) {
                    return Err(invalid(
                        &format!("{path}.question"),
                        "本题已在正文安排过活动",
                    ));
                }
            }
            "steps" => {
                let id = text(&block["trace"]);
                let length = *self.traces.get(id).ok_or_else(|| {
                    invalid(&format!("{path}.trace"), format!("本讲义中没有轨迹 {id}"))
                })?;
                for (i, step) in list(&block["steps"]).iter().enumerate() {
                    if step["at"].as_u64().unwrap() as usize > length {
                        return Err(invalid(
                            &format!("{path}.steps[{i}].at"),
                            format!("步骤超出轨迹 {id} 的长度 {length}"),
                        ));
                    }
                }
            }
            "trace" | "reflect" | "code" | "fallback" => {}
            _ => return Err(invalid(&format!("{path}.kind"), "未知内容块")),
        }
        Ok(())
    }
}

impl<'a> Lessons<'a> {
    fn check(&mut self, catalog: &Catalog<'a>, lectures: &'a [Value]) -> Result<(), PackageError> {
        index(lectures, "book.lectures")?;
        for (i, lecture) in lectures.iter().enumerate() {
            let path = format!("book.lectures[{i}]");
            let sections = list(&lecture["sections"]);
            let traces = traces(sections, &path)?;
            binding::lecture(sections, &path, catalog)?;
            for (j, section) in sections.iter().enumerate() {
                let path = format!("{path}.sections[{j}]");
                let origin = (text(&lecture["id"]), text(&section["anchor"]));
                if self.sections.contains_key(&origin) {
                    return Err(invalid(
                        &format!("{path}.anchor"),
                        format!("本讲义内的锚点 {} 重复", origin.1),
                    ));
                }
                let mut section_check = Section {
                    catalog,
                    origin,
                    traces: &traces,
                    topics: HashSet::new(),
                    linked: HashSet::new(),
                };
                for field in ["teaches", "references"] {
                    for (k, topic) in list(&section[field]).iter().map(text).enumerate() {
                        if !catalog.concepts.contains_key(topic) {
                            return Err(invalid(
                                &format!("{path}.{field}[{k}]"),
                                format!("概念 {topic} 不存在"),
                            ));
                        }
                        if !section_check.topics.insert(topic) {
                            return Err(invalid(
                                &format!("{path}.{field}[{k}]"),
                                format!("概念 {topic} 重复，不可同时讲解和提及"),
                            ));
                        }
                        if field == "teaches" {
                            self.taught.insert(topic);
                        }
                    }
                }
                for (k, block) in list(&section["blocks"]).iter().enumerate() {
                    section_check.block(block, &format!("{path}.blocks[{k}]"), self)?;
                }
                for (k, topic) in list(&section["references"]).iter().map(text).enumerate() {
                    if !section_check.linked.contains(topic) {
                        return Err(invalid(
                            &format!("{path}.references[{k}]"),
                            format!("本段正文没有指向概念 {topic} 的内链"),
                        ));
                    }
                }
                self.sections.insert(origin, section_check.topics);
            }
        }
        Ok(())
    }
}

pub(super) fn validate(package: &Value) -> Result<(), PackageError> {
    let book = &package["book"];
    for field in ["id", "title", "version"] {
        if package["manifest"][field] != book[field] {
            return Err(invalid(
                &format!("book.{field}"),
                format!("必须与 manifest.{field} 一致"),
            ));
        }
    }
    let pictures = list(&package["assets"]);
    let catalog = Catalog::new(book, pictures)?;
    let mut lessons = Lessons::default();
    lessons.check(&catalog, list(&book["lectures"]))?;
    for (i, id) in list(&book["concepts"])
        .iter()
        .map(|c| text(&c["id"]))
        .enumerate()
    {
        if !lessons.taught.contains(id) {
            return Err(invalid(
                &format!("book.concepts[{i}].id"),
                format!("概念 {id} 缺少讲解，请在相应段落的 teaches 中声明"),
            ));
        }
    }
    catalog.questions(&lessons.sections, &lessons.placed)?;
    catalog.plans(list(&book["plans"]), &lessons.placed)?;
    catalog.path(list(&book["path"]))?;
    assets::validate(pictures, &lessons.pictures)
}

/// Editorial checks for an already validated package. Version 0.1 has no field
/// binding a question to a capability. Co-occurrence alone cannot decide grading.
pub fn review_warnings(package: &Value) -> Vec<String> {
    let mut warnings = Vec::new();
    let reviews: HashSet<_> = list(&package["book"]["questions"])
        .iter()
        .filter(|q| review_mode(&q["parts"][0]).is_some())
        .filter_map(|q| q["id"].as_str())
        .collect();
    for (i, lecture) in list(&package["book"]["lectures"]).iter().enumerate() {
        for (j, section) in list(&lecture["sections"]).iter().enumerate() {
            let blocks = list(&section["blocks"]);
            if !blocks.iter().any(|b| b["kind"] == "fallback") {
                continue;
            }
            for (k, block) in blocks.iter().enumerate() {
                if block["kind"] == "activity"
                    && block["record"] == true
                    && let Some(id) = block["question"].as_str()
                {
                    let role = if reviews.contains(id) {
                        "自评或对照题"
                    } else {
                        "计分题"
                    };
                    warnings.push(format!(
                        "book.lectures[{i}].sections[{j}].blocks[{k}]: {role} {id} 与替代讲解（fallback）同段，发布前请核对。若作答依赖缺失的教具，请改写或移除该题。"
                    ));
                }
            }
        }
    }
    warnings
}

/// Include both explicitly assessed blocks and standalone questions that can
/// independently be drawn for credit. Do not report a question twice.
pub fn publication_warnings(package: &Value) -> Vec<String> {
    let mut warnings = review_warnings(package);
    let mut sources = HashSet::new();
    let mut reviewed = HashSet::new();
    let mut ungraded = HashMap::new();
    for l in list(&package["book"]["lectures"]) {
        for s in list(&l["sections"]) {
            let blocks = list(&s["blocks"]);
            if blocks.iter().any(|b| b["kind"] == "fallback") {
                sources.insert((text(&l["id"]), text(&s["anchor"])));
                for b in blocks
                    .iter()
                    .filter(|b| b["kind"] == "activity" && b["record"] == true)
                {
                    reviewed.insert(text(&b["question"]));
                }
            }
        }
    }
    for (i, q) in list(&package["book"]["questions"]).iter().enumerate() {
        let id = text(&q["id"]);
        if let Some(mode) = review_mode(&q["parts"][0]) {
            ungraded.insert(id, mode);
        }
        // Keep the author's exact spelling. A joiner can be intentional, but
        // one that readers cannot see or type merits an editorial check.
        for (j, part) in list(&q["parts"]).iter().enumerate() {
            // Repeated spaces can be meaningful. Keep both labels unchanged,
            // and let the author decide whether the contrast is intentional.
            if part["kind"] == "match" {
                for side in ["left", "right"] {
                    let mut seen = HashSet::new();
                    for (k, label) in list(&part[side]).iter().enumerate() {
                        if !seen.insert(text(label).split_whitespace().collect::<Vec<_>>()) {
                            warnings.push(format!(
                                "book.questions[{i}].parts[{j}].{side}[{k}]: 题目 {id} 的配对项仅空白间隔不同，请确认能清楚辨认。"
                            ));
                        }
                    }
                }
            }
            // Previously published checklists must remain readable. Flag likely
            // host controls for the author without changing labels or their order.
            if part["kind"] == "rubric" {
                for (k, criterion) in list(&part["criteria"]).iter().enumerate() {
                    let key: String = crate::display::option_key(text(criterion))
                        .chars()
                        .filter(|c| !c.is_whitespace() && !"。，、！？,.!?".contains(*c))
                        .collect();
                    if matches!(
                        key.as_str(),
                        "这些要点暂时都没做到"
                            | "暂时都没做到"
                            | "都没做到"
                            | "都未做到"
                            | "记为都未做到"
                            | "清空勾选并记为都未做到"
                            | "以上都没有"
                            | "以上皆非"
                            | "一项也没做到"
                    ) {
                        warnings.push(format!(
                            "book.questions[{i}].parts[{j}].criteria[{k}]: 题目 {id} 的核对要点与“都未做到”操作容易混淆。请改为一条能在作品中找到依据的要点。阅读器已提供清空勾选的操作。"
                        ));
                    }
                }
            }
            if part["kind"] != "text" {
                continue;
            }
            for (k, answer) in list(&part["accept"]).iter().enumerate() {
                if let Some(c) = text(answer)
                    .chars()
                    .find(|&c| crate::display::ignorable(c) || c == '\u{2800}')
                {
                    warnings.push(format!(
                        "book.questions[{i}].parts[{j}].accept[{k}]: 题目 {id} 的答案含不可见字符 U+{:04X}。判定保留此字符，请确认读者能输入或补充可见写法。",
                        c as u32
                    ));
                }
            }
        }

        if q["scope"] == "standalone"
            && !reviewed.contains(id)
            && sources.contains(&(text(&q["lecture"]), text(&q["anchor"])))
        {
            warnings.push(format!("book.questions[{i}]: 独立题 {id} 来源段落含替代讲解（fallback），请确认离开教具后仍能独立作答，否则应改写或移除该题。"));
        }
    }
    for (i, plan) in list(&package["book"]["plans"]).iter().enumerate() {
        if let Some(missed) = plan["review"]["missed"].as_str()
            && let Some(mode) = ungraded.get(missed)
        {
            let role = match mode {
                ReviewMode::SelfAssessed => "是自评",
                ReviewMode::Unscored => "仅供对照",
            };
            warnings.push(format!("book.plans[{i}].review.missed: 首题 {missed} {role}，不判对错，无法触发错题巩固。请选择有客观判定的首题或移除 review。"));
        }
    }
    warnings
}

/// Report compound navigation used by real links, ignoring literal examples.
pub fn has_trace_presets(book: &Value) -> bool {
    list(&book["lectures"])
        .iter()
        .flat_map(|l| list(&l["sections"]))
        .flat_map(|s| list(&s["blocks"]))
        .filter_map(|b| b["markdown"].as_str())
        .filter(|md| md.contains("#seek:"))
        .any(|md| {
            let mut found = false;
            let _ = inline::markdown(md, |link| {
                found |= link.starts_with("seek:") && link.split(':').count() == 4;
                Ok(())
            });
            found
        })
}
