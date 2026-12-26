use crate::{
    diagnostic::{Issue, Sources},
    project::list,
};
use lectio_protocol::{ReviewMode, review_mode};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Coverage<'a> {
    taught_at: Vec<String>,
    mentioned_at: Vec<String>,
    standalone: Vec<&'a str>,
    practice_pool: Vec<&'a str>,
    reserved_exam: Vec<&'a str>,
    assessed_inline: Vec<&'a str>,
    predictions: Vec<&'a str>,
    objective_questions: Vec<&'a str>,
    generated_questions: Vec<&'a str>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    self_assessed: Vec<&'a str>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    review_only: Vec<&'a str>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    overall_only: Vec<&'a str>,
}

pub struct Report {
    pub data: Value,
    pub warnings: Vec<Issue>,
    pub info: Vec<Issue>,
}

fn string(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

// Keep the actual assignments visible even when the author only has the
// distributed file. The same list of targets can describe different lessons.
pub fn question_bindings(book: &Value) -> Value {
    Value::Array(
        list(&book["questions"])
            .iter()
            .map(|q| {
                let parts: Vec<_> = list(&q["parts"])
                    .iter()
                    .enumerate()
                    .map(|(i, p)| {
                        let mut binding = crate::verify::response_parameters(p);
                        binding["part"] = json!(i);
                        for field in ["kind", "label", "target"] {
                            binding[field] = p[field].clone();
                        }
                        binding
                    })
                    .collect();
                json!({"question":q["id"],"targets":q["targets"],"parts":parts})
            })
            .collect(),
    )
}

// Derived from validated book data, never trusted as author-provided flags.
// A distributor can check compatibility before showing a download button.
fn required_features(book: &Value) -> std::collections::BTreeSet<String> {
    let mut features = std::collections::BTreeSet::new();
    if list(&book["plans"]).iter().any(|p| p["mode"] == "exam") {
        features.insert("exam-v1".into());
        if list(&book["plans"]).iter().any(|p| p["reserve"] == true) {
            features.insert("reserved-exam-v1".into());
        }
    }
    if lectio_protocol::has_trace_presets(book) {
        features.insert("trace-preset-v1".into());
    }
    if list(&book["lectures"])
        .iter()
        .flat_map(|l| list(&l["sections"]))
        .flat_map(|s| list(&s["blocks"]))
        .any(|block| block.get("bind").is_some())
    {
        features.insert("trace-bind-v1".into());
    }
    for q in list(&book["questions"]) {
        if q.get("parts").is_none() {
            features.insert("single-choice-v1".into());
            continue;
        }
        features.insert("parts-v1".into());
        if let Some(kind) = q["capture"]["kind"].as_str() {
            features.insert(format!("capture:{kind}"));
        }
        if let Some(kind) = q["generator"]["kind"].as_str() {
            features.insert(format!("generator:{kind}"));
        }
        if let Some(timing) = q["timing"].as_str().filter(|v| *v != "submit") {
            features.insert(format!("timing:{timing}"));
        }
        for p in list(&q["parts"]) {
            features.insert(format!("part:{}", string(&p["kind"])));
            if p.get("display").is_some() {
                features.insert("display-v1".into());
            }
            if p["kind"] == "recall" && p.get("criteria").is_none() {
                features.insert("recall-only-v1".into());
            }
            if let Some(grader) = p["grader"].as_str() {
                features.insert(format!("grader:{grader}"));
            }
        }
    }
    features
}

impl Report {
    pub fn from(package: &Value, map: &Sources) -> Self {
        let book = &package["book"];
        let concepts = list(&book["concepts"]);
        let mut warnings = vec![];
        let mut info = vec![];
        let mut warn = |key: &str, code: &'static str, message: String| {
            let mut w = map.issue(key, code, message);
            w.severity = "warning";
            warnings.push(w);
        };
        let mut coverage = HashMap::<&str, Coverage>::new();
        let mut activities = HashMap::new();
        let captures: HashMap<_, _> = list(&book["questions"])
            .iter()
            .filter_map(|q| Some((string(&q["id"]), q.get("capture")?)))
            .collect();
        let mut slots = 0;
        let mut fallbacks = vec![];
        let mut lectures = vec![];
        for (i, l) in list(&book["lectures"]).iter().enumerate() {
            let mut sections = vec![];
            for (j, s) in list(&l["sections"]).iter().enumerate() {
                let mut tasks = vec![];
                slots += 1;
                let anchor = format!("{}/{}", string(&l["id"]), string(&s["anchor"]));
                for ref_id in list(&s["references"]) {
                    coverage
                        .entry(string(ref_id))
                        .or_default()
                        .mentioned_at
                        .push(anchor.clone());
                }
                for taught_id in list(&s["teaches"]) {
                    coverage
                        .entry(string(taught_id))
                        .or_default()
                        .taught_at
                        .push(anchor.clone());
                }
                for (k, b) in list(&s["blocks"]).iter().enumerate() {
                    let key = format!("book.lectures[{i}].sections[{j}].blocks[{k}]");
                    let detail = match string(&b["kind"]) {
                        "activity" => Some(json!({"question":b["question"],"record":b["record"]})),
                        "trace" => Some(json!({"id":b["id"]})),
                        "steps" => Some(json!({"trace":b["trace"]})),
                        "reflect" => Some(json!({"prompt":b["prompt"]})),
                        "fallback" => Some(json!({"capability":b["capability"]})),
                        _ => None,
                    };
                    if let Some(mut task) = detail {
                        if let Some(spec) = captures.get(string(&b["question"])) {
                            task["capture"] = (*spec).clone();
                        }
                        if let Some(bind) = b.get("bind") {
                            task["bind"] = bind.clone();
                        }
                        task["kind"] = b["kind"].clone();
                        task["location"] = json!(map.location(&key));
                        tasks.push(task);
                    }
                    if b["kind"] == "activity" {
                        activities.insert(string(&b["question"]), b["record"] == true);
                    }
                    if b["kind"] == "fallback" {
                        let id = string(&b["capability"]);
                        warn(
                            &format!("book.lectures[{i}].sections[{j}].blocks[{k}]"),
                            "FALLBACK",
                            format!("{anchor} 中的「{id}」仅展示替代讲解，不能评分"),
                        );
                        fallbacks.push(json!({"anchor":anchor,"capability":id}));
                    }
                }
                sections.push(json!({"anchor":s["anchor"],"title":s["title"],"activities":tasks}));
            }
            lectures.push(json!({"id":l["id"],"title":l["title"],"headline":l["headline"],"sections":sections}));
        }
        let review = lectio_protocol::publication_warnings(package);
        for warning in &review {
            let (key, message) = warning.split_once(": ").unwrap_or(("", warning));
            let code = if key.contains(".accept[") {
                "INVISIBLE_ANSWER"
            } else if key.contains(".left[") || key.contains(".right[") {
                "SIMILAR_PAIR_LABEL"
            } else if key.contains(".criteria[") {
                "RUBRIC_OPTION_CONFLICT"
            } else if key.ends_with(".review.missed") {
                "INACTIVE_REVIEW"
            } else {
                "REVIEW_ASSESSMENT"
            };
            warn(key, code, message.into());
        }
        let positions: HashMap<_, _> = list(&book["path"])
            .iter()
            .enumerate()
            .filter_map(|(index, n)| n["concept"].as_str().map(|id| (id, index)))
            .collect();
        for concept in concepts {
            let id = string(&concept["id"]);
            let pos = positions[id];
            let after: Vec<_> = list(&concept["requires"])
                .iter()
                .map(string)
                .filter(|dep| positions[*dep] > pos)
                .collect();
            if !after.is_empty() {
                warn(
                    &format!("book.path[{pos}].concept"),
                    "PREREQUISITE_ORDER",
                    format!(
                        "学习路径中 {id} 排在建议先修的 {} 之前。已保留指定顺序，请核对是否有意安排跳读",
                        after.join("、")
                    ),
                );
            }
        }
        let mut parent = HashMap::new();
        for c in concepts {
            for target in list(&c["objectives"]) {
                parent.insert(string(target), string(&c["id"]));
            }
        }
        let reserved: HashSet<_> = list(&book["plans"])
            .iter()
            .filter(|p| p["mode"] == "exam" && p["reserve"] == true)
            .flat_map(|p| list(&p["questions"]).iter().map(string))
            .collect();
        let mut standalone = 0;
        for q in list(&book["questions"]) {
            let id = string(&q["id"]);
            let free = q["scope"] == "standalone";
            let assessed = free || activities.get(id) == Some(&true);
            let review = review_mode(&q["parts"][0]);
            let overall_only = q.get("correct").is_some() && list(&q["targets"]).len() > 1;
            if free {
                standalone += 1;
            }
            let mut seen = HashSet::new();
            for raw in list(&q["targets"]) {
                let target = string(raw);
                for key in [target, parent.get(target).copied().unwrap_or(target)] {
                    if !seen.insert(key) {
                        continue;
                    }
                    let item = coverage.entry(key).or_default();
                    if free {
                        item.standalone.push(id);
                        if reserved.contains(id) {
                            item.reserved_exam.push(id);
                        } else {
                            item.practice_pool.push(id);
                        }
                    }
                    // Availability and independent per-target grading are separate.
                    // A standalone item may also be embedded as a prediction.
                    if assessed {
                        match review {
                            Some(ReviewMode::SelfAssessed) => item.self_assessed.push(id),
                            Some(ReviewMode::Unscored) => item.review_only.push(id),
                            None if overall_only => item.overall_only.push(id),
                            None => {
                                item.objective_questions.push(id);
                                // The reader distinguishes generated addresses,
                                // not repeated entries, seeds or FIFO frame counts.
                                if q["generator"]["kind"] == "page-split-v1" {
                                    item.generated_questions.push(id);
                                }
                            }
                        }
                    }
                    match activities.get(id) {
                        Some(true) => item.assessed_inline.push(id),
                        Some(false) => item.predictions.push(id),
                        None => (),
                    }
                }
            }
        }
        let mut rows = Vec::new();
        let mut objectives = 0;
        for (i, c) in concepts.iter().enumerate() {
            let id = string(&c["id"]);
            let base = format!("book.concepts[{i}]");
            let mut row = |target: &str, path: &str, is_objective: bool| {
                let stats = coverage.get(target);
                if stats.is_some_and(|s| !s.objective_questions.is_empty()) {
                    return;
                }
                let refer = if is_objective {
                    format!("「{}」的目标 {target}", string(&c["title"]))
                } else {
                    format!("概念「{}」({target})", string(&c["title"]))
                };
                if let Some(stats) =
                    stats.filter(|s| !s.standalone.is_empty() || !s.assessed_inline.is_empty())
                {
                    let kinds = [
                        ("自评", &stats.self_assessed),
                        ("对照", &stats.review_only),
                        ("整题判定", &stats.overall_only),
                    ]
                    .into_iter()
                    .filter_map(|(label, ids)| (!ids.is_empty()).then_some(label))
                    .collect::<Vec<_>>()
                    .join("、");
                    warn(
                        path,
                        "LIMITED_ASSESSMENT",
                        format!(
                            "{refer} 只有{kinds}，缺少独立的客观结果。如需测评，请另设可判定的题目"
                        ),
                    );
                } else {
                    let code = if is_objective {
                        "UNCOVERED_OBJECTIVE"
                    } else {
                        "UNCOVERED_CONCEPT"
                    };
                    warn(
                        path,
                        code,
                        format!("{refer} 暂无测评。可添加独立题或明示记录的随文题，普通预测不计入"),
                    );
                }
            };
            row(id, &format!("{base}.id"), false);
            // Diversity is required across the concept, not twice per objective.
            let stats = &coverage[id];
            let distinct =
                stats.objective_questions.len() > 1 || !stats.generated_questions.is_empty();
            if !distinct && let [question] = stats.objective_questions.as_slice() {
                let mut note = map.issue(
                    &format!("{base}.id"),
                    "SINGLE_FIXED_QUESTION",
                    format!(
                        "概念「{}」({id}) 只有一道可按目标判定的题 {question}。反复独立答对同题仍不足以达到「已掌握」。最近两次须独立答对不同题目或不同生成地址。可另编一道条件不同的客观题。",
                        string(&c["title"])
                    )
                );
                note.severity = "info";
                info.push(note);
            }
            let mut goals = Vec::new();
            for (j, value) in list(&c["objectives"]).iter().enumerate() {
                let goal = string(value);
                let k = format!("{base}.objectives[{j}]");
                row(goal, &k, true);
                goals.push(json!({"id":goal,"location":map.location(&k),"coverage":coverage.get(goal).unwrap_or(&Coverage::default())}));
                objectives += 1;
            }
            rows.push(json!({"id":id,"title":c["title"],"location":map.location(&base),"coverage":stats,"hasDistinctProblems":distinct,"objectives":goals,
                    "requires":list(&c["requires"]),"partOf":list(&c["partOf"]),"related":list(&c["related"])}));
        }
        let counts = json!({
            "lectures":list(&book["lectures"]).len(), "sections":slots, "concepts":concepts.len(),"objectives":objectives,
            "questions":list(&book["questions"]).len(), "standalone":standalone, "practicePool": standalone - reserved.len(),
            "reservedExam":reserved.len(), "predictions":activities.values().filter(|v|!**v).count(),
            "assessedInline":activities.values().filter(|v|**v).count(), "plans":list(&book["plans"]).len(),
            "assets":list(&package["assets"]).len(),"citations":list(&book["citations"]).len(), "fallbacks":fallbacks.len()
        });
        let data = json!({"ok":true,"requiredFeatures":required_features(book),"manifest":package["manifest"],"author":book["author"],"subtitle":book["subtitle"],
            "counts":counts,"lectures":lectures,"reviewWarnings":review,"concepts":rows,"plans":book["plans"],"path":book["path"],"fallbacks":fallbacks});
        Self {
            data,
            warnings,
            info,
        }
    }

    pub fn print(&self, command: &str, info_count: usize) {
        let m = &self.data["manifest"];
        let c = &self.data["counts"];
        say!(
            "《{}》 {}  {}  作者 {}",
            string(&m["title"]),
            string(&m["version"]),
            string(&m["id"]),
            string(&self.data["author"])
        );
        say!(
            "{} 节讲义，{} 个段落，{} 个概念，{} 个目标，{} 张图片，{} 条出处",
            c["lectures"],
            c["sections"],
            c["concepts"],
            c["objectives"],
            c["assets"],
            c["citations"]
        );
        say!(
            "{} 道题，{} 道独立题（日常可抽 {} 道，考试专用 {} 道），{} 道随文测评，{} 道随文预测，{} 个计划",
            c["questions"],
            c["standalone"],
            c["practicePool"],
            c["reservedExam"],
            c["assessedInline"],
            c["predictions"],
            c["plans"]
        );
        match command {
            "inspect" => {
                let kind = if self.data["validatedAs"] == "package" {
                    "完整教材"
                } else {
                    "工程编译结果"
                };
                say!("{} SHA-256  {}", kind, string(&self.data["sha256"]));
                let features: Vec<_> = list(&self.data["requiredFeatures"])
                    .iter()
                    .map(string)
                    .collect();
                if !features.is_empty() {
                    say!("作答所需能力  {}", features.join("、"));
                }
                let path: Vec<_> = list(&self.data["path"])
                    .iter()
                    .map(|step| {
                        if let Some(id) = step["concept"].as_str() {
                            id.to_string()
                        } else {
                            format!("计划 {}", string(&step["plan"]))
                        }
                    })
                    .collect();
                say!("生效路径  {}", path.join(" → "));
                for (i, lecture) in list(&self.data["lectures"]).iter().enumerate() {
                    let id = string(&lecture["id"]);
                    say!(
                        "第 {} 节  {}  {}  {}",
                        i + 1,
                        id,
                        string(&lecture["title"]),
                        string(&lecture["headline"])
                    );
                    for section in list(&lecture["sections"]) {
                        let anchor = string(&section["anchor"]);
                        say!("  {id}/{anchor}  {}", string(&section["title"]));
                        for task in list(&section["activities"]) {
                            let (label, field) = match string(&task["kind"]) {
                                "activity" if task["record"] == true => ("随文测评", "question"),
                                "activity" => ("随文预测", "question"),
                                "trace" => ("推演 Trace", "id"),
                                "steps" => ("讲解 Steps", "trace"),
                                "reflect" => ("自评 Reflect", "prompt"),
                                _ => ("替代讲解", "capability"),
                            };
                            let loc = &task["location"];
                            let origin = loc["line"].as_u64().map_or_else(String::new, |n| {
                                format!("  {}:{n}", string(&loc["file"]))
                            });
                            say!(
                                "    {label}  {}  {id}/{anchor}{origin}",
                                string(&task[field])
                            );
                            for (port, title) in [("step", "步数"), ("frames", "页框数")] {
                                if let Some(peer) = task["bind"][port]["trace"].as_str() {
                                    say!("      与 {peer} 同步{title}");
                                }
                            }
                            if let Some(spec) = task.get("capture") {
                                say!(
                                    "      固定 {} 第 {} 步，预测下一步换出页",
                                    string(&spec["trace"]),
                                    spec["at"]
                                );
                            }
                        }
                    }
                }
                for binding in list(&self.data["questionBindings"]) {
                    let id = string(&binding["question"]);
                    say!("题目 {id}  目标 {}", joined(&binding["targets"]));
                    for part in list(&binding["parts"]) {
                        say!(
                            "  第 {} 项  {}「{}」→ 目标 {}",
                            part["part"].as_u64().unwrap() + 1,
                            string(&part["kind"]),
                            string(&part["label"]),
                            string(&part["target"])
                        );
                    }
                }
                for item in list(&self.data["objectBindings"]) {
                    say!(
                        "题目 {} 第 {} 项  {} → {}「{}」({})",
                        string(&item["question"]),
                        item["part"].as_u64().unwrap() + 1,
                        string(&item["kind"]),
                        string(&item["object"]),
                        string(&item["title"]),
                        string(&item["objectKind"])
                    );
                }
                for row in list(&self.data["concepts"]) {
                    let stats = &row["coverage"];
                    say!(
                        "{}  {}\n  讲解 {}，提及 {}，日常可抽题 {}，考试专用题 {}，随文测评 {}",
                        string(&row["id"]),
                        string(&row["title"]),
                        joined(&stats["taughtAt"]),
                        joined(&stats["mentionedAt"]),
                        joined(&stats["practicePool"]),
                        joined(&stats["reservedExam"]),
                        joined(&stats["assessedInline"])
                    );
                    say!("  可按目标判定 {}", joined(&stats["objectiveQuestions"]));
                    if !list(&stats["generatedQuestions"]).is_empty() {
                        say!("  可生成不同地址 {}", joined(&stats["generatedQuestions"]));
                    }
                    print_limits(stats, "  ");
                    for key in ["requires", "partOf", "related"] {
                        if !list(&row[key]).is_empty() {
                            say!("  {key}  {}", joined(&row[key]));
                        }
                    }
                    for target in list(&row["objectives"]) {
                        let stats = &target["coverage"];
                        say!(
                            "  目标 {}，日常可抽题 {}，考试专用题 {}，随文测评 {}",
                            string(&target["id"]),
                            joined(&stats["practicePool"]),
                            joined(&stats["reservedExam"]),
                            joined(&stats["assessedInline"])
                        );
                        print_limits(stats, "    ");
                    }
                }
                for plan in list(&self.data["plans"]) {
                    let kind = if plan["reserve"] == true {
                        "考试（保留专用题）"
                    } else if plan["mode"] == "exam" {
                        "考试"
                    } else {
                        "练习"
                    };
                    say!(
                        "{kind} {}  {}  题序 {}",
                        string(&plan["id"]),
                        string(&plan["title"]),
                        joined(&plan["questions"])
                    );
                }
            }
            "build" => {
                if self.data["assertions"] != 0 {
                    say!("{} 条作者断言通过。", self.data["assertions"]);
                }
                say!(
                    "已构建 {}。分享时只需这一份文件。",
                    string(&self.data["output"])
                );
                say!("SHA-256  {}", string(&self.data["sha256"]));
            }
            "test" if self.data["assertions"] == 0 => {
                say!("重复编译结果一致。尚未在 tests.json 中提供作者断言。")
            }
            "test" => say!(
                "重复编译结果一致，{} 条作者断言通过。",
                self.data["assertions"]
            ),
            _ => say!(
                "校验通过，{} 条提示，{} 条信息。",
                self.warnings.len(),
                info_count + self.info.len()
            ),
        }
        if let Some(coverage) = self.data.get("assertionCoverage")
            && coverage["total"] != 0
        {
            say!(
                "已核对 {} / {} 项题目答案或自查材料。",
                coverage["checked"],
                coverage["total"]
            );
            for missing in list(&coverage["unchecked"]) {
                let detail = if let Some(i) = missing["part"].as_u64() {
                    format!(" 第 {} 项「{}」", i + 1, string(&missing["label"]))
                } else if let Some(frames) = missing["frames"].as_u64() {
                    format!("（{frames} 个页框）")
                } else {
                    String::new()
                };
                say!(
                    "  尚未断言 {}{detail}，可在 tests.json 的 {} 中核对。",
                    string(&missing["question"]),
                    string(&missing["group"])
                );
            }
        }
        for note in &self.info {
            say!("{}", note.description());
        }
        for w in &self.warnings {
            w.print();
        }
    }
}

fn print_limits(stats: &Value, indent: &str) {
    for (key, label) in [
        ("selfAssessed", "自评"),
        ("reviewOnly", "仅对照"),
        ("overallOnly", "仅整体判定"),
    ] {
        if let Some(ids) = stats.get(key) {
            say!("{indent}{label}  {}", joined(ids));
        }
    }
}

fn joined(v: &Value) -> String {
    let s = list(v).iter().map(string).collect::<Vec<_>>().join("、");
    if s.is_empty() { "无".into() } else { s }
}
