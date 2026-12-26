//! Validate final package bytes without relying on the author compiler.
use lectio_protocol::parse_package_detailed;
use serde_json::{Value, json};

#[path = "responses/composition.rs"]
mod composition;

#[path = "responses/domain.rs"]
mod domain;
#[path = "responses/review.rs"]
mod review;

fn part(mut data: Value) -> Value {
    data["target"] = json!("fifo");
    data["label"] = json!("选择或填写答案");
    data["reason"] = json!("命中时装入顺序保持不变。");
    data
}

fn package(parts: Vec<Value>) -> Value {
    let mut doc: Value = serde_json::from_str(include_str!("fixtures/intro.json")).unwrap();
    doc["book"]["concepts"][0]["objectives"] = json!(["victim"]);
    doc["book"]["questions"] = json!([{
        "id":"trial", "lecture":"queue", "anchor":"first", "scope":"standalone",
        "targets":["fifo"], "prompt":"按装入顺序考虑置换。", "hint":"观察队首。",
        "explanation":"先装入的先离开。", "parts":parts
    }]);
    doc["book"]["plans"] = json!([{"id":"practice","title":"自测","questions":["trial"]}]);
    doc
}

fn valid(doc: &Value) {
    assert_eq!(
        parse_package_detailed(&serde_json::to_vec(doc).unwrap()).unwrap(),
        *doc
    );
}

fn invalid(doc: &Value, code: &str, path: &str) {
    let e = parse_package_detailed(&serde_json::to_vec(doc).unwrap()).unwrap_err();
    assert_eq!(e.code, code, "{e:?}");
    assert_eq!(e.path.as_deref(), Some(path), "{e:?}");
}

fn invalid_part(raw: Value, code: &str, suffix: &str) {
    invalid(
        &package(vec![part(raw)]),
        code,
        &format!("book.questions[0].parts[0].{suffix}"),
    );
}

fn select() -> Value {
    part(
        json!({"kind":"select","options":["甲","乙"],"answer":[1],"min":1,"max":1,"presentation":"compact"}),
    )
}

fn number() -> Value {
    part(json!({"kind":"number","answer":"0"}))
}

fn recall() -> Value {
    part(json!({"kind":"recall","reference":"命中。","criteria":["看见了重复的页面"]}))
}

#[test]
fn accepts_the_closed_vocabulary_and_preserves_unrelated_values() {
    let mut doc = package(vec![
        select(),
        part(json!({"kind":"text","accept":["First In First Out", "FIFO"],"foldCase":true})),
        part(
            json!({"kind":"number","answer":"-999999999.999999","unit":"字节","tolerance":"0.000001"}),
        ),
        part(json!({"kind":"adjust","min":0,"max":10000,"step":100,"answer":10000})),
        part(json!({"kind":"order","options":["甲","乙"],"answer":[1,0]})),
        part(json!({"kind":"match","left":["甲","乙"],"right":["A","B"],"answer":[1,0]})),
        part(json!({"kind":"assemble","options":["甲","乙"],"answer":[1,1,0]})),
        part(json!({"kind":"sequence","grader":"fifo-faults-v1","sequence":[0,99,0],"frames":4})),
    ]);
    let q = &mut doc["book"]["questions"][0];
    q["targets"] = json!(["victim", "fifo"]);
    q["parts"][7]["target"] = json!("victim");
    q["timing"] = json!("checkpoint");
    valid(&doc);
    doc["book"]["questions"][0]["timing"] = json!("submit");
    doc["book"]["plans"][0]["mode"] = json!("exam");
    valid(&doc);
    valid(&package(vec![recall()]));
    for base in [2, 8, 10, 16] {
        valid(&package(vec![part(
            json!({"kind":"number","base":base,"answer":"-10","tolerance":"00.0000"}),
        )]));
    }
}

#[test]
fn question_forms_are_exclusive_and_each_object_is_closed() {
    for (field, value) in [
        ("correct", json!(1)),
        ("options", json!(["a", "b"])),
        ("feedback", json!(["a", "b"])),
        ("recipe", json!({"kind":"single"})),
        ("timing", json!("later")),
        ("parts", json!([])),
        ("parts", Value::Array(vec![number(); 9])),
    ] {
        let mut doc = package(vec![number()]);
        doc["book"]["questions"][0][field] = value;
        invalid(&doc, "PACKAGE_SHAPE", &format!("book.questions[0].{field}"));
    }
    for (field, value) in [
        ("label", json!("字".repeat(513))),
        ("reason", json!("字".repeat(8193))),
        ("target", json!("constructor")),
        ("kind", json!("custom")),
        ("script", json!("source")),
        ("onClick", json!("run()")),
    ] {
        let mut doc = package(vec![number()]);
        doc["book"]["questions"][0]["parts"][0][field] = value;
        invalid(
            &doc,
            "PACKAGE_SHAPE",
            &format!("book.questions[0].parts[0].{field}"),
        );
    }
    for field in ["target", "reason", "kind", "label", "answer"] {
        let mut doc = package(vec![number()]);
        doc["book"]["questions"][0]["parts"][0]
            .as_object_mut()
            .unwrap()
            .remove(field);
        invalid(
            &doc,
            "PACKAGE_SHAPE",
            &format!("book.questions[0].parts[0].{field}"),
        );
    }
    for field in ["timing", "generator"] {
        let mut doc: Value = serde_json::from_str(include_str!("fixtures/complete.json")).unwrap();
        doc["book"]["questions"][0][field] = json!("submit");
        invalid(&doc, "PACKAGE_SHAPE", &format!("book.questions[0].{field}"));
    }
}

