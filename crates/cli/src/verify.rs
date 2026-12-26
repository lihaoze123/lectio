//! Independent author checks. No reader state, scoring decisions or tests enter a package.
use crate::{
    diagnostic::{Checked, Diagnostics, Issue, Result, Sources},
    project::{Project, list},
};
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet, hash_map::Entry};

// Recompute the trace independently of the reader. Report positions starting
// at 1 so two references to the same page remain distinguishable.
fn fifo(pages: &[Value], frames: usize) -> (Vec<u64>, Vec<usize>) {
    let mut queue = Vec::new();
    let mut faults = Vec::new();
    for (i, page) in pages.iter().enumerate() {
        let page = page.as_u64().unwrap();
        if !queue.contains(&page) {
            if queue.len() == frames {
                queue.remove(0);
            }
            queue.push(page);
            faults.push(i + 1);
        }
    }
    (queue, faults)
}

// Assert the visible answers so a reordered list with stale indices fails.
// Marks also need positions because two segments can have identical text.
fn part_answer(part: &Value) -> Value {
    let index = |v: &Value| v.as_u64().unwrap() as usize;
    let answer = &part["answer"];
    if let Some(display) = part.get("display") {
        return Value::Array(
            list(answer)
                .iter()
                .map(index)
                .map(|i| {
                    let entry = &display["entries"][i];
                    json!([entry["id"], entry["text"]])
                })
                .collect(),
        );
    }
    let pairs = |keys: &str, values: &str| {
        Value::Array(
            list(answer)
                .iter()
                .enumerate()
                .map(|(i, other)| json!([part[keys][i], part[values][index(other)]]))
                .collect(),
        )
    };
    match part["kind"].as_str().unwrap() {
        "select" | "assemble" | "order" => {
            let mut positions: Vec<_> = list(answer).iter().map(index).collect();
            if part["kind"] == "select" {
                positions.sort_unstable();
            }
            Value::Array(
                positions
                    .into_iter()
                    .map(|i| part["options"][i].clone())
                    .collect(),
            )
        }
        "match" => pairs("left", "right"),
        "classify" => pairs("items", "categories"),
        "place" => pairs("slots", "items"),
        "mark" => Value::Array(
            list(answer)
                .iter()
                .map(index)
                .map(|i| json!([i + 1, part["segments"][i]]))
                .collect(),
        ),
        "connect" => {
            let nodes = &part["nodes"];
            let edges: Vec<_> = list(answer)
                .iter()
                .map(|pair| json!([nodes[index(&pair[0])], nodes[index(&pair[1])]]))
                .collect();
            json!({"directed":part["directed"], "edges":edges})
        }
        "text" => part["accept"].clone(),
        "number" | "adjust" => answer.clone(),
        "recall" if part.get("criteria").is_some() => {
            json!({"reference":part["reference"],"criteria":part["criteria"]})
        }
        // Verify the author's material, never a learner's rating or response.
        "recall" | "reveal" | "self-assess" | "rubric" => {
            let mut material = json!({"kind":part["kind"]});
            for field in ["reference", "labels", "criteria"] {
                if let Some(value) = part.get(field) {
                    material[field] = value.clone();
                }
            }
            material
        }
        "sequence" => json!(fifo(list(&part["sequence"]), index(&part["frames"])).1),
        _ => unreachable!("validated question type"),
    }
}

// The package validator guarantees that actual members are distinct. Requiring
// equal length and finding every actual member rejects duplicate expectations.
fn same_set(actual: &Value, expected: &Value, undirected: bool) -> bool {
    let actual = list(actual);
    let expected = list(expected);
    actual.len() == expected.len()
        && actual.iter().all(|item| {
            expected.iter().any(|candidate| {
                item == candidate
                    || (undirected
                        && list(candidate).len() == 2
                        && item[0] == candidate[1]
                        && item[1] == candidate[0])
            })
        })
}

fn answer_matches(part: &Value, actual: &Value, expected: &Value) -> bool {
    match part["kind"].as_str() {
        Some("select") if part.get("display").is_some() => same_set(actual, expected, false),
        Some("mark") => same_set(actual, expected, false),
        Some("connect") => {
            expected.as_object().is_some_and(|obj| obj.len() == 2)
                && expected["directed"] == actual["directed"]
                && same_set(
                    &actual["edges"],
                    &expected["edges"],
                    actual["directed"] == false,
                )
        }
        _ => actual == expected,
    }
}

