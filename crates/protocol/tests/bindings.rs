use lectio_protocol::{fifo_capture, parse_package_detailed};
use serde_json::{Value, json};

fn book() -> Value {
    let mut p: Value = serde_json::from_str(include_str!("fixtures/intro.json")).unwrap();
    p["book"]["lectures"][0]["sections"][0]["blocks"] = json!([
        {"kind":"trace","id":"one","frames":3,"sequence":[1,2,3,4,1,2,5,1],"alt":"先读 1",
         "bind":{"step":{"trace":"two","field":"step"}}},
        {"kind":"trace","id":"two","frames":3,"sequence":[2,1,3,4,1,2,5,1],"alt":"先读 2",
         "bind":{"frames":{"trace":"one","field":"frames"}}},
        {"kind":"activity","question":"victim","record":true}
    ]);
    p["book"]["questions"] = json!([{
        "id":"victim", "scope":"inline", "lecture":"queue", "anchor":"first",
        "targets":["fifo"],"prompt":"下一页换出谁？","hint":"先找队首。","explanation":"最早装入的页先离开。",
        "capture":{"kind":"fifo-victim-v1","trace":"one","at":6},
        "parts":[{"kind":"number","answer":"0","target":"fifo","label":"填页号","reason":"看队首。"}]
    }]);
    p
}

fn reject(path: &str, value: Value, message: &str) {
    let mut p = book();
    *p.pointer_mut(path).unwrap() = value;
    let issue = parse_package_detailed(&serde_json::to_vec(&p).unwrap()).unwrap_err();
    assert!(issue.message.contains(message), "{path} {issue:?}");
    assert!(issue.path.is_some());
}

#[test]
fn crossed_ports_and_forward_reference_are_safe_and_independent() {
    let p = parse_package_detailed(&serde_json::to_vec(&book()).unwrap()).unwrap();
    let b = &p["book"];
    let q = &b["questions"][0];
    for (frames, queue, victim) in [(3, vec![4, 1, 2], "4"), (4, vec![1, 2, 3, 4], "1")] {
        let shot = fifo_capture(b, q, frames).unwrap();
        assert_eq!(
            shot["captured"],
            json!({"frames":frames, "queue":queue, "next":5})
        );
        assert_eq!(shot["parts"][0]["answer"], victim);
        assert_eq!(q["parts"][0]["answer"], "0");
    }
    assert!(fifo_capture(b, q, 5).is_none());
}

#[test]
fn reject_ambiguous_or_unavailable_links() {
    let blocks = "/book/lectures/0/sections/0/blocks";
    for (path, value, reason) in [
        ("0/bind", json!({}), "请指定"),
        ("0/bind/step/trace", json!("missing"), "没有轨迹"),
        ("0/bind/step/trace", json!("one"), "循环"),
        ("0/bind/step/field", json!("frames"), "类型不匹配"),
        ("0/bind/step/field", json!("queue"), "只接受"),
        ("0/bind/step", json!("two"), "应为对象"),
        (
            "0/bind/step",
            json!({"trace":"two","field":"step","fn":"a + b"}),
            "未知字段",
        ),
        (
            "1/bind",
            json!({"step":{"trace":"one","field":"step"}}),
            "循环",
        ),
        ("1/sequence", json!([1, 2]), "范围不同"),
        ("1/frames", json!(4), "初值不同"),
    ] {
        reject(&format!("{blocks}/{path}"), value, reason);
    }
}

#[test]
fn capture_requires_a_predictable_miss_in_both_capacities() {
    for (path, value, reason) in [
        ("capture/at", json!(3), "没有换出页"),
        ("capture/at", json!(4), "没有换出页"),
        ("capture/at", json!(8), "没有换出页"),
        ("capture/at", json!(0), "1 至 39"),
        ("capture/trace", json!("missing"), "没有轨迹"),
        ("capture/kind", json!("js"), "只接受"),
        ("scope", json!("standalone"), "inline"),
        ("parts/0/answer", json!("1"), "占位"),
        (
            "parts/0",
            json!({"kind":"text","accept":["one"],"label":"填页号","target":"fifo","reason":"看队首。"}),
            "number",
        ),
    ] {
        reject(&format!("/book/questions/0/{path}"), value, reason);
    }
    for (key, value) in [
        ("generator", json!({"kind":"page-split-v1","pageSize":4096})),
        ("captured", json!({"frames":4})),
    ] {
        let mut p = book();
        p["book"]["questions"][0][key] = value;
        assert!(parse_package_detailed(&serde_json::to_vec(&p).unwrap()).is_err());
    }
    for (key, value) in [("base", json!(16)), ("tolerance", json!("1"))] {
        let mut p = book();
        p["book"]["questions"][0]["parts"][0][key] = value;
        assert!(parse_package_detailed(&serde_json::to_vec(&p).unwrap()).is_err());
    }
}

#[test]
fn same_id_in_another_lecture_does_not_export_state() {
    let mut p = book();
    let mut remote = p["book"]["lectures"][0].clone();
    remote["id"] = json!("remote");
    remote["sections"][0]["blocks"] = json!([{"kind":"trace","id":"other","frames":3,"sequence":[1,2,3,4,1,2,5,1],"alt":"另一次"}]);
    p["book"]["lectures"].as_array_mut().unwrap().push(remote);
    p["book"]["questions"][0]["capture"]["trace"] = json!("other");
    let issue = parse_package_detailed(&serde_json::to_vec(&p).unwrap()).unwrap_err();
    assert_eq!(
        issue.path.as_deref(),
        Some("book.questions[0].capture.trace")
    );
}
