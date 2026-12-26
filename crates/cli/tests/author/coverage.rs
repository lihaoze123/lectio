use super::*;

#[test]
fn init_points_both_templates_to_live_preview_before_building() {
    let d = tempdir().unwrap();
    for args in [&["init", "demo"][..], &["init", "notes", "--minimal"]] {
        let text = plain(d.path(), args);
        assert!(text.find("lectio dev").unwrap() < text.find("lectio build").unwrap());
        assert!(text.contains("保存"));
    }
}

#[test]
fn one_fixed_question_is_visible_even_when_shared_across_multiple_entries() {
    let d = demo();
    let root = d.path();
    let path = root.join(LESSON);
    fs::write(
        &path,
        fs::read_to_string(&path)
            .unwrap()
            .replace("record={false}", "record={true}"),
    )
    .unwrap();
    let mut book = read(root, "book.json");
    book["plans"]
        .as_array_mut()
        .unwrap()
        .push(json!({"id":"another","title":"重复练习","questions":["first-out"]}));
    write(root, "book.json", &book);
    for args in [
        &["check"][..],
        &["test"],
        &["build"],
        &["inspect", "--package", BOOK],
    ] {
        let report = ok(root, args);
        assert_eq!(report["diagnostics"], json!([]));
        let concept = &report["concepts"][0];
        assert_eq!(
            concept["coverage"]["objectiveQuestions"],
            json!(["first-out"])
        );
        assert_eq!(concept["coverage"]["generatedQuestions"], json!([]));
        assert_eq!(concept["hasDistinctProblems"], false);
        let note = &report["info"][0];
        assert_eq!(note["code"], "SINGLE_FIXED_QUESTION");
        assert_eq!(note["path"], "book.concepts[0].id");
        assert!(note["message"].as_str().unwrap().contains("first-out"));
    }
    assert!(plain(root, &["check"]).contains("已掌握"));
    // A second objective can supply the second question for the same concept.
    book["concepts"][0]["objectives"] = json!(["choose-victim", "name"]);
    book["questions"].as_array_mut().unwrap().push(question(
        "term",
        json!({
            "targets":["name"],"recipe":{"kind":"text","accept":["FIFO"]}
        }),
    ));
    write(root, "book.json", &book);
    let report = ok(root, &["check"]);
    assert_eq!(report["concepts"][0]["hasDistinctProblems"], true);
    assert_eq!(report["info"], json!([]));
}

#[test]
fn different_generated_addresses_can_supply_two_problems_but_a_prediction_cannot() {
    let d = demo();
    let root = d.path();
    let mut book = read(root, "book.json");
    book["questions"][0]["scope"] = json!("inline");
    book["plans"] = json!([]);
    let mut generator = split();
    generator["targets"] = json!(["choose-victim"]);
    for part in generator["parts"].as_array_mut().unwrap() {
        part["target"] = json!("choose-victim");
    }
    book["questions"].as_array_mut().unwrap().push(generator);
    write(root, "book.json", &book);
    let mut tests = read(root, "tests.json");
    tests["generators"] = json!([
        {"question":"split","seed":0,"address":30941,"page":7,"offset":2269},
        {"question":"split","seed":42,"address":33075,"page":8,"offset":307}
    ]);
    write(root, "tests.json", &tests);
    let report = ok(root, &["test"]);
    assert_eq!(report["assertions"], 5);
    assert_eq!(
        report["assertionCoverage"],
        json!({"checked":2,"total":2,"duplicates":0,"unchecked":[]})
    );
    let concept = &report["concepts"][0];
    assert_eq!(concept["coverage"]["objectiveQuestions"], json!(["split"]));
    assert_eq!(concept["coverage"]["generatedQuestions"], json!(["split"]));
    assert_eq!(concept["hasDistinctProblems"], true);
    assert_eq!(report["info"], json!([]));
}

