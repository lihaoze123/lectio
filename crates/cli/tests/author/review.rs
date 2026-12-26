use super::*;

fn sample() -> TempDir {
    let dir = tempdir().unwrap();
    let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/courses/field-notes");
    fs::create_dir(dir.path().join("lectures")).unwrap();
    for name in [
        "manifest.json",
        "book.json",
        "tests.json",
        "lectures/listen.mdx",
        "lectures/edit.mdx",
    ] {
        fs::copy(source.join(name), dir.path().join(name)).unwrap();
    }
    dir
}

#[test]
fn ratings_and_unscored_work_do_not_cover_objective_assessments() {
    let dir = sample();
    let root = dir.path();
    let checked = ok(root, &["check"]);
    let built = ok(root, &["build", "-o", BOOK]);
    assert_eq!(built["assertions"], 8);
    let package = ok(root, &["inspect", "--package", BOOK]);
    let report = plain(root, &["inspect"]);
    assert!(report.contains("仅对照  bridge-memory、arcade-memory"));
    assert!(report.contains("自评  corner-confidence、courtyard-confidence"));
    for r in [checked, built, package] {
        assert_eq!(
            r["requiredFeatures"],
            json!([
                "part:recall",
                "part:reveal",
                "part:rubric",
                "part:self-assess",
                "parts-v1",
                "recall-only-v1"
            ])
        );
        let warnings = r["diagnostics"].as_array().unwrap();
        assert_eq!(warnings.len(), 4);
        assert!(warnings.iter().all(|w| w["code"] == "LIMITED_ASSESSMENT"));
        for (i, (inline, standalone)) in [
            ("bridge-memory", "arcade-memory"),
            ("clock-window", "market-window"),
            ("corner-confidence", "courtyard-confidence"),
            ("steps-edit", "ferry-edit"),
        ]
        .into_iter()
        .enumerate()
        {
            let coverage = &r["concepts"][i]["coverage"];
            assert_eq!(coverage["standalone"], json!([standalone]));
            assert_eq!(coverage["assessedInline"], json!([inline]));
            let (present, absent) = if i == 2 {
                ("selfAssessed", "reviewOnly")
            } else {
                ("reviewOnly", "selfAssessed")
            };
            assert_eq!(coverage[present], json!([inline, standalone]));
            assert!(coverage.get(absent).is_none());
        }
    }
}

#[test]
fn rubric_exclusive_actions_are_not_ordinary_criteria() {
    let dir = sample();
    let root = dir.path();
    let mut book = read(root, "book.json");
    let mut tests = read(root, "tests.json");
    for label in [
        "这些要点暂时都没做到",
        " 都\u{200b}没 做到。",
        "清空勾选并记为都未做到",
        "以上皆非",
    ] {
        book["questions"][3]["parts"][0]["criteria"][1] = json!(label);
        tests["parts"][3]["expected"]["criteria"][1] = json!(label);
        write(root, "book.json", &book);
        write(root, "tests.json", &tests);
        let report = ok(root, &["check"]);
        let issue = report["diagnostics"]
            .as_array()
            .unwrap()
            .iter()
            .find(|d| d["code"] == "RUBRIC_OPTION_CONFLICT")
            .unwrap();
        assert_eq!(issue["path"], "book.questions[3].parts[0].criteria[1]");
        assert_eq!(issue["severity"], "warning");
    }
    // A warning must not strand existing books or rewrite their answers.
    ok(root, &["build", "-o", BOOK]);
    assert_eq!(
        read(root, BOOK)["book"]["questions"][3]["parts"][0]["criteria"][1],
        "以上皆非"
    );
}

#[test]
fn assertions_pin_the_activity_even_when_the_same_reference_is_reused() {
    let dir = sample();
    let root = dir.path();
    let tests = read(root, "tests.json");
    for (i, field, value) in [
        (0, "kind", json!("reveal")),
        (1, "reference", json!("另一个版本")),
        (2, "labels", json!(["低", "中", "高"])),
        (3, "criteria", json!(["足够好"])),
        (6, "labels", Value::Null),
        (6, "answer", json!(2)),
        (7, "score", json!(6)),
    ] {
        let mut bad = tests.clone();
        bad["parts"][i]["expected"][field] = value;
        write(root, "tests.json", &bad);
        let issue = fail(root, &["test"]);
        assert_eq!(issue["code"], "TEST_FAILED");
        assert_eq!(issue["path"], format!("tests.parts[{i}].expected"));
        assert!(issue["message"].as_str().unwrap().contains("材料"));
    }
    write(root, "tests.json", &tests);
    let mut source = read(root, "book.json");
    source["questions"][2]["parts"][0]["labels"] = json!(["还没", "会一些", "还没\u{200b}"]);
    write(root, "book.json", &source);
    let error = fail(root, &["check"]);
    assert_eq!(error["path"], "book.questions[2].parts[0].labels[2]");
    assert!(error["line"].as_u64().unwrap() > 1);
}

#[test]
fn flashcards_still_require_criteria_and_keep_the_legacy_assertion_and_feature_set() {
    let dir = demo();
    let root = dir.path();
    add(
        root,
        vec![question(
            "card",
            json!({"recipe":{"kind":"flashcard","reference":"命中"}}),
        )],
    );
    let error = fail(root, &["check"]);
    assert_eq!(error["path"], "book.questions[1].recipe.criteria");
    let mut book = read(root, "book.json");
    book["questions"][1]["recipe"]["criteria"] = json!(["命中不改变顺序"]);
    write(root, "book.json", &book);
    write(
        root,
        "tests.json",
        &json!({"parts":[{
            "question":"card","part":0,"expected":{"reference":"命中","criteria":["命中不改变顺序"]}
        }]}),
    );
    let report = ok(root, &["build"]);
    assert_eq!(report["assertions"], 1);
    assert_eq!(
        report["requiredFeatures"],
        json!(["part:recall", "parts-v1", "single-choice-v1"])
    );
    let coverage = &report["concepts"][0]["coverage"];
    assert_eq!(coverage["selfAssessed"], json!(["card"]));
    assert!(coverage.get("reviewOnly").is_none());
    assert_eq!(
        read(root, BOOK)["book"]["questions"][1]["parts"][0]["criteria"],
        json!(["命中不改变顺序"])
    );
}
