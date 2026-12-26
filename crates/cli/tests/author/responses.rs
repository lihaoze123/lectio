#[path = "composition.rs"]
mod composition;
use super::*;

#[path = "coverage.rs"]
mod coverage;
#[path = "domain.rs"]
mod domain;
#[path = "parameters.rs"]
mod parameters;
#[path = "review.rs"]
mod review;

fn question(id: &str, fields: Value) -> Value {
    let mut q = json!({
        "id":id, "lecture":"queue", "anchor":"order", "targets":["fifo"],
        "scope":"standalone", "prompt":"请根据队列选出答案。",
        "hint":"观察队首。", "explanation":"先装入的先离开。"
    });
    q.as_object_mut()
        .unwrap()
        .extend(fields.as_object().unwrap().clone());
    q
}

fn add(root: &Path, questions: Vec<Value>) {
    let mut book = read(root, "book.json");
    book["questions"].as_array_mut().unwrap().extend(questions);
    write(root, "book.json", &book);
}

fn part(mut item: Value, label: &str) -> Value {
    item["label"] = json!(label);
    item["target"] = json!("fifo");
    item["reason"] = json!("装入后加到队尾。");
    item
}

fn split() -> Value {
    question(
        "split",
        json!({
            "generator":{"kind":"page-split-v1","pageSize":4096},
            "timing":"checkpoint",
            "parts":[part(json!({"kind":"number"}),"页号"),
                     part(json!({"kind":"number","base":10}),"偏移")]
        }),
    )
}

#[test]
fn builtin_recipes_have_independent_defaults_and_leave_only_standard_ir() {
    let dir = demo();
    let root = dir.path();
    let single =
        json!({"kind":"single","options":["先","后"],"correct":0,"presentation":"compact"});
    add(
        root,
        vec![
            question("first", json!({"timing":"immediate","recipe":single})),
            question(
                "second",
                json!({"recipe":{"kind":"single","options":["先","后"],"correct":1,"reason":"这次选后。","label":"哪一个在后面？"}}),
            ),
            question(
                "two",
                json!({"recipe":{"kind":"multiple","options":["甲","乙","丙"],"answer":[2,0]}}),
            ),
            question(
                "card",
                json!({"recipe":{"kind":"flashcard","reference":"队首","criteria":["指出先装入"]}}),
            ),
        ],
    );
    let mut tests = read(root, "tests.json");
    tests["parts"] = json!([
        {"question":"first","part":0,"expected":["先"]},
        {"question":"second","part":0,"expected":["后"]},
        {"question":"two","part":0,"expected":["甲","丙"]},
        {"question":"card","part":0,"expected":{"reference":"队首","criteria":["指出先装入"]}},
    ]);
    write(root, "tests.json", &tests);
    let source = read(root, "book.json");
    let verified = ok(root, &["test"]);
    assert_eq!(verified["assertions"], 7);
    let result = ok(root, &["build"]);
    assert_eq!(result["sha256"], verified["sha256"]);
    assert_eq!(source, read(root, "book.json"));
    let package = read(root, BOOK);
    let questions = &package["book"]["questions"];
    assert!(
        questions
            .as_array()
            .unwrap()
            .iter()
            .all(|q| q.get("recipe").is_none())
    );
    assert_eq!(
        questions[1]["parts"],
        json!([{
            "kind":"select","label":"选择一项","reason":"先装入的先离开。","target":"fifo",
            "options":["先","后"],"answer":[0],"presentation":"compact","min":1,"max":1
        }])
    );
    assert_eq!(questions[2]["parts"][0]["label"], "哪一个在后面？");
    assert_eq!(questions[2]["parts"][0]["reason"], "这次选后。");
    assert_eq!(questions[3]["parts"][0]["max"], 3);
    assert_eq!(questions[4]["parts"][0]["kind"], "recall");
    assert_eq!(
        ok(root, &["inspect", "--package", BOOK])["sha256"],
        result["sha256"]
    );
}

