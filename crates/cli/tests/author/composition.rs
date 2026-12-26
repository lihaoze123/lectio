use super::*;

fn source(root: &Path) -> Value {
    let mut book = read(root, "book.json");
    book["objects"] = json!([{"id":"walk","kind":"steps","title":"访问顺序","entries":[
        {"id":"first","text":"访问 1"},{"id":"next","text":"访问 3"},{"id":"again","text":"访问 1"}
    ]}]);
    let parts = [
        json!({"kind":"mark","answer":["again"]}),
        json!({"kind":"select","answer":["first"],"min":1,"max":1}),
        json!({"kind":"order","answer":["next","first","again"]}),
        json!({"kind":"assemble","answer":["again","again","first"]}),
    ]
    .into_iter()
    .map(|mut p| {
        p["object"] = json!("walk");
        part(p, "读页号")
    })
    .collect::<Vec<_>>();
    let q = question("walk", json!({"parts":parts}));
    book["questions"].as_array_mut().unwrap().push(q);
    book
}

#[test]
fn author_ids_follow_reordering_and_remain_testable_when_the_text_is_identical() {
    let dir = demo();
    let root = dir.path();
    let mut book = source(root);
    let mut tests = read(root, "tests.json");
    tests["parts"] = json!([
        {"question":"walk","part":0,"expected":[["again","访问 1"]]},
        {"question":"walk","part":1,"expected":[["first","访问 1"]]},
        {"question":"walk","part":2,"expected":[["next","访问 3"],["first","访问 1"],["again","访问 1"]]},
        {"question":"walk","part":3,"expected":[["again","访问 1"],["again","访问 1"],["first","访问 1"]]}
    ]);
    write(root, "tests.json", &tests);
    for (first, again) in [(0, 2), (2, 0)] {
        write(root, "book.json", &book);
        ok(root, &["test"]);
        ok(root, &["build"]);
        let package = read(root, BOOK);
        assert!(package["book"].get("objects").is_none());
        let parts = &package["book"]["questions"][1]["parts"];
        for (i, expected) in [
            json!([again]),
            json!([first]),
            json!([1, first, again]),
            json!([again, again, first]),
        ]
        .iter()
        .enumerate()
        {
            assert_eq!(parts[i]["display"], book["objects"][0]);
            assert!(parts[i].get("object").is_none());
            assert_eq!(parts[i]["answer"], *expected);
        }
        assert!(
            ok(root, &["inspect", "--package", BOOK])["requiredFeatures"]
                .as_array()
                .unwrap()
                .contains(&json!("display-v1"))
        );
        book["objects"][0]["entries"]
            .as_array_mut()
            .unwrap()
            .swap(0, 2);
    }
    tests["parts"][0]["expected"][0][0] = json!("first");
    write(root, "tests.json", &tests);
    assert_eq!(fail(root, &["test"])["code"], "TEST_FAILED");
}

#[test]
fn only_unordered_object_answers_can_be_permuted_in_duplicate_assertions() {
    let dir = demo();
    let root = dir.path();
    let mut book = source(root);
    let parts = &mut book["questions"][1]["parts"];
    parts[0]["answer"] = json!(["first", "again"]);
    parts[1]["max"] = json!(2);
    parts[1]["answer"] = json!(["first", "again"]);
    write(root, "book.json", &book);
    let mut tests = json!({"parts":[
        {"question":"walk","part":0,"expected":[["first","访问 1"],["again","访问 1"]]},
        {"question":"walk","part":1,"expected":[["first","访问 1"],["again","访问 1"]]},
        {"question":"walk","part":2,"expected":[["next","访问 3"],["first","访问 1"],["again","访问 1"]]},
        {"question":"walk","part":3,"expected":[["again","访问 1"],["again","访问 1"],["first","访问 1"]]}
    ]});
    for index in 0..2 {
        let mut copy = tests["parts"][index].clone();
        copy["expected"].as_array_mut().unwrap().reverse();
        tests["parts"].as_array_mut().unwrap().push(copy.clone());
        copy["object"] = json!("walk");
        tests["parts"].as_array_mut().unwrap().push(copy.clone());
        copy["entryOrder"] = json!(["first", "next", "again"]);
        tests["parts"].as_array_mut().unwrap().push(copy);
    }
    write(root, "tests.json", &tests);
    let report = ok(root, &["test"]);
    assert_eq!(report["assertions"], 8);
    assert_eq!(report["assertionCoverage"]["checked"], 4);
    assert_eq!(report["assertionCoverage"]["duplicates"], 2);
    for index in 2..4 {
        let mut bad = tests.clone();
        let mut copy = bad["parts"][index].clone();
        copy["expected"].as_array_mut().unwrap().reverse();
        bad["parts"].as_array_mut().unwrap().push(copy);
        write(root, "tests.json", &bad);
        assert_eq!(fail(root, &["test"])["path"], "tests.parts[10].expected");
    }
}