// Retain field paths for the optional tests file. Generator parameters and
// part indices are plain JSON integers, never converted from signed or fractional inputs.
struct Case<'a> {
    input: &'a Value,
    path: &'a str,
    sources: &'a Sources,
}

const PART_FIELDS: [&str; 15] = [
    "target",
    "label",
    "kind",
    "objectKind",
    "object",
    "entryOrder",
    "rows",
    "columns",
    "base",
    "tolerance",
    "unit",
    "foldCase",
    "min",
    "max",
    "step",
];

// Both inspection and optional assertions use the reader's effective values.
// The validated package itself keeps its original spelling and omitted fields.
pub fn response_parameters(part: &Value) -> Value {
    let mut parameters = match part["kind"].as_str() {
        Some("number") => json!({
            "base":part["base"].as_u64().unwrap_or(10),
            "tolerance":part["tolerance"].as_str().unwrap_or("0"),
        }),
        Some("text") => json!({"foldCase":part["foldCase"].as_bool().unwrap_or(false)}),
        _ => json!({}),
    };
    for field in ["unit", "min", "max", "step"] {
        if let Some(value) = part.get(field) {
            parameters[field] = value.clone();
        }
    }
    parameters
}

impl Case<'_> {
    fn error(&self, field: &str, message: impl ToString) -> Issue {
        let path = if !field.is_empty()
            && field
                .chars()
                .all(|c| c.is_alphanumeric() || c == '_' || c == '-')
        {
            format!("{}.{field}", self.path)
        } else {
            self.path.into()
        };
        self.sources.issue(&path, "TEST_FAILED", message)
    }

    fn string(&self, field: &str) -> Result<&str> {
        self.input[field]
            .as_str()
            .filter(|v| !v.trim().is_empty())
            .ok_or_else(|| self.error(field, format!("{field} 请用双引号括起的非空字符串填写")))
    }

    fn unsigned(&self, field: &str) -> Result<u64> {
        self.input[field]
            .as_u64()
            .ok_or_else(|| self.error(field, format!("{field} 请用不带引号的非负整数")))
    }

    fn frames(&self) -> Result<usize> {
        match self.unsigned("frames")? {
            n @ (3 | 4) => Ok(n as usize),
            _ => Err(self.error("frames", "frames 只支持 3 或 4 个页框")),
        }
    }

    fn array(&self, field: &str, valid: fn(&Value) -> bool, element: &str) -> Result<()> {
        let entries = self.input[field].as_array().ok_or_else(|| {
            self.error(field, format!("{field} 须为数组，请用方括号列出{element}"))
        })?;
        if let Some(i) = entries.iter().position(|v| !valid(v)) {
            return Err(self.sources.issue(
                &format!("{}.{field}[{i}]", self.path),
                "TEST_FAILED",
                format!("{field} 第 {} 项请用{element}", i + 1),
            ));
        }
        Ok(())
    }

    fn check(
        &self,
        kind: &str,
        book: &Value,
        questions: &HashMap<&str, &Value>,
        traces: &HashMap<(&str, &str), &[Value]>,
    ) -> Result<()> {
        let (fields, optional): (&[&str], &[&str]) = match kind {
            "answers" => (&["question", "expected"], &["targets"]),
            "traces" => (
                &["lecture", "trace", "frames", "at", "queue", "faults"],
                &[],
            ),
            "captures" => (
                &[
                    "question", "trace", "at", "frames", "queue", "next", "victim",
                ],
                &["target", "label"],
            ),
            "parts" => (&["question", "part", "expected"], &PART_FIELDS),
            "generators" => (
                &["question", "seed", "address", "page", "offset"],
                &["bindings"],
            ),
            _ => unreachable!("known assertion group"),
        };
        let item = self
            .input
            .as_object()
            .ok_or_else(|| self.error("", "请把每条断言写成对象，使用具名字段，不能用位置数组"))?;
        // A misspelling can produce both an unexpected and a missing key.
        // Lead with the token that is actually in the author's file.
        let missing = fields.iter().copied().find(|&key| !item.contains_key(key));
        for field in item.keys() {
            if !fields.contains(&field.as_str()) && !optional.contains(&field.as_str()) {
                let hint = missing.map_or_else(
                    || "请移除此字段".to_string(),
                    |name| format!("还缺少必填字段 {name}，请核对拼写"),
                );
                return Err(self.error(field, format!("不支持断言字段 {field:?}。{hint}")));
            }
        }
        if let Some(field) = missing {
            return Err(self.error(field, format!("断言缺少必填字段 {field}")));
        }
        if kind == "traces" {
            return self.check_trace(traces);
        }
        let id = self.string("question")?;
        let q = questions.get(id).ok_or_else(|| {
            // Preserve the original single-choice mismatch path for old editors.
            let field = if kind == "answers" { "" } else { "question" };
            self.error(field, format!("找不到题目 {id}"))
        })?;
        match kind {
            "answers" => self.check_answer(id, q),
            "captures" => self.check_capture(book, id, q),
            "parts" => self.check_part(id, q),
            "generators" => self.check_generator(id, q),
            _ => unreachable!("known question assertion"),
        }
    }

    fn check_answer(&self, id: &str, q: &Value) -> Result<()> {
        let expected = self.string("expected")?;
        let correct = q["correct"].as_u64().ok_or_else(|| {
            self.error(
                "",
                "answers 仅支持含 correct 的单选题，分项题请用 parts，生成题请用 generators",
            )
        })?;
        if let Some(targets) = self.input.get("targets") {
            self.array("targets", Value::is_string, "双引号括起的目标 ID")?;
            if targets != &q["targets"] {
                return Err(self.error(
                    "targets",
                    format!(
                        "题目 {id} 的 targets 与断言不符，实际为 {}。请核对考查目标",
                        q["targets"]
                    ),
                ));
            }
        }
        let actual = &q["options"][correct as usize];
        if actual != expected {
            return Err(self.error("", format!(
                "{id} 预期正确选项为「{expected}」，实际为 {actual}。请核对 options 和从 0 开始的 correct"
            )));
        }
        Ok(())
    }

    fn check_trace(&self, traces: &HashMap<(&str, &str), &[Value]>) -> Result<()> {
        let lecture = self.string("lecture")?;
        let trace = self.string("trace")?;
        let frames = self.frames()?;
        let at = self.unsigned("at")?;
        self.array("queue", Value::is_u64, "不带引号的非负整数")?;
        let expected = self.unsigned("faults")?;
        let pages = traces
            .get(&(lecture, trace))
            .ok_or_else(|| self.error("trace", format!("找不到讲义 {lecture} 的轨迹 {trace}")))?;
        if !(1..=pages.len() as u64).contains(&at) {
            return Err(self.error("at", format!("at 须为 1 至 {} 的整数", pages.len())));
        }
        let (queue, positions) = fifo(&pages[..at as usize], frames);
        let faults = positions.len();
        if self.input["queue"] != json!(queue) || expected != faults as u64 {
            return Err(self.error("", format!(
                "{trace} 第 {at} 步实际队列 {queue:?}，累计缺页 {faults} 次。请核对访问序列、页框数和断言"
            )));
        }
        Ok(())
    }

    fn check_capture(&self, book: &Value, id: &str, q: &Value) -> Result<()> {
        let trace = self.string("trace")?;
        let at = self.unsigned("at")?;
        let frames = self.frames()?;
        self.array("queue", Value::is_u64, "不带引号的非负整数")?;
        let next = self.unsigned("next")?;
        let victim = self.unsigned("victim")?;
        let actual = lectio_protocol::fifo_capture(book, q, frames).ok_or_else(|| {
            self.error(
                "question",
                format!("题目 {id} 未声明有效的 capture，请核对题号和冻结条件"),
            )
        })?;
        let spec = &actual["capture"];
        let state = &actual["captured"];
        if spec["trace"] != trace
            || spec["at"] != at
            || state["queue"] != self.input["queue"]
            || state["next"] != next
            || state["queue"][0] != victim
        {
            return Err(self.error("", format!(
                "题目 {id} 实际冻结条件为 {spec}，状态为 {state}，换出第 {} 页。请核对轨迹、步骤和页号",
                state["queue"][0]
            )));
        }
        self.check_assignment(id, 0, &q["parts"][0])
    }

    fn check_assignment(&self, id: &str, index: usize, part: &Value) -> Result<()> {
        for field in ["target", "label", "kind"] {
            let actual = &part[field];
            if let Some(expected) = self.input.get(field)
                && actual != expected
            {
                return Err(self.error(field, format!(
                    "题目 {id} 第 {} 项的 {field} 预期为 {expected}，实际为 {actual}。请核对分项目标、标签和行为",
                    index + 1
                )));
            }
        }
        Ok(())
    }

    fn check_parameters(&self, id: &str, index: usize, part: &Value) -> Result<()> {
        let parameters = response_parameters(part);
        for (field, hint) in [
            (
                "base",
                "base 仅适用于 number，请用不带引号的整数 2、8、10 或 16",
            ),
            (
                "tolerance",
                "tolerance 仅适用于 number，请用非负十进制字符串，整数 1 至 9 位，小数最多 6 位。非十进制输入的容差须为零",
            ),
            (
                "unit",
                "unit 仅适用于声明了单位的 number，请用非空字符串填写单位",
            ),
            (
                "foldCase",
                "foldCase 仅适用于 text，请用不带引号的布尔值 true 或 false",
            ),
            (
                "min",
                "min 请用不带引号的整数，select 为 1 至 16，adjust 为 0 至 10000",
            ),
            (
                "max",
                "max 请用不带引号的整数，select 为 1 至 16，adjust 为 0 至 10000",
            ),
            ("step", "step 仅适用于 adjust，请用 1 至 10000 的整数"),
        ] {
            let Some(expected) = self.input.get(field) else {
                continue;
            };
            // Equality to a validated JSON value also enforces the wire type.
            // Missing parameters must not match explicit null.
            let actual = parameters.get(field);
            if actual != Some(expected) {
                let value = actual.map_or_else(|| "未设置".into(), Value::to_string);
                return Err(self.error(
                    field,
                    format!(
                        "题目 {id} 第 {} 项的 {field} 预期为 {expected}，实际为 {value}。{hint}",
                        index + 1
                    ),
                ));
            }
        }
        Ok(())
    }

    fn check_part(&self, id: &str, q: &Value) -> Result<()> {
        if q.get("capture").is_some() {
            return Err(self.error(
                "question",
                "请用 captures 核对冻结队列与换出页，不能把占位值当答案",
            ));
        }
        if q.get("generator").is_some() {
            return Err(self.error(
                "question",
                "请用 generators 核对真实实例，不能把占位值当答案",
            ));
        }
        if q.get("parts").is_none() {
            return Err(self.error(
                "question",
                "使用 correct 的单选题请用 answers 检查正确选项文字",
            ));
        }
        let parts = list(&q["parts"]);
        let index = self.input["part"]
            .as_u64()
            .filter(|&i| i < parts.len() as u64)
            .ok_or_else(|| {
                self.error(
                    "part",
                    format!("题目 {id} 的分项下标须为 0 至 {} 的整数", parts.len() - 1),
                )
            })? as usize;
        self.check_assignment(id, index, &parts[index])?;
        self.check_parameters(id, index, &parts[index])?;
        let binding = parts[index].get("display").map(crate::composition::binding);
        for field in ["objectKind", "object", "entryOrder", "rows", "columns"] {
            let Some(expected) = self.input.get(field) else {
                continue;
            };
            let Some(actual) = binding.as_ref().and_then(|b| b.get(field)) else {
                let requires = if matches!(field, "rows" | "columns") {
                    "引用表格的分项"
                } else {
                    "引用展示对象的分项"
                };
                return Err(self.error(field, format!("{field} 仅适用于{requires}")));
            };
            if actual != expected {
                return Err(self.error(
                    field,
                    format!("题目 {id} 第 {} 项的 {field} 与断言不符，实际为 {actual}。请核对分项引用与展示对象", index + 1),
                ));
            }
        }
        let actual = part_answer(&parts[index]);
        if !answer_matches(&parts[index], &actual, &self.input["expected"]) {
            let subject = if lectio_protocol::review_mode(&parts[index]).is_some() {
                "材料"
            } else {
                "答案"
            };
            let mismatch = match (self.input["expected"].as_array(), actual.as_array()) {
                (Some(expected), Some(answer)) if expected.len() != answer.len() => {
                    format!("，预期 {} 项，实际 {} 项", expected.len(), answer.len())
                }
                _ => String::new(),
            };
            return Err(self.error(
                "expected",
                format!(
                    "题目 {id} 第 {} 项的{subject}与断言不符{mismatch}，实际为 {actual}。请核对题目与 expected",
                    index + 1
                ),
            ));
        }
        Ok(())
    }

    fn check_generator(&self, id: &str, q: &Value) -> Result<()> {
        if q["generator"]["kind"] != "page-split-v1" {
            return Err(self.error("question", format!("{id} 未使用 page-split-v1")));
        }
        if let Some(expected) = self.input.get("bindings") {
            let actual = bindings(q);
            if expected != &actual {
                return Err(self.error("bindings",format!("题目 {id} 的页号或偏移与预期作答项不符。请按页号、偏移检查 parts 顺序及目标，当前为 {actual}")));
            }
        }
        let size = q["generator"]["pageSize"].as_u64().unwrap();
        let modulus = 1_u64 << 32;
        let seed = self.input["seed"]
            .as_u64()
            .filter(|&v| v < modulus)
            .ok_or_else(|| self.error("seed", "种子须为 0 至 4294967295 的整数"))?;
        let word = (seed * 1_664_525 + 1_013_904_223) % modulus;
        let address = word * (size * 32) / modulus;
        for (name, actual) in [
            ("address", address),
            ("page", address / size),
            ("offset", address % size),
        ] {
            let expected = self.input[name]
                .as_u64()
                .ok_or_else(|| self.error(name, format!("{name} 须为非负整数")))?;
            if actual != expected {
                return Err(self.error(name, format!(
                    "题目 {id} 使用种子 {seed} 与页大小 {size} 时，{name} 预期为 {expected}，实际为 {actual}"
                )));
            }
        }
        Ok(())
    }
}