#[test]
fn checks_shapes_of_each_input_without_rounding_or_coercion() {
    for (item, suffix) in [
        (
            json!({"kind":"select","options":["a","b"],"answer":[0],"min":1,"max":1,"presentation":"html"}),
            "presentation",
        ),
        (
            json!({"kind":"select","options":["a","b"],"answer":[],"min":1,"max":1}),
            "answer",
        ),
        (json!({"kind":"text","accept":[]}), "accept"),
        (json!({"kind":"text","accept":["\u{200b}"]}), "accept[0]"),
        (
            json!({"kind":"text","accept":["FIFO"],"foldCase":1}),
            "foldCase",
        ),
        (json!({"kind":"number","answer":1}), "answer"),
        (json!({"kind":"number","answer":"1","base":3}), "base"),
        (
            json!({"kind":"number","answer":"1","tolerance":"-0.1"}),
            "tolerance",
        ),
        (
            json!({"kind":"number","answer":"1","tolerance":"1e-5"}),
            "tolerance",
        ),
        (
            json!({"kind":"adjust","min":1,"max":10001,"step":10,"answer":1}),
            "max",
        ),
        (
            json!({"kind":"adjust","min":0,"max":1,"step":0,"answer":0}),
            "step",
        ),
        (
            json!({"kind":"order","options":["A","B"],"answer":[1,0.0]}),
            "answer[1]",
        ),
        (
            json!({"kind":"match","left":vec!["a";9],"right":["B","A"],"answer":[1,0]}),
            "left",
        ),
        (
            json!({"kind":"assemble","options":["a","b"],"answer":vec![0;17]}),
            "answer",
        ),
        (
            json!({"kind":"recall","reference":"命中","criteria":vec!["检查";9]}),
            "criteria",
        ),
        (
            json!({"kind":"sequence","sequence":[1,1,2],"frames":3,"grader":"other"}),
            "grader",
        ),
        (
            json!({"kind":"sequence","sequence":[1,1,2],"frames":3,"grader":"fifo-faults-v1","answer":[0]}),
            "answer",
        ),
        (
            json!({"kind":"sequence","sequence":[1,1,100],"frames":3,"grader":"fifo-faults-v1"}),
            "sequence[2]",
        ),
        (
            json!({"kind":"sequence","sequence":[1,1],"frames":3,"grader":"fifo-faults-v1"}),
            "sequence",
        ),
        (
            json!({"kind":"sequence","sequence":[1,1,2],"frames":2,"grader":"fifo-faults-v1"}),
            "frames",
        ),
    ] {
        invalid_part(item, "PACKAGE_SHAPE", suffix);
    }
    for answer in [
        "1e2",
        "+1",
        " 1",
        "1\n",
        ".1",
        "1.",
        "--2",
        "１２",
        "1234567890",
        "0.0000001",
    ] {
        invalid_part(
            json!({"kind":"number","answer":answer}),
            "PACKAGE_SHAPE",
            "answer",
        );
    }
}

