use super::*;

fn exercises(root: &Path) {
    let parts = json!([
        part(
            json!({"kind":"classify","items":["南","东","西"],"categories":["终点","中途"],"answer":[0,1,0]}),
            "站点分类"
        ),
        part(
            json!({"kind":"place","slots":["起点","终点"],"items":["东","西","南"],"answer":[2,1]}),
            "填写行程"
        ),
        part(
            json!({"kind":"mark","segments":["下车","换车","下车","到家"],"answer":[2,0]}),
            "找下车记录"
        ),
        part(
            json!({"kind":"connect","nodes":["南","东","西"],"directed":true,"answer":[[0,1],[1,2]]}),
            "行车方向"
        ),
        part(
            json!({"kind":"connect","nodes":["南","东","西"],"directed":false,"answer":[[1,2],[0,1]]}),
            "相邻站点"
        )
    ]);
    add(root, vec![question("route", json!({"parts":parts}))]);
    write(
        root,
        "tests.json",
        &json!({"parts":[
            {"question":"route","part":0,"expected":[["南","终点"],["东","中途"],["西","终点"]]},
            {"question":"route","part":1,"expected":[["起点","南"],["终点","西"]]},
            {"question":"route","part":2,"expected":[[1,"下车"],[3,"下车"]]},
            {"question":"route","part":3,"expected":{"directed":true,"edges":[["东","西"],["南","东"]]}},
            {"question":"route","part":4,"expected":{"directed":false,"edges":[["东","南"],["西","东"]]}}
        ]}),
    );
}

#[test]
fn checks_each_visible_answer_and_reports_features_for_project_and_package() {
    let dir = demo();
    let root = dir.path();
    exercises(root);
    let features = json!([
        "part:classify",
        "part:connect",
        "part:mark",
        "part:place",
        "parts-v1",
        "single-choice-v1"
    ]);
    assert_eq!(ok(root, &["check"])["requiredFeatures"], features);
    let verified = ok(root, &["test"]);
    assert_eq!(verified["assertions"], 5);
    assert_eq!(ok(root, &["build"])["sha256"], verified["sha256"]);
    for report in [
        ok(root, &["inspect"]),
        ok(root, &["inspect", "--package", BOOK]),
    ] {
        assert_eq!(report["requiredFeatures"], features);
        assert_eq!(report["sha256"], verified["sha256"]);
        assert_eq!(report["diagnostics"], json!([]));
    }
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let tests = read(root, "tests.json");
    for (i, wrong) in [
        (0, json!([["南", "终点"], ["东", "中途"], ["西", "中途"]])),
        (1, json!([["终点", "南"], ["起点", "西"]])),
        (2, json!([[1, "下车"], [1, "下车"]])),
        (2, json!([[1, "下车"], [3, "换车"]])),
        (2, json!([[1, "下车"], [4, "下车"]])),
        (
            3,
            json!({"directed":true,"edges":[["东","西"],["东","南"]]}),
        ),
        (
            3,
            json!({"directed":false,"edges":[["东","西"],["南","东"]]}),
        ),
        (
            4,
            json!({"directed":false,"edges":[["南","东"],["东","南"]]}),
        ),
        (
            4,
            json!({"directed":false,"edges":[["南","东"],["东","西"]],"extra":true}),
        ),
        (
            4,
            json!({"directed":false,"edges":[["南","东"],["西","东",0]]}),
        ),
        (4, json!({"directed":false,"edges":null})),
    ] {
        let mut bad = tests.clone();
        bad["parts"][i]["expected"] = wrong;
        write(root, "tests.json", &bad);
        let issue = fail(root, &["build"]);
        assert_eq!(issue["code"], "TEST_FAILED");
        assert_eq!(issue["path"], format!("tests.parts[{i}].expected"));
        assert_eq!(bytes, fs::read(root.join(BOOK)).unwrap());
    }
}