#[test]
fn only_reserved_exam_items_leave_the_practice_pool_and_they_still_assess() {
    let d = demo();
    let root = d.path();
    let path = root.join(LESSON);
    let text = fs::read_to_string(&path).unwrap();
    fs::write(path, text.split_once("<Activity").unwrap().0).unwrap();
    let mut book = read(root, "book.json");
    book["plans"][0]["mode"] = json!("exam");
    book["plans"][0]["reserve"] = json!(true);
    write(root, "book.json", &book);
    for args in [&["check"][..], &["build"], &["inspect", "--package", BOOK]] {
        let report = ok(root, args);
        assert_eq!(report["counts"]["standalone"], 1);
        assert_eq!(report["counts"]["practicePool"], 0);
        assert_eq!(report["counts"]["reservedExam"], 1);
        let concept = &report["concepts"][0];
        for c in [concept, &concept["objectives"][0]] {
            assert_eq!(c["coverage"]["practicePool"], json!([]));
            for key in ["standalone", "reservedExam", "objectiveQuestions"] {
                assert_eq!(c["coverage"][key], json!(["first-out"]));
            }
        }
        assert_eq!(report["diagnostics"], json!([]));
    }
    let text = plain(root, &["inspect", BOOK]);
    assert!(text.contains("日常可抽题 无，考试专用题 first-out"));
    assert!(text.contains("考试（保留专用题）"));
    book["plans"][0]["reserve"] = json!(false);
    write(root, "book.json", &book);
    let report = ok(root, &["inspect"]);
    assert_eq!(report["counts"]["practicePool"], 1);
    assert_eq!(report["counts"]["reservedExam"], 0);
}

fn steps() -> Value {
    question(
        "steps",
        json!({"targets":["fifo","choose-victim"],"parts":[
            {"kind":"number","label":"页框数","target":"fifo","answer":"3","reason":"共有三个位置。"},
            {"kind":"number","label":"换出页","target":"choose-victim","answer":"2","reason":"队首页是 2。"}
        ]}),
    )
}

#[test]
fn tests_and_distributed_inspection_pin_actual_assignments() {
    let d = demo();
    let root = d.path();
    add(root, vec![steps()]);
    let tests = json!({
        "answers":[{"question":"first-out","targets":["choose-victim"],"expected":"页面 2"}],
        "parts":[
            {"question":"steps","part":0,"target":"fifo","label":"页框数","expected":"3"},
            {"question":"steps","part":1,"target":"choose-victim","label":"换出页","expected":"2"}
        ]
    });
    write(root, "tests.json", &tests);
    assert_eq!(ok(root, &["build"])["assertions"], 3);
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let package = ok(root, &["inspect", "--package", BOOK]);
    let bindings = &package["questionBindings"];
    assert_eq!(
        bindings[1]["parts"][1],
        json!({"part":1,"kind":"number","label":"换出页","target":"choose-victim","base":10,"tolerance":"0"})
    );
    assert!(
        plain(root, &["inspect", BOOK]).contains("第 2 项  number「换出页」→ 目标 choose-victim")
    );
    let original = read(root, "book.json");
    for (field, path) in [
        ("target", "tests.parts[0].target"),
        ("label", "tests.parts[0].label"),
        ("targets", "tests.answers[0].targets"),
    ] {
        let mut book = original.clone();
        if field == "targets" {
            book["questions"][0][field] = json!(["fifo"]);
        } else {
            for i in [0, 1] {
                book["questions"][1]["parts"][i][field] =
                    original["questions"][1]["parts"][1 - i][field].clone();
            }
        }
        write(root, "book.json", &book);
        assert_ne!(&ok(root, &["inspect"])["questionBindings"], bindings);
        for command in ["test", "build"] {
            let issue = fail(root, &[command]);
            assert_eq!(issue["code"], "TEST_FAILED");
            assert_eq!(issue["path"], path);
            assert!(issue["file"].as_str().unwrap().ends_with("tests.json"));
            assert!(issue["line"].as_u64().unwrap() > 1);
            assert_eq!(fs::read(root.join(BOOK)).unwrap(), bytes);
        }
    }
}