fn bindings(q: &Value) -> Value {
    let assignment =
        |i: usize| json!({"label":q["parts"][i]["label"],"target":q["parts"][i]["target"]});
    json!({"page":assignment(0),"offset":assignment(1)})
}

fn check_mappings(project: &mut Project, package: &Value, tests: &Value) {
    for (i, q) in list(&package["book"]["questions"]).iter().enumerate() {
        if q["generator"]["kind"] != "page-split-v1" {
            continue;
        }
        let mapping = bindings(q);
        if list(&tests["generators"])
            .iter()
            .any(|c| c["question"] == q["id"] && c["bindings"] == mapping)
        {
            continue;
        }
        let mut note=project.sources.issue(
            &format!("book.questions[{i}].parts"),
            "UNCHECKED_BINDINGS",
            format!("{} 的页号绑定「{}」，偏移绑定「{}」。请确认顺序，在 tests.json 的 generators 中核对 bindings 与目标。当前映射为 {mapping}",q["id"],q["parts"][0]["label"].as_str().unwrap_or_default(),q["parts"][1]["label"].as_str().unwrap_or_default())
        );
        note.severity = "warning";
        project.notices.push(note);
    }
}

// Optional tests never turn off the author's view of positional assignments.
// Checking a project only reports the binding, it does not execute assertions.
pub fn inspect_mappings(project: &mut Project, package: &Value) -> Result<()> {
    if list(&package["book"]["questions"])
        .iter()
        .any(|q| q.get("generator").is_some())
    {
        let tests = project.tests()?.unwrap_or_default();
        check_mappings(project, package, &tests);
    }
    Ok(())
}