#[test]
fn equivalent_marks_and_edges_count_once_after_checking_every_member() {
    let dir = demo();
    let root = dir.path();
    exercises(root);
    let mut tests = read(root, "tests.json");
    tests["parts"].as_array_mut().unwrap().extend([
        json!({"question":"route","part":2,"expected":[[3,"下车"],[1,"下车"]]}),
        json!({"question":"route","part":3,"expected":{"directed":true,"edges":[["南","东"],["东","西"]]}}),
        json!({"question":"route","part":4,"expected":{"directed":false,"edges":[["东","西"],["南","东"]]}}),
        json!({"question":"route","part":2,"target":"fifo","expected":[[3,"下车"],[1,"下车"]]}),
        json!({"question":"route","part":2,"label":"找下车记录","expected":[[1,"下车"],[3,"下车"]]}),
    ]);
    write(root, "tests.json", &tests);
    for command in ["test", "build"] {
        let report = ok(root, &[command]);
        assert_eq!(report["assertions"], 7);
        assert_eq!(report["assertionCoverage"]["checked"], 5);
        assert_eq!(report["assertionCoverage"]["duplicates"], 3);
        for i in 0..3 {
            let issue = &report["diagnostics"][i];
            assert_eq!(issue["code"], "DUPLICATE_ASSERTION");
            assert_eq!(issue["path"], format!("tests.parts[{}]", i + 5));
            assert!(
                issue["message"]
                    .as_str()
                    .unwrap()
                    .contains(&format!("tests.parts[{}]", i + 2))
            );
        }
    }
    let bytes = fs::read(root.join(BOOK)).unwrap();
    for (index, field, value) in [
        (5, "expected", json!([[3, "下车"], [3, "下车"]])),
        (
            6,
            "expected",
            json!({"directed":true,"edges":[["东","南"],["东","西"]]}),
        ),
        (
            7,
            "expected",
            json!({"directed":false,"edges":[["南","东"]]}),
        ),
        (5, "targte", json!("fifo")),
    ] {
        let mut bad = tests.clone();
        bad["parts"][index][field] = value;
        write(root, "tests.json", &bad);
        assert_eq!(
            fail(root, &["build"])["path"],
            format!("tests.parts[{index}].{field}")
        );
        assert_eq!(bytes, fs::read(root.join(BOOK)).unwrap());
    }
}

#[test]
fn author_reference_examples_run_in_the_minimal_observation_lesson() {
    let dir = tempdir().unwrap();
    let root = dir.path();
    ok(root, &["init", "notes", "--minimal"]);
    let mut book = read(root, "notes/book.json");
    let mut questions = vec![];
    let mut assertions = vec![];
    for kind in [
        "classify",
        "place",
        "mark",
        "connect",
        "recall",
        "reveal",
        "self-assess",
        "rubric",
    ] {
        let file = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../skills/authoring/references")
            .join(format!("{kind}.md"));
        let guide = fs::read_to_string(file).unwrap();
        let mut examples = guide.split("~~~json").skip(1).map(|block| {
            let source = block.split_once("~~~").unwrap().0;
            serde_json::from_str::<Value>(source).unwrap()
        });
        let q = examples.next().unwrap();
        assert_eq!(q["parts"][0]["kind"], kind);
        let test = examples.next().unwrap();
        assert_eq!(test["parts"][0]["question"], q["id"]);
        questions.push(q);
        assertions.push(test["parts"][0].clone());
    }
    book["questions"] = json!(questions);
    write(root, "notes/book.json", &book);
    write(root, "notes/tests.json", &json!({"parts":assertions}));
    assert_eq!(ok(root, &["test", "notes"])["assertions"], 8);
}

#[test]
fn diagnostics_locate_invalid_answers_in_source_and_distributed_json() {
    let dir = demo();
    let root = dir.path();
    exercises(root);
    ok(root, &["build"]);
    let source = read(root, "book.json");
    let package = read(root, BOOK);
    for (index, value, suffix) in [
        (0, json!([0, 2, 1]), "[1]"),
        (1, json!([2, 2]), "[1]"),
        (2, json!([0, 0]), "[1]"),
        (3, json!([[0, 1], [2, 3]]), "[1][1]"),
        (4, json!([[0, 1], [1, 0]]), "[1]"),
    ] {
        let mut bad = source.clone();
        bad["questions"][1]["parts"][index]["answer"] = value;
        write(root, "book.json", &bad);
        let mut distributed = package.clone();
        distributed["book"]["questions"] = bad["questions"].clone();
        write(root, "bad.lectio", &distributed);
        for issue in [
            fail(root, &["check"]),
            fail(root, &["inspect", "--package", "bad.lectio"]),
        ] {
            assert_eq!(
                issue["path"],
                format!("book.questions[1].parts[{index}].answer{suffix}")
            );
            assert!(issue["line"].as_u64().unwrap() > 1);
            assert!(issue["column"].as_u64().unwrap() > 1);
        }
    }
}