#[test]
fn invalid_expansions_locate_the_original_token_and_reject_hybrid_forms() {
    let dir = demo();
    let root = dir.path();
    let recipe = json!({"kind":"single","options":["甲","乙"],"correct":0});
    add(root, vec![question("bad", json!({"recipe":recipe}))]);
    let source = read(root, "book.json");
    for (pointer, value, suffix) in [
        ("correct", json!(2), "correct"),
        ("options", json!(["甲", "甲\u{200b}"]), "options[1]"),
        ("presentation", json!("css"), "presentation"),
        ("kind", json!("plugin"), "kind"),
        ("onClick", json!("import('a')"), "onClick"),
        ("label", json!(" "), "label"),
    ] {
        let mut book = source.clone();
        book["questions"][1]["recipe"][pointer] = value.clone();
        write(root, "book.json", &book);
        let issue = fail(root, &["check"]);
        assert_eq!(issue["path"], format!("book.questions[1].recipe.{suffix}"));
        let raw = fs::read_to_string(root.join("book.json")).unwrap();
        let line = raw
            .lines()
            .nth(issue["line"].as_u64().unwrap() as usize - 1)
            .unwrap();
        let token: String = line
            .chars()
            .skip(issue["column"].as_u64().unwrap() as usize - 1)
            .collect();
        let found: Value = serde_json::from_str(token.trim_end_matches(',')).unwrap();
        assert_eq!(
            found,
            if pointer == "options" {
                value[1].clone()
            } else {
                value
            }
        );
    }
    for field in ["correct", "parts", "generator", "feedback", "targets"] {
        let mut book = source.clone();
        book["questions"][1][field] = json!(["fifo", "choose-victim"]);
        write(root, "book.json", &book);
        let issue = fail(root, &["build"]);
        assert_eq!(issue["code"], "INVALID_RECIPE");
        assert_eq!(issue["path"], format!("book.questions[1].{field}"));
        assert!(!root.join(BOOK).exists());
    }
}

#[test]
fn author_checks_project_answers_to_words_pairs_and_fault_positions() {
    let dir = demo();
    let root = dir.path();
    let parts = json!([
        part(
            json!({"kind":"text","accept":["FIFO","先进先出"],"foldCase":true}),
            "称呼"
        ),
        part(
            json!({"kind":"adjust","min":1,"max":5,"step":2,"answer":3}),
            "页框"
        ),
        part(json!({"kind":"number","answer":"10","base":2}), "换算"),
        part(
            json!({"kind":"order","options":["乙","甲"],"answer":[1,0]}),
            "排队"
        ),
        part(
            json!({"kind":"match","left":["装入","移出"],"right":["队首","队尾"],"answer":[1,0]}),
            "两端"
        ),
        part(
            json!({"kind":"assemble","options":["A","B"],"answer":[1,0,1]}),
            "组装"
        ),
        part(
            json!({"kind":"sequence","sequence":[1,2,3,1,4,1],"frames":3,"grader":"fifo-faults-v1"}),
            "标记缺页"
        )
    ]);
    add(root, vec![question("parts", json!({"parts":parts}))]);
    let answers = json!([
        ["FIFO", "先进先出"],
        3,
        "10",
        ["甲", "乙"],
        [["装入", "队尾"], ["移出", "队首"]],
        ["B", "A", "B"],
        [1, 2, 3, 5, 6]
    ]);
    let tests: Vec<_> = answers
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(i, item)| json!({"question":"parts","part":i,"expected":item}))
        .collect();
    write(root, "tests.json", &json!({"parts":tests}));
    assert_eq!(ok(root, &["build"])["assertions"], 7);
    let original = fs::read(root.join(BOOK)).unwrap();
    for i in 0..tests.len() {
        let mut bad = tests.clone();
        bad[i]["expected"] = json!([]);
        write(root, "tests.json", &json!({"parts":bad}));
        let issue = fail(root, &["build"]);
        assert_eq!(issue["code"], "TEST_FAILED");
        assert_eq!(issue["path"], format!("tests.parts[{i}].expected"));
        assert_eq!(fs::read(root.join(BOOK)).unwrap(), original);
    }
}

