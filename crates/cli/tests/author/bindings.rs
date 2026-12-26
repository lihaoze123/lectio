use super::*;

pub(super) fn course() -> TempDir {
    let d = tempdir().unwrap();
    let base = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/courses/fifo-pair");
    fs::create_dir(d.path().join("lectures")).unwrap();
    for file in [
        "manifest.json",
        "book.json",
        "lectures/pair.mdx",
        "tests.json",
    ] {
        fs::copy(base.join(file), d.path().join(file)).unwrap();
    }
    d
}

#[test]
fn paired_course_builds_and_tests_real_captures_instead_of_placeholders() {
    let d = course();
    let root = d.path();
    assert_eq!(ok(root, &["test"])["assertions"], 6);
    let built = ok(root, &["build", "-o", "paired.lectio"]);
    let report = ok(root, &["inspect", "--package", "paired.lectio"]);
    assert_eq!(report["sha256"], built["sha256"]);
    for feature in ["trace-bind-v1", "capture:fifo-victim-v1"] {
        assert!(
            report["requiredFeatures"]
                .as_array()
                .unwrap()
                .contains(&json!(feature))
        );
    }
    let sections = &report["lectures"][0]["sections"];
    assert_eq!(sections[0]["activities"][1]["capture"]["trace"], "original");
    assert_eq!(
        sections[1]["activities"][0]["bind"]["frames"]["trace"],
        "original"
    );
    let p = read(root, "paired.lectio");
    let block = &p["book"]["lectures"][0]["sections"][1]["blocks"][1];
    assert_eq!(
        block["bind"]["step"],
        json!({"trace":"original","field":"step"})
    );
    let q = &p["book"]["questions"][0];
    assert_eq!(q["parts"][0]["answer"], "0");
    assert!(q.get("captured").is_none());
    let mut tests = read(root, "tests.json");
    tests["captures"][0]["victim"] = json!(2);
    write(root, "tests.json", &tests);
    assert_eq!(fail(root, &["test"])["path"], "tests.captures[0]");
    assert_eq!(
        fail(root, &["build", "-o", "wrong.lectio"])["path"],
        "tests.captures[0]"
    );
    assert!(!root.join("wrong.lectio").exists());
    write(
        root,
        "tests.json",
        &json!({"parts":[{"question":"first","part":0,"expected":"0"}]}),
    );
    assert_eq!(fail(root, &["test"])["path"], "tests.parts[0].question");
}

#[test]
fn capture_assignments_are_optional_and_verify_the_expanded_input() {
    let d = course();
    let root = d.path();
    let mut book = read(root, "book.json");
    book["concepts"][0]["objectives"] = json!(["other"]);
    write(root, "book.json", &book);
    let original = ok(root, &["build", "-o", BOOK]);
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let mut tests = read(root, "tests.json");
    tests["captures"][0]["target"] = json!("fifo");
    tests["captures"][1]["label"] = json!("填换出的页号");
    tests["captures"][2]["target"] = json!("fifo");
    tests["captures"][2]["label"] = json!("填第二组换出的页号");
    write(root, "tests.json", &tests);
    for args in [&["test"][..], &["build", "-o", BOOK]] {
        let report = ok(root, args);
        assert_eq!(report["assertions"], 6);
        assert_eq!(report["assertionCoverage"], original["assertionCoverage"]);
        assert_eq!(report["sha256"], original["sha256"]);
    }
    for (field, index, pointer, replacement) in [
        ("target", 0, "/questions/0/targets/0", "other"),
        ("label", 1, "/questions/0/recipe/label", "换入哪一页"),
    ] {
        let mut changed = book.clone();
        *changed.pointer_mut(pointer).unwrap() = json!(replacement);
        write(root, "book.json", &changed);
        ok(root, &["check"]);
        for args in [&["test"][..], &["build", "-o", BOOK]] {
            let issue = fail(root, args);
            assert_eq!(issue["code"], "TEST_FAILED");
            assert_eq!(issue["path"], format!("tests.captures[{index}].{field}"));
            assert!(issue["file"].as_str().unwrap().ends_with("tests.json"));
            let source = fs::read_to_string(root.join("tests.json")).unwrap();
            let line = source
                .lines()
                .nth(issue["line"].as_u64().unwrap() as usize - 1)
                .unwrap();
            let token = line
                .chars()
                .skip(issue["column"].as_u64().unwrap() as usize - 1)
                .collect::<String>();
            assert_eq!(
                token.trim_end_matches(','),
                tests["captures"][index][field].to_string()
            );
            assert!(issue["message"].as_str().unwrap().contains(replacement));
            assert_eq!(fs::read(root.join(BOOK)).unwrap(), bytes);
        }
    }
    write(root, "book.json", &book);
    for field in ["target", "label"] {
        let mut invalid = tests.clone();
        invalid["captures"][2][field] = Value::Null;
        write(root, "tests.json", &invalid);
        assert_eq!(
            fail(root, &["test"])["path"],
            format!("tests.captures[2].{field}")
        );
    }
}

