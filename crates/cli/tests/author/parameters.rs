use super::*;

#[test]
fn optional_parameters_use_effective_defaults_without_changing_package_or_coverage() {
    let d = demo();
    let root = d.path();
    add(
        root,
        vec![
            question(
                "count",
                json!({"parts":[
                    part(json!({"kind":"number","answer":"3"}), "页数"),
                    part(json!({"kind":"text","accept":["FIFO"]}), "写出缩写"),
                    part(json!({"kind":"adjust","min":0,"max":6,"step":2,"answer":4}), "调节容量")
                ]}),
            ),
            question(
                "pick",
                json!({"recipe":{"kind":"multiple","options":["甲","乙","丙"],"answer":[1,2]}}),
            ),
        ],
    );
    let legacy = json!({"question":"count","part":0,"expected":"3"});
    write(root, "tests.json", &json!({"parts":[legacy]}));
    ok(root, &["build"]);
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let checks = json!({"parts":[
        legacy,
        {"question":"count","part":0,"expected":"3","base":10},
        {"question":"count","part":0,"expected":"3","tolerance":"0"},
        {"question":"count","part":0,"expected":"3","base":10},
        {"question":"count","part":1,"expected":["FIFO"],"foldCase":false},
        {"question":"count","part":2,"expected":4,"min":0,"max":6,"step":2},
        {"question":"pick","part":0,"expected":["乙","丙"],"min":1,"max":3}
    ]});
    write(root, "tests.json", &checks);
    let result = ok(root, &["build"]);
    assert_eq!(result["assertions"], 6);
    assert_eq!(result["assertionCoverage"]["duplicates"], 1);
    assert_eq!(result["assertionCoverage"]["checked"], 4);
    assert_eq!(fs::read(root.join(BOOK)).unwrap(), bytes);
    let bindings = &ok(root, &["inspect", "--package", BOOK])["questionBindings"];
    assert_eq!(&ok(root, &["inspect"])["questionBindings"], bindings);
    assert_eq!(
        bindings[1]["parts"],
        json!([
            {"part":0,"kind":"number","label":"页数","target":"fifo","base":10,"tolerance":"0"},
            {"part":1,"kind":"text","label":"写出缩写","target":"fifo","foldCase":false},
            {"part":2,"kind":"adjust","label":"调节容量","target":"fifo","min":0,"max":6,"step":2}
        ])
    );
    assert_eq!(bindings[2]["parts"][0]["min"], 1);
    assert_eq!(bindings[2]["parts"][0]["max"], 3);
}

#[test]
fn changed_grading_rules_report_each_assertion_even_when_the_answer_is_unchanged() {
    let d = demo();
    let root = d.path();
    add(
        root,
        vec![
            question(
                "binary",
                json!({"recipe":{"kind":"number","answer":"13","base":2}}),
            ),
            question(
                "missing",
                json!({"recipe":{"kind":"text","accept":["no data"],"foldCase":true}}),
            ),
            question(
                "rain",
                json!({"recipe":{"kind":"number","answer":"3.8","tolerance":"0.1","unit":"毫米"}}),
            ),
        ],
    );
    let tests = json!({"parts":[
        {"question":"binary","part":0,"expected":"13","base":2},
        {"question":"missing","part":0,"expected":["no data"],"foldCase":true},
        {"question":"rain","part":0,"expected":"3.8","tolerance":"0.1","unit":"毫米"}
    ]});
    write(root, "tests.json", &tests);
    ok(root, &["build"]);
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let mut book = read(root, "book.json");
    let changes = [
        ("base", json!(10)),
        ("foldCase", json!(false)),
        ("tolerance", json!("10")),
    ];
    for (i, (field, value)) in changes.iter().enumerate() {
        book["questions"][i + 1]["recipe"][field] = value.clone();
    }
    write(root, "book.json", &book);
    let bindings = &ok(root, &["inspect"])["questionBindings"];
    let source = fs::read_to_string(root.join("tests.json")).unwrap();
    for command in ["test", "build"] {
        let report = invoke(root, &[command], 1);
        let diagnostics = report["diagnostics"].as_array().unwrap();
        assert_eq!(diagnostics.len(), changes.len());
        for (i, (field, value)) in changes.iter().enumerate() {
            assert_eq!(&bindings[i + 1]["parts"][0][field], value);
            let issue = &diagnostics[i];
            assert_eq!(issue["code"], "TEST_FAILED");
            assert_eq!(issue["path"], format!("tests.parts[{i}].{field}"));
            assert!(issue["file"].as_str().unwrap().ends_with("tests.json"));
            assert!(
                issue["message"]
                    .as_str()
                    .unwrap()
                    .contains(&format!("实际为 {value}"))
            );
            let token = source
                .lines()
                .nth(issue["line"].as_u64().unwrap() as usize - 1)
                .unwrap()
                .chars()
                .skip(issue["column"].as_u64().unwrap() as usize - 1)
                .collect::<String>();
            assert_eq!(
                token.trim_end_matches(','),
                tests["parts"][i][field].to_string()
            );
        }
        assert_eq!(fs::read(root.join(BOOK)).unwrap(), bytes);
    }
}

#[test]
fn parameter_types_and_applicability_are_strict_even_for_missing_values() {
    let d = demo();
    let root = d.path();
    add(
        root,
        vec![question(
            "values",
            json!({"parts":[
                part(json!({"kind":"number","answer":"3"}), "页数"),
                part(json!({"kind":"text","accept":["FIFO"]}), "缩写"),
                part(json!({"kind":"adjust","min":0,"max":6,"step":2,"answer":4}), "容量")
            ]}),
        )],
    );
    let invalid = [
        (0, "base", json!("10"), "整数"),
        (0, "base", json!(10.0), "整数"),
        (0, "base", json!(3), "2、8、10 或 16"),
        (0, "tolerance", json!(0), "非负十进制字符串"),
        (0, "tolerance", json!("-1"), "非负十进制字符串"),
        (0, "tolerance", json!("0.0000001"), "6 位"),
        (0, "unit", Value::Null, "声明了单位"),
        (0, "unit", json!("页"), "声明了单位"),
        (0, "foldCase", json!(false), "仅适用于 text"),
        (1, "foldCase", json!("false"), "布尔值"),
        (1, "foldCase", Value::Null, "布尔值"),
        (1, "base", json!(10), "仅适用于 number"),
        (1, "min", json!(1), "select"),
        (2, "min", json!(-1), "整数"),
        (2, "max", json!("6"), "整数"),
        (2, "step", json!(1), "实际为 2"),
    ];
    let answers = json!(["3", ["FIFO"], 4]);
    let checks: Vec<_> = invalid.iter().map(|(index, field, value, _)| {
        json!({"question":"values","part":index,"expected":answers[*index],(*field):value})
    }).collect();
    write(root, "tests.json", &json!({"parts":checks}));
    let result = invoke(root, &["test"], 1);
    let errors = result["diagnostics"].as_array().unwrap();
    assert_eq!(errors.len(), invalid.len());
    for (i, (_, field, _, hint)) in invalid.iter().enumerate() {
        assert_eq!(errors[i]["code"], "TEST_FAILED");
        assert_eq!(errors[i]["path"], format!("tests.parts[{i}].{field}"));
        assert!(errors[i]["message"].as_str().unwrap().contains(*hint));
    }
}