#[test]
fn object_assertions_and_inspect_distinguish_grids_with_identical_cells() {
    let dir = demo();
    let root = dir.path();
    let mut book = source(root);
    let grid = |id: &str, title: &str| {
        json!({
            "id":id,"title":title,"kind":"grid","rows":["页 1","页 2"],"columns":["甲","乙"],
            "entries":[{"id":"a","text":"只读"},{"id":"b","text":"只读"},
                       {"id":"c","text":"只读"},{"id":"d","text":"只读"}]
        })
    };
    book["objects"] = json!([grid("before", "调整前"), grid("after", "调整后")]);
    book["questions"][1]["parts"] = json!([
        part(
            json!({"kind":"select","object":"before","answer":["a"],"min":1,"max":1}),
            "查原权限"
        ),
        part(
            json!({"kind":"mark","object":"after","answer":["d"]}),
            "标出新权限"
        )
    ]);
    write(root, "book.json", &book);
    let tests = json!({"parts":[
        {"question":"walk","part":0,"object":"before","rows":["页 1","页 2"],
         "columns":["甲","乙"],"entryOrder":["a","b","c","d"],"expected":[["a","只读"]]},
        {"question":"walk","part":1,"object":"after","expected":[["d","只读"]]}
    ]});
    write(root, "tests.json", &tests);
    assert_eq!(ok(root, &["test"])["assertions"], 2);
    ok(root, &["build"]);
    let original = read(root, BOOK);
    let mappings = &ok(root, &["inspect"])["objectBindings"];
    assert_eq!(
        mappings,
        &ok(root, &["inspect", "--package", BOOK])["objectBindings"]
    );
    assert_eq!(mappings[0]["question"], "walk");
    assert_eq!(mappings[0]["part"], 0);
    assert_eq!(mappings[0]["kind"], "select");
    assert_eq!(mappings[0]["objectKind"], "grid");
    for field in ["object", "entryOrder", "rows", "columns"] {
        assert_eq!(mappings[0][field], tests["parts"][0][field]);
    }
    assert_eq!(mappings[1]["object"], "after");
    let plain = Command::new(EXE)
        .args(["inspect", BOOK])
        .current_dir(root)
        .output()
        .unwrap();
    assert!(plain.status.success());
    let summary = String::from_utf8(plain.stdout).unwrap();
    for (n, id, title) in [(1, "before", "调整前"), (2, "after", "调整后")] {
        assert!(
            summary.lines().any(|line| line.contains("walk")
                && line.contains(&format!("第 {n} 项"))
                && line.contains(id)
                && line.contains(title)),
            "{summary}"
        );
    }
    for field in ["object", "rows", "columns", "entryOrder"] {
        let mut changed = book.clone();
        match field {
            "object" => {
                changed["questions"][1]["parts"][0]["object"] = json!("after");
                changed["questions"][1]["parts"][1]["object"] = json!("before");
            }
            "rows" => changed["objects"][0]["rows"][0] = json!("页 3"),
            "columns" => changed["objects"][0]["columns"]
                .as_array_mut()
                .unwrap()
                .reverse(),
            _ => changed["objects"][0]["entries"]
                .as_array_mut()
                .unwrap()
                .swap(0, 1),
        }
        write(root, "book.json", &changed);
        for command in ["test", "build"] {
            let error = fail(root, &[command]);
            assert_eq!(error["code"], "TEST_FAILED");
            assert_eq!(error["path"], format!("tests.parts[0].{field}"));
            assert!(error["file"].as_str().unwrap().ends_with("tests.json"));
        }
        assert_eq!(read(root, BOOK), original);
    }
}

#[test]
fn optional_position_checks_require_applicable_material_and_preserve_answer_checks() {
    let dir = demo();
    let root = dir.path();
    let mut book = source(root);
    write(root, "book.json", &book);
    let case = json!({"question":"walk","part":0,"expected":[["again","访问 1"]],
                      "entryOrder":["first","next","again"]});
    write(root, "tests.json", &json!({"parts":[case]}));
    ok(root, &["test"]);
    book["objects"][0]["entries"]
        .as_array_mut()
        .unwrap()
        .swap(0, 2);
    write(root, "book.json", &book);
    assert_eq!(fail(root, &["test"])["path"], "tests.parts[0].entryOrder");
    for field in ["rows", "columns", "expected"] {
        let mut invalid = case.clone();
        invalid.as_object_mut().unwrap().remove("entryOrder");
        invalid["object"] = json!("walk");
        invalid[field] = Value::Null;
        write(root, "tests.json", &json!({"parts":[invalid]}));
        assert_eq!(
            fail(root, &["test"])["path"],
            format!("tests.parts[0].{field}")
        );
    }
    book["questions"][1]["parts"][0] = part(json!({"kind":"number","answer":"1"}), "页号");
    write(root, "book.json", &book);
    write(
        root,
        "tests.json",
        &json!({"parts":[{"question":"walk","part":0,"object":"walk","expected":"1"}]}),
    );
    assert_eq!(fail(root, &["test"])["path"], "tests.parts[0].object");
}

