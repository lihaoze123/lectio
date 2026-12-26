use super::*;

fn check_failure(root: &Path, source: &str, field: &str, message: &str, token: &str) {
    fs::write(root.join("tests.json"), source).unwrap();
    let before = &source[..source.rfind(token).unwrap()];
    let line = before.matches('\n').count() + 1;
    let column = before.rsplit('\n').next().unwrap().chars().count() + 1;
    let original = fs::read(root.join(BOOK)).unwrap();
    for cmd in ["test", "build"] {
        let issue = fail(root, &[cmd]);
        assert_eq!(issue["code"], "TEST_FAILED");
        assert_eq!(issue["path"], format!("tests.{field}"));
        assert!(issue["file"].as_str().unwrap().ends_with("tests.json"));
        assert_eq!(issue["line"], line, "{issue}");
        assert_eq!(issue["column"], column, "{issue}");
        let text = issue["message"].as_str().unwrap();
        assert!(text.contains(message), "{issue}");
        for leak in ["invalid type", "missing field", "unknown field", "usize"] {
            assert!(!text.contains(leak), "{issue}");
        }
        assert_eq!(fs::read(root.join(BOOK)).unwrap(), original);
    }
}

#[test]
fn trace_numeric_errors_pin_the_source_token_and_individual_queue_positions() {
    let d = demo();
    let root = d.path();
    ok(root, &["build"]);
    let source = r#"{
  "traces": [
    {
      "lecture": "queue",
      "trace": "demo",
      "frames": 4,
      "at": 5,
      "queue": [
        1,
        2,
        3,
        4
      ],
      "faults": "4"
    }
  ]
}"#;
    let hint = "请用不带引号的非负整数";
    check_failure(root, source, "traces[0].faults", hint, r#""4""#);
    let valid = source.replace(r#""4""#, "4");
    for (field, from, to, token, reason) in [
        ("frames", r#""frames": 4"#, r#""frames": 4.0"#, "4.0", hint),
        ("frames", r#""frames": 4"#, r#""frames": 9"#, "9", "3 或 4"),
        ("at", r#""at": 5"#, r#""at": -1"#, "-1", hint),
        ("at", r#""at": 5"#, r#""at": 0"#, "0", "1 至 5"),
        ("queue[1]", "2,", "false,", "false", hint),
        (
            "queue",
            "[\n        1,\n        2,\n        3,\n        4\n      ]",
            "null",
            "null",
            "数组",
        ),
        ("trace", r#""demo""#, "null", "null", "非空字符串"),
        ("lecture", r#""queue","#, "true,", "true", "非空字符串"),
    ] {
        let changed = valid.replace(from, to);
        check_failure(root, &changed, &format!("traces[0].{field}"), reason, token);
    }
    fs::write(root.join("tests.json"), valid).unwrap();
    assert_eq!(ok(root, &["test"])["assertions"], 1);
}

#[test]
fn capture_errors_report_each_field_and_will_not_replace_a_working_book() {
    let d = bindings::course();
    let root = d.path();
    ok(root, &["build", "-o", BOOK]);
    let tests = read(root, "tests.json");
    for field in [
        "question", "trace", "at", "frames", "queue", "next", "victim",
    ] {
        let mut case = tests["captures"][0].clone();
        case[field] = Value::Null;
        let source = serde_json::to_string_pretty(&json!({"captures":[case]})).unwrap();
        let reason = match field {
            "question" | "trace" => "非空字符串",
            "queue" => "数组",
            _ => "不带引号的非负整数",
        };
        check_failure(
            root,
            &source,
            &format!("captures[0].{field}"),
            reason,
            "null",
        );
    }
    let mut case = tests["captures"][0].clone();
    let victim = case.as_object_mut().unwrap().remove("victim").unwrap();
    let source = serde_json::to_string_pretty(&json!({"captures":[case]})).unwrap();
    check_failure(
        root,
        &source,
        "captures[0].victim",
        "缺少必填字段 victim",
        "{",
    );
    case["vitcim"] = victim;
    let source = serde_json::to_string_pretty(&json!({"captures":[case]})).unwrap();
    check_failure(
        root,
        &source,
        "captures[0].vitcim",
        "缺少必填字段 victim",
        "4",
    );
}

#[test]
fn answer_typos_missing_names_and_wrong_types_use_the_correct_source_position() {
    let d = demo();
    let root = d.path();
    ok(root, &["build"]);
    for (row, field, reason, token) in [
        (
            r#"{"expected":"页面 2"}"#,
            "question",
            "缺少必填字段 question",
            r#"{"expected""#,
        ),
        (
            r#"{"question":"first-out","expectd":"页面 2"}"#,
            "expectd",
            "缺少必填字段 expected",
            r#""页面 2""#,
        ),
        (
            r#"{"question":"first-out","expected":"页面 2","expectedx":null}"#,
            "expectedx",
            "不支持断言字段",
            "null",
        ),
        (
            r#"{"question":false,"expected":"页面 2"}"#,
            "question",
            "非空字符串",
            "false",
        ),
        (
            r#"{"question":"first-out","expected":2}"#,
            "expected",
            "非空字符串",
            "2",
        ),
        (
            r#"{"question":"first-out","expected":"页面 2","targets":[null]}"#,
            "targets[0]",
            "目标 ID",
            "null",
        ),
    ] {
        let source = format!(r#"{{"answers":[{row}]}}"#);
        check_failure(root, &source, &format!("answers[0].{field}"), reason, token);
    }
}