#[test]
fn generated_questions_require_seed_vectors_and_never_accept_placeholder_assertions() {
    let dir = demo();
    let root = dir.path();
    add(root, vec![split()]);
    let tests = json!({"generators":[
        {"question":"split","seed":0,"address":30941,"page":7,"offset":2269},
        {"question":"split","seed":42,"address":33075,"page":8,"offset":307},
        {"question":"split","seed":4294967295_u32,"address":30891,"page":7,"offset":2219}
    ]});
    write(root, "tests.json", &tests);
    assert_eq!(ok(root, &["test"])["assertions"], 3);
    assert_eq!(ok(root, &["build"])["assertions"], 3);
    let original = fs::read(root.join(BOOK)).unwrap();
    let doc = read(root, BOOK);
    let q = &doc["book"]["questions"][1];
    assert_eq!(q["parts"][0]["answer"], "0");
    assert_eq!(q["parts"][1]["answer"], "0");
    assert!(q["generator"].get("seed").is_none());
    assert!(q.get("address").is_none());
    let mut bad = tests.clone();
    bad["generators"][1]["offset"] = json!(308);
    write(root, "tests.json", &bad);
    assert_eq!(fail(root, &["build"])["path"], "tests.generators[1].offset");
    for bad in [
        json!({"parts":[{"question":"split","part":1,"expected":"0"}]}),
        json!({"parts":[{"question":"first-out","part":0,"expected":"0"}]}),
        json!({"generators":[{"question":"first-out","seed":0,"address":30941,"page":7,"offset":2269}]}),
        json!({"generators":[{"question":"split","seed":4294967296_u64,"address":30941,"page":7,"offset":2269}]}),
        json!({"generators":[{"question":"split","seed":0,"address":30941,"page":7,"offset":2269,"run":true}]}),
    ] {
        write(root, "tests.json", &bad);
        assert_eq!(fail(root, &["build"])["code"], "TEST_FAILED");
    }
    let mut book = read(root, "book.json");
    for answer in [Value::Null, json!("1"), json!(0)] {
        book["questions"][1]["parts"][0]["answer"] = answer;
        write(root, "book.json", &book);
        assert_eq!(
            fail(root, &["build"])["path"],
            "book.questions[1].parts[0].answer"
        );
    }
    assert_eq!(fs::read(root.join(BOOK)).unwrap(), original);
}

#[test]
fn coverage_separates_target_grades_from_recall_and_whole_question_results() {
    let dir = demo();
    let root = dir.path();
    let card = question(
        "recall",
        json!({"recipe":{"kind":"flashcard","reference":"队首","criteria":["按装入顺序"]}}),
    );
    add(root, vec![card]);
    let mut book = read(root, "book.json");
    book["questions"][0]["targets"] = json!(["fifo", "choose-victim"]);
    write(root, "book.json", &book);
    let result = ok(root, &["check"]);
    let concept = &result["concepts"][0];
    assert_eq!(concept["coverage"]["selfAssessed"], json!(["recall"]));
    assert_eq!(concept["coverage"]["overallOnly"], json!(["first-out"]));
    assert_eq!(
        concept["objectives"][0]["coverage"]["overallOnly"],
        json!(["first-out"])
    );
    let warnings = result["diagnostics"].as_array().unwrap();
    assert_eq!(warnings.len(), 2);
    assert!(warnings.iter().all(|w| w["code"] == "LIMITED_ASSESSMENT"));
    let text = plain(root, &["inspect"]);
    assert!(text.contains("仅整体判定  first-out") && text.contains("自评  recall"));
    let mut direct = question(
        "direct",
        json!({"recipe":{"kind":"single","options":["甲","乙"],"correct":0}}),
    );
    direct["targets"] = json!(["choose-victim"]);
    add(root, vec![direct]);
    assert_eq!(ok(root, &["check"])["diagnostics"], json!([]));
}