#[test]
fn indices_track_distinct_visible_choices_and_repetition_is_explicit() {
    for (item, field) in [
        (
            json!({"kind":"select","options":["A","A\u{200b}"],"answer":[0],"min":1,"max":1}),
            "options[1]",
        ),
        (
            json!({"kind":"select","options":["A","B"],"answer":[0,0],"min":1,"max":2}),
            "answer[1]",
        ),
        (
            json!({"kind":"select","options":["A","B"],"answer":[0,2],"min":1,"max":2}),
            "answer[1]",
        ),
        (
            json!({"kind":"select","options":["A","B"],"answer":[0,1],"min":1,"max":1}),
            "answer",
        ),
        (
            json!({"kind":"select","options":["A","B"],"answer":[0],"min":2,"max":2}),
            "answer",
        ),
        (
            json!({"kind":"select","options":["A","B"],"answer":[0],"min":1,"max":3}),
            "max",
        ),
        (
            json!({"kind":"order","options":["A","B"],"answer":[0,0]}),
            "answer[1]",
        ),
        (
            json!({"kind":"order","options":["A","B","C"],"answer":[0,1]}),
            "answer",
        ),
        (
            json!({"kind":"match","left":["A","B"],"right":["a","b","c"],"answer":[0,1]}),
            "right",
        ),
        (
            json!({"kind":"match","left":["A","B"],"right":["é","e\u{301}"],"answer":[0,1]}),
            "right[1]",
        ),
        (
            json!({"kind":"match","left":["A","B"],"right":["a","b"],"answer":[1,1]}),
            "answer[1]",
        ),
        (
            json!({"kind":"assemble","options":["A","B"],"answer":[1,0,2]}),
            "answer[2]",
        ),
        (json!({"kind":"number","base":16,"answer":"1.0"}), "answer"),
        (
            json!({"kind":"number","base":2,"answer":"1","tolerance":"0.000001"}),
            "tolerance",
        ),
        (
            json!({"kind":"adjust","min":1,"max":1,"step":1,"answer":1}),
            "max",
        ),
        (
            json!({"kind":"adjust","min":1,"max":102,"step":1,"answer":1}),
            "step",
        ),
        (
            json!({"kind":"adjust","min":1,"max":8,"step":2,"answer":1}),
            "step",
        ),
        (
            json!({"kind":"adjust","min":1,"max":7,"step":2,"answer":0}),
            "answer",
        ),
        (
            json!({"kind":"adjust","min":1,"max":7,"step":2,"answer":4}),
            "answer",
        ),
    ] {
        invalid_part(item, "PACKAGE_SEMANTIC", field);
    }
}

#[test]
fn targets_must_match_exactly_and_exam_cannot_use_early_grading_or_self_report() {
    let mut doc = package(vec![select(), select()]);
    doc["book"]["questions"][0]["parts"][1]["target"] = json!("victim");
    invalid(
        &doc,
        "PACKAGE_SEMANTIC",
        "book.questions[0].parts[1].target",
    );
    doc["book"]["questions"][0]["targets"] = json!(["fifo", "victim"]);
    valid(&doc);
    doc["book"]["questions"][0]["parts"][1]["target"] = json!("fifo");
    invalid(&doc, "PACKAGE_SEMANTIC", "book.questions[0].targets[1]");
    invalid(
        &package(vec![number(), recall()]),
        "PACKAGE_SEMANTIC",
        "book.questions[0].parts[1].kind",
    );
    let mut multi = select();
    multi["max"] = json!(2);
    for (parts, timing) in [
        (vec![multi], "immediate"),
        (vec![select(), select()], "immediate"),
        (vec![number()], "immediate"),
        (vec![select()], "checkpoint"),
    ] {
        let mut doc = package(parts);
        doc["book"]["questions"][0]["timing"] = json!(timing);
        invalid(&doc, "PACKAGE_SEMANTIC", "book.questions[0].timing");
    }
    for (parts, timing) in [
        (vec![select()], "immediate"),
        (vec![select(), select()], "checkpoint"),
        (vec![recall()], "submit"),
    ] {
        let mut doc = package(parts);
        doc["book"]["questions"][0]["timing"] = json!(timing);
        valid(&doc);
        doc["book"]["plans"][0]["mode"] = json!("exam");
        invalid(&doc, "PACKAGE_SEMANTIC", "book.plans[0].questions[0]");
    }
}

#[test]
fn generators_only_supply_page_and_offset_to_exact_decimal_placeholders() {
    let mut doc = package(vec![number(), number()]);
    doc["book"]["questions"][0]["generator"] = json!({"kind":"page-split-v1","pageSize":4096});
    valid(&doc);
    for (field, value) in [
        ("kind", json!("page-split-v2")),
        ("seed", json!(2)),
        ("pageSize", json!(255)),
        ("pageSize", json!(513)),
        ("pageSize", json!(131072)),
    ] {
        let mut bad = doc.clone();
        bad["book"]["questions"][0]["generator"][field] = value;
        invalid(
            &bad,
            "PACKAGE_SHAPE",
            &format!("book.questions[0].generator.{field}"),
        );
    }
    let mut missing = doc.clone();
    missing["book"]["questions"][0]["parts"][1]
        .as_object_mut()
        .unwrap()
        .remove("answer");
    invalid(
        &missing,
        "PACKAGE_SHAPE",
        "book.questions[0].parts[1].answer",
    );
    for (field, value) in [
        ("answer", json!("00")),
        ("answer", json!("1")),
        ("base", json!(2)),
        ("tolerance", json!("0.0")),
    ] {
        let mut bad = doc.clone();
        bad["book"]["questions"][0]["parts"][1][field] = value;
        invalid(
            &bad,
            "PACKAGE_SEMANTIC",
            &format!("book.questions[0].parts[1].{field}"),
        );
    }
    doc["book"]["questions"][0]["parts"][1] = select();
    invalid(&doc, "PACKAGE_SEMANTIC", "book.questions[0].parts[1].kind");
    doc["book"]["questions"][0]["parts"] = json!([number()]);
    invalid(&doc, "PACKAGE_SEMANTIC", "book.questions[0].parts");
}