#[test]
fn invalid_object_reference_and_material_point_to_book_source() {
    let dir = demo();
    let root = dir.path();
    let book = source(root);
    for (path, value, suffix) in [
        (
            "/objects/0/entries/2/id",
            json!("first"),
            "objects[0].entries[2].id",
        ),
        ("/objects/0/kind", json!("evaluate"), "objects[0].kind"),
        (
            "/questions/1/parts/0/object",
            json!("missing"),
            "parts[0].object",
        ),
        (
            "/questions/1/parts/0/answer/0",
            json!(2),
            "parts[0].answer[0]",
        ),
        (
            "/questions/1/parts/1/answer/0",
            json!("wrong"),
            "parts[1].answer[0]",
        ),
        ("/questions/1/parts/0/kind", json!("text"), "parts[0].kind"),
    ] {
        let mut bad = book.clone();
        *bad.pointer_mut(path).unwrap() = value;
        write(root, "book.json", &bad);
        let issue = fail(root, &["check"]);
        assert_eq!(issue["code"], "INVALID_OBJECT");
        assert!(issue["path"].as_str().unwrap().ends_with(suffix), "{issue}");
        assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
        assert!(issue["line"].as_u64().unwrap() > 1);
    }
    for field in ["display", "options", "segments"] {
        let mut bad = book.clone();
        bad["questions"][1]["parts"][0][field] = json!([]);
        write(root, "book.json", &bad);
        assert_eq!(fail(root, &["build"])["code"], "INVALID_OBJECT");
        assert!(!root.join(BOOK).exists());
    }
}

#[test]
fn authored_material_preserves_the_limits_of_each_behavior() {
    let d = demo();
    let root = d.path();
    let mut book = source(root);
    let parts = (0..32)
        .map(|i| json!({"id":format!("n{i}"),"text":"同一条记录"}))
        .collect::<Vec<_>>();
    book["objects"][0]["entries"] = json!(parts);
    book["questions"][1]["parts"][0]["answer"] = json!(["n31"]);
    write(root, "book.json", &book);
    assert_eq!(
        fail(root, &["check"])["path"],
        "book.questions[1].parts[1].object"
    );
    book["questions"][1]["parts"]
        .as_array_mut()
        .unwrap()
        .truncate(1);
    write(root, "book.json", &book);
    ok(root, &["build"]);
    assert_eq!(
        read(root, BOOK)["book"]["questions"][1]["parts"][0]["answer"],
        json!([31])
    );
    let mut second = book["objects"][0].clone();
    book["objects"].as_array_mut().unwrap().push(second.clone());
    write(root, "book.json", &book);
    assert_eq!(fail(root, &["check"])["path"], "book.objects[1].id");
    second["id"] = json!("unused");
    book["objects"][1] = second;
    write(root, "book.json", &book);
    assert_eq!(fail(root, &["check"])["path"], "book.objects[1].id");
}

#[test]
fn changed_behavior_or_display_fails_optional_checks_even_with_same_answer() {
    let dir = demo();
    let root = dir.path();
    let mut book = source(root);
    write(root, "book.json", &book);
    let tests = json!({"parts":[
       {"question":"walk","part":0,"expected":[["again","访问 1"]]},
       {"question":"walk","part":0,"kind":"mark","expected":[["again","访问 1"]]},
       {"question":"walk","part":0,"objectKind":"steps","expected":[["again","访问 1"]]}
    ]});
    write(root, "tests.json", &tests);
    assert_eq!(ok(root, &["test"])["assertions"], 3);
    ok(root, &["build"]);
    let original = read(root, BOOK);
    book["objects"][0]["kind"] = json!("code");
    write(root, "book.json", &book);
    assert_eq!(fail(root, &["test"])["path"], "tests.parts[2].objectKind");
    let part = &mut book["questions"][1]["parts"][0];
    part["kind"] = json!("select");
    part["min"] = json!(1);
    part["max"] = json!(2);
    write(root, "book.json", &book);
    assert_eq!(fail(root, &["build"])["path"], "tests.parts[1].kind");
    assert_eq!(read(root, BOOK), original);
    write(root, "tests.json", &json!({"parts":[tests["parts"][0]]}));
    assert_eq!(ok(root, &["test"])["assertions"], 1);
}