#[test]
fn malformed_assertions_name_the_exact_source_field() {
    let dir = demo();
    let root = dir.path();
    add(
        root,
        vec![
            split(),
            question(
                "card",
                json!({"recipe":{"kind":"flashcard","reference":"队首","criteria":["看装入顺序"]}}),
            ),
        ],
    );
    for (group, field, bad) in [
        ("parts", "part", json!(-1)),
        ("parts", "part", json!(0.0)),
        ("parts", "question", json!(false)),
        ("parts", "onSubmit", json!("script")),
        ("generators", "seed", json!(4294967296_u64)),
        ("generators", "seed", json!("-1")),
        ("generators", "page", json!("8")),
        ("generators", "address", json!(null)),
    ] {
        let mut test = if group == "parts" {
            json!({"question":"card","part":0,"expected":{"reference":"队首","criteria":["看装入顺序"]}})
        } else {
            json!({"question":"split","seed":42,"address":33075,"page":8,"offset":307})
        };
        test[field] = bad;
        write(root, "tests.json", &json!({(group):[test]}));
        let issue = fail(root, &["test"]);
        assert_eq!(issue["path"], format!("tests.{group}[0].{field}"));
        assert!(!issue["message"].as_str().unwrap().is_ascii());
        let lines = fs::read_to_string(root.join("tests.json")).unwrap();
        let line = lines
            .lines()
            .nth(issue["line"].as_u64().unwrap() as usize - 1)
            .unwrap();
        assert!(line.contains(&format!("{field:?}")), "{issue}");
    }
}

#[test]
fn invalid_generator_points_at_the_kind_before_derived_values() {
    let dir = demo();
    let mut q = split();
    q["generator"]["kind"] = json!("page-split-v2");
    add(dir.path(), vec![q]);
    let issue = fail(dir.path(), &["check"]);
    assert_eq!(issue["code"], "INVALID_GENERATOR");
    assert!(issue["path"].as_str().unwrap().ends_with(".generator.kind"));
}

#[test]
fn indented_module_declarations_are_not_silently_published_as_prose() {
    let dir = demo();
    let root = dir.path();
    let text = fs::read_to_string(root.join(LESSON)).unwrap();
    for line in [
        " import Test from './file.js'",
        "   export const result = 4",
        "示例\n  import './test.js'",
    ] {
        fs::write(root.join(LESSON), format!("{text}\n\n{line}\n")).unwrap();
        assert_eq!(fail(root, &["build"])["code"], "DYNAMIC_VALUE");
    }
    fs::write(
        root.join(LESSON),
        format!("{text}\n\n```js\n  import './file.js'\n```\n"),
    )
    .unwrap();
    ok(root, &["build"]);
}

#[test]
fn reports_reader_requirements_without_mutating_distribution_data() {
    let dir = demo();
    let root = dir.path();
    let old = ok(root, &["inspect"]);
    assert_eq!(old["requiredFeatures"], json!(["single-choice-v1"]));
    add(root, vec![split()]);
    let result = ok(root, &["build"]);
    assert_eq!(
        result["requiredFeatures"],
        json!([
            "generator:page-split-v1",
            "part:number",
            "parts-v1",
            "single-choice-v1",
            "timing:checkpoint"
        ])
    );
    let package = ok(root, &["inspect", "--package", BOOK]);
    assert_eq!(package["requiredFeatures"], result["requiredFeatures"]);
}