#[test]
fn duplicate_checks_cannot_hide_an_untested_answer_or_part() {
    let d = demo();
    let root = d.path();
    let mut extra = read(root, "book.json")["questions"][0].clone();
    extra["id"] = json!("extra");
    add(root, vec![extra, steps()]);
    let answer = json!({"question":"first-out","expected":"页面 2"});
    let step = json!({"question":"steps","part":0,"expected":"3"});
    write(
        root,
        "tests.json",
        &json!({"answers":[answer,answer],"parts":[step,step]}),
    );
    for cmd in ["test", "build"] {
        let report = ok(root, &[cmd]);
        assert_eq!(report["assertions"], 2);
        assert_eq!(
            report["assertionCoverage"],
            json!({
                "checked":2,"total":4,"duplicates":2,"unchecked":[
                    {"group":"answers","question":"extra"},
                    {"group":"parts","question":"steps","part":1,"target":"choose-victim","label":"换出页"}
                ]
            })
        );
        for (i, group) in ["answers", "parts"].iter().enumerate() {
            let issue = &report["diagnostics"][i];
            assert_eq!(issue["code"], "DUPLICATE_ASSERTION");
            assert_eq!(issue["severity"], "warning");
            assert_eq!(issue["path"], format!("tests.{group}[1]"));
            assert!(
                issue["message"]
                    .as_str()
                    .unwrap()
                    .contains(&format!("tests.{group}[0]"))
            );
        }
        let text = plain(root, &[cmd]);
        assert!(text.contains("尚未断言 extra"));
        assert!(text.contains("尚未断言 steps 第 2 项"));
    }
}

#[test]
fn plans_cannot_trigger_missed_from_self_ratings_or_unscored_work() {
    let d = demo();
    let root = d.path();
    let mut book = read(root, "book.json");
    for id in ["first", "end", "variant"] {
        let mut q = book["questions"][0].clone();
        q["id"] = json!(id);
        book["questions"].as_array_mut().unwrap().push(q);
    }
    book["plans"][0]["questions"] = json!(["first", "first-out", "end"]);
    book["plans"][0]["review"] = json!({"missed":"first","variant":"variant"});
    write(root, "book.json", &book);
    assert_eq!(ok(root, &["check"])["diagnostics"], json!([]));
    for raw in [
        json!({"kind":"reveal","reference":"从队首移除。"}),
        json!({"kind":"recall","reference":"队首"}),
        json!({"kind":"recall","reference":"队首","criteria":["找出最早装入页"]}),
        json!({"kind":"self-assess"}),
        json!({"kind":"rubric","criteria":["核对最早装入的页"]}),
    ] {
        let mut item = part(raw, "先回忆一下");
        item["target"] = json!("choose-victim");
        book["questions"][1] =
            question("first", json!({"targets":["choose-victim"],"parts":[item]}));
        write(root, "book.json", &book);
        for args in [&["check"][..], &["build"], &["inspect", "--package", BOOK]] {
            let report = ok(root, args);
            let issue = &report["diagnostics"][0];
            assert_eq!(issue["code"], "INACTIVE_REVIEW");
            assert_eq!(issue["path"], "book.plans[0].review.missed");
            assert_eq!(issue["severity"], "warning");
            assert!(
                issue["message"]
                    .as_str()
                    .unwrap()
                    .contains("无法触发错题巩固")
            );
        }
    }
}

#[test]
fn positional_test_cases_never_pass_or_break_machine_readable_errors() {
    let d = demo();
    let root = d.path();
    ok(root, &["build"]);
    let original = fs::read(root.join(BOOK)).unwrap();
    for (key, value) in [
        ("answers", json!(["first-out", "页面 2"])),
        (
            "captures",
            json!(["first-out", "fifo", 3, 3, [1, 2, 3], 4, 1]),
        ),
        ("traces", json!(["queue", "fifo", 3, 3, [1, 2, 3], 3])),
        ("parts", json!(["first-out", 0, 1])),
        ("generators", json!(["address", 7, 8, 9, 10])),
    ] {
        for unexpected in [value, Value::Null, json!(false)] {
            write(root, "tests.json", &json!({(key):[unexpected]}));
            for command in ["test", "build"] {
                let issue = fail(root, &[command]);
                assert_eq!(issue["code"], "TEST_FAILED");
                assert_eq!(issue["path"], format!("tests.{key}[0]"));
                assert!(issue["message"].as_str().unwrap().contains("具名字段"));
                assert_eq!(fs::read(root.join(BOOK)).unwrap(), original);
            }
        }
    }
}