pub struct Assertions {
    pub passed: usize,
    pub coverage: Value,
}

// Count answers separately from assertions. Many page-split seeds test one
// generator. Each FIFO capacity has its own answer. Traces do not test answers.
fn answer_coverage(book: &Value, tests: &Value, duplicates: usize) -> Value {
    let mut checked = HashSet::new();
    for group in ["answers", "parts", "generators", "captures"] {
        for case in list(&tests[group]) {
            let condition = case["part"].as_u64().or_else(|| case["frames"].as_u64());
            if let Some(question) = case["question"].as_str() {
                checked.insert((group, question, condition));
            }
        }
    }
    let mut unchecked = Vec::new();
    for q in list(&book["questions"]) {
        let id = q["id"].as_str().unwrap();
        if q.get("capture").is_some() {
            for frames in [3, 4] {
                if !checked.contains(&("captures", id, Some(frames))) {
                    unchecked.push(json!({"group":"captures","question":id,"frames":frames}));
                }
            }
        } else if q.get("generator").is_some() || q.get("correct").is_some() {
            let group = if q.get("generator").is_some() {
                "generators"
            } else {
                "answers"
            };
            if !checked.contains(&(group, id, None)) {
                unchecked.push(json!({"group":group,"question":id}));
            }
        } else {
            for (i, part) in list(&q["parts"]).iter().enumerate() {
                if !checked.contains(&("parts", id, Some(i as u64))) {
                    unchecked.push(json!({"group":"parts","question":id,"part":i,
                        "target":part["target"],"label":part["label"]}));
                }
            }
        }
    }
    json!({"checked":checked.len(),"total":checked.len()+unchecked.len(),
        "duplicates":duplicates,"unchecked":unchecked})
}