#[test]
fn fill_in_recipes_keep_standard_grading_fields_and_source_locations() {
    let dir = demo();
    let root = dir.path();
    add(
        root,
        vec![
            question(
                "word",
                json!({"recipe":{"kind":"text","accept":["FIFO","先进先出"],"foldCase":true}}),
            ),
            question(
                "count",
                json!({"recipe":{"kind":"number","answer":"48","unit":"支"}}),
            ),
        ],
    );
    ok(root, &["build"]);
    let package = read(root, BOOK);
    let q = &package["book"]["questions"];
    assert_eq!(q[1]["parts"][0]["target"], "fifo");
    assert_eq!(q[1]["parts"][0]["foldCase"], true);
    assert_eq!(q[2]["parts"][0]["answer"], "48");
    assert_eq!(q[2]["parts"][0]["unit"], "支");
    assert_eq!(q[2]["parts"][0]["reason"], q[2]["explanation"]);
    let mut source = read(root, "book.json");
    source["questions"][2]["recipe"]["answer"] = json!("abc");
    write(root, "book.json", &source);
    assert_eq!(
        fail(root, &["check"])["path"],
        "book.questions[2].recipe.answer"
    );
}

#[test]
fn generator_assertions_can_pin_teaching_roles_independently_of_arithmetic() {
    let dir = demo();
    let root = dir.path();
    add(root, vec![split()]);
    let mut checks = read(root, "tests.json");
    checks["generators"] = json!([{"question":"split","seed":42,"address":33075,"page":8,"offset":307,
        "bindings":{"page":{"label":"页号","target":"fifo"},"offset":{"label":"偏移","target":"fifo"}}}]);
    write(root, "tests.json", &checks);
    ok(root, &["test"]);
    let mut book = read(root, "book.json");
    book["questions"][1]["parts"]
        .as_array_mut()
        .unwrap()
        .reverse();
    write(root, "book.json", &book);
    for command in ["test", "build"] {
        let error = fail(root, &[command]);
        assert_eq!(error["path"], "tests.generators[0].bindings");
    }
    assert!(!root.join(BOOK).exists());
}

#[test]
fn warnings_use_author_tokens_and_cover_untested_generators() {
    let dir = demo();
    let root = dir.path();
    add(
        root,
        vec![
            split(),
            question(
                "word",
                json!({"recipe":{"kind":"text","accept":["FIFO","FIF\u{200b}O"]}}),
            ),
        ],
    );
    fs::remove_file(root.join("tests.json")).unwrap();
    for command in ["check", "test", "build"] {
        let result = ok(root, &[command]);
        let warnings = result["diagnostics"].as_array().unwrap();
        assert!(warnings.iter().any(|d| d["code"] == "UNCHECKED_BINDINGS"
            && d["message"].as_str().unwrap().contains("页号")));
        let item = warnings
            .iter()
            .find(|d| d["code"] == "INVISIBLE_ANSWER")
            .unwrap();
        assert_eq!(item["path"], "book.questions[2].recipe.accept[1]");
        let lines = fs::read_to_string(root.join("book.json")).unwrap();
        assert!(
            lines
                .lines()
                .nth(item["line"].as_u64().unwrap() as usize - 1)
                .unwrap()
                .contains('\u{200b}')
        );
    }
}

#[test]
fn visually_close_pairs_keep_their_identity_and_warn_the_writer() {
    let dir = demo();
    let root = dir.path();
    let parts = json!([part(
        json!({"kind":"match","left":["首行","次行"],"right":["2 格","2  格"],"answer":[0,1]}),
        "两行"
    )]);
    add(root, vec![question("pair", json!({"parts":parts}))]);
    let result = ok(root, &["check"]);
    let warning = result["diagnostics"]
        .as_array()
        .unwrap()
        .iter()
        .find(|d| d["code"] == "SIMILAR_PAIR_LABEL")
        .unwrap();
    assert!(
        warning["path"]
            .as_str()
            .unwrap()
            .ends_with("parts[0].right[1]")
    );
}