#[test]
fn both_frame_counts_need_checks_but_are_one_question_for_mastery() {
    let d = course();
    let root = d.path();
    let mut book = read(root, "book.json");
    book["questions"].as_array_mut().unwrap().pop();
    book["plans"] = json!([]);
    write(root, "book.json", &book);
    let mut tests = read(root, "tests.json");
    tests["parts"] = json!([]);
    write(root, "tests.json", &tests);
    let report = ok(root, &["test"]);
    assert_eq!(report["assertions"], 5);
    assert_eq!(
        report["assertionCoverage"],
        json!({"checked":4,"total":4,"duplicates":0,"unchecked":[]})
    );
    assert_eq!(report["concepts"][0]["hasDistinctProblems"], false);
    assert_eq!(
        report["concepts"][0]["coverage"]["objectiveQuestions"],
        json!(["first"])
    );
    assert_eq!(report["info"][0]["code"], "SINGLE_FIXED_QUESTION");
    tests["captures"][1] = tests["captures"][0].clone();
    write(root, "tests.json", &tests);
    let report = ok(root, &["test"]);
    assert_eq!(report["assertions"], 4);
    assert_eq!(
        report["assertionCoverage"]["unchecked"],
        json!([{"question":"first","group":"captures","frames":4}])
    );
    assert_eq!(report["diagnostics"][0]["path"], "tests.captures[1]");
}

#[test]
fn binding_errors_point_to_the_actual_source() {
    let d = course();
    let root = d.path();
    let path = root.join("lectures/pair.mdx");
    let source = fs::read_to_string(&path).unwrap();
    fs::write(
        &path,
        source.replace(r#""step":"original""#, r#""step":"missing""#),
    )
    .unwrap();
    let issue = fail(root, &["check"]);
    assert!(
        issue["file"]
            .as_str()
            .unwrap()
            .ends_with("lectures/pair.mdx")
    );
    assert_eq!(issue["code"], "INVALID_PACKAGE");
    assert!(issue["line"].as_u64().is_some_and(|line| {
        source
            .lines()
            .nth(line as usize - 1)
            .unwrap()
            .contains("bind=")
    }));
    fs::write(&path, source).unwrap();
    let mut b = read(root, "book.json");
    b["questions"][0]["capture"]["at"] = json!(4);
    write(root, "book.json", &b);
    let issue = fail(root, &["check"]);
    assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
    assert_eq!(issue["path"], "book.questions[0].capture.at");
}

#[test]
fn invalid_capture_is_diagnosed_before_an_omitted_numeric_answer() {
    let d = course();
    let root = d.path();
    let mut book = read(root, "book.json");
    let spec = book["questions"][0]["capture"].clone();
    for (invalid, field) in [
        (Value::Null, "capture"),
        (json!({}), "capture.kind"),
        (
            json!({"kind":"fifo-victim-v2","trace":"original","at":6}),
            "capture.kind",
        ),
        (json!({"kind":"fifo-victim-v1","at":6}), "capture.trace"),
        (
            json!({"kind":"fifo-victim-v1","trace":"original"}),
            "capture.at",
        ),
    ] {
        book["questions"][0]["capture"] = invalid;
        write(root, "book.json", &book);
        let issue = fail(root, &["check"]);
        assert_eq!(issue["path"], format!("book.questions[0].{field}"));
        assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
        if book["questions"][0]["capture"]["kind"] == "fifo-victim-v2" {
            assert!(
                issue["message"]
                    .as_str()
                    .unwrap()
                    .contains("fifo-victim-v1")
            );
            let text = fs::read_to_string(root.join("book.json")).unwrap();
            let line = issue["line"].as_u64().unwrap() as usize;
            assert!(
                text.lines()
                    .nth(line - 1)
                    .unwrap()
                    .contains("fifo-victim-v2")
            );
        }
    }
    book["questions"][0]
        .as_object_mut()
        .unwrap()
        .remove("capture");
    write(root, "book.json", &book);
    assert_eq!(
        fail(root, &["check"])["path"],
        "book.questions[0].recipe.answer"
    );
    book["questions"][0]["capture"] = spec;
    for wrong in [Value::Null, json!("5")] {
        book["questions"][0]["recipe"]["answer"] = wrong;
        write(root, "book.json", &book);
        assert_eq!(
            fail(root, &["check"])["path"],
            "book.questions[0].recipe.answer"
        );
    }
}