// For a given part, answer_matches permits only equivalent answers (including
// permutations of a set). Keep all optional checks distinct. Other groups
// compare every field, including seeds, capacities and trace steps.
#[derive(PartialEq, Eq, Hash)]
enum AssertionKey<'a> {
    Exact(&'a Value),
    Part {
        question: &'a Value,
        index: &'a Value,
        checks: [Option<&'a Value>; PART_FIELDS.len()],
    },
}

pub fn assertions(project: &mut Project, package: &Value) -> Checked<Assertions> {
    let tests = project.tests()?.unwrap_or_else(|| json!({}));
    check_mappings(project, package, &tests);
    let fail = |path: &str, message: String| project.sources.issue(path, "TEST_FAILED", message);
    let Some(cases) = tests.as_object() else {
        return Err(fail("tests", "tests.json 顶层须为对象".into()).into());
    };
    let book = &package["book"];
    let questions: HashMap<_, _> = list(&book["questions"])
        .iter()
        .map(|q| (q["id"].as_str().unwrap(), q))
        .collect();
    let mut traces = HashMap::new();
    for l in list(&book["lectures"]) {
        for s in list(&l["sections"]) {
            for b in list(&s["blocks"]).iter().filter(|b| b["kind"] == "trace") {
                traces.insert(
                    (l["id"].as_str().unwrap(), b["id"].as_str().unwrap()),
                    list(&b["sequence"]),
                );
            }
        }
    }
    let mut passed = 0;
    let mut duplicates = 0;
    let mut issues = vec![];
    for (name, group) in cases {
        let key = format!("tests.{name}");
        if !matches!(
            name.as_str(),
            "answers" | "traces" | "parts" | "generators" | "captures"
        ) {
            issues.push(fail(
                &key,
                "仅支持 answers、parts、generators、captures 和 traces 断言".into(),
            ));
            continue;
        }
        let Some(items) = group.as_array() else {
            issues.push(fail(&key, "请用数组列出断言".into()));
            continue;
        };
        let mut seen = HashMap::new();
        for (idx, value) in items.iter().enumerate() {
            let k = format!("{key}[{idx}]");
            let identity = if name == "parts" {
                AssertionKey::Part {
                    question: &value["question"],
                    index: &value["part"],
                    checks: PART_FIELDS.map(|field| value.get(field)),
                }
            } else {
                AssertionKey::Exact(value)
            };
            let case = Case {
                input: value,
                path: &k,
                sources: &project.sources,
            };
            let entry = seen.entry(identity);
            // Only an exact duplicate of a valid check can skip validation.
            let validated =
                matches!(&entry, Entry::Occupied(first) if &items[*first.get()] == value);
            if !validated && let Err(issue) = case.check(name, book, &questions, &traces) {
                issues.push(issue);
                continue;
            }
            match entry {
                Entry::Occupied(first) => {
                    let mut note = project.sources.issue(&k, "DUPLICATE_ASSERTION", format!(
                        "与 {key}[{}] 的断言核对内容相同，只计一次。请核对题号、分项和条件，检查有无漏测。",
                        first.get()
                    ));
                    note.severity = "warning";
                    project.notices.push(note);
                    duplicates += 1;
                }
                Entry::Vacant(slot) => {
                    slot.insert(idx);
                    passed += 1;
                }
            }
        }
    }
    if !issues.is_empty() {
        return Err(Diagnostics(issues));
    }
    Ok(Assertions {
        passed,
        coverage: answer_coverage(book, &tests, duplicates),
    })
}
