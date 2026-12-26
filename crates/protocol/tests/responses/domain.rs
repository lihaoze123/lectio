//! The loader checks the final package independent of any authoring tool.
use super::*;

fn classify() -> Value {
    json!({"kind":"classify","items":["松","柳","柏"],"categories":["常绿","落叶"],"answer":[0,1,0]})
}

fn place() -> Value {
    json!({"kind":"place","slots":["起点","终点"],"items":["乙","甲","丙"],"answer":[1,2]})
}

fn mark() -> Value {
    json!({"kind":"mark","segments":["我下车。","我换车。","我下车。"],"answer":[2,0]})
}

fn connect() -> Value {
    json!({"kind":"connect","nodes":["东","西","南"],"directed":true,"answer":[[1,0],[0,1]]})
}

fn reject(item: &Value, field: &str, value: Value, code: &str, path: &str) {
    let mut raw = item.clone();
    raw[field] = value;
    invalid_part(raw, code, path);
}

fn labels(n: usize) -> Vec<String> {
    (1..=n).map(|i| format!("站点 {i}")).collect()
}

#[test]
fn each_kind_is_independent_and_preserves_positions_in_a_mixed_exam() {
    let parts: Vec<_> = [classify(), place(), mark(), connect()]
        .into_iter()
        .map(part)
        .collect();
    for item in &parts {
        valid(&package(vec![item.clone()]));
        let mut raw = item.clone();
        raw.as_object_mut().unwrap().remove("answer");
        invalid_part(raw, "PACKAGE_SHAPE", "answer");
        reject(item, "action", json!("run()"), "PACKAGE_SHAPE", "action");
        reject(item, "answer", json!([]), "PACKAGE_SHAPE", "answer");
    }
    let mut doc = package(parts);
    doc["book"]["plans"][0]["mode"] = json!("exam");
    valid(&doc);
    doc["book"]["plans"][0]["mode"] = json!("practice");
    doc["book"]["questions"][0]["timing"] = json!("checkpoint");
    valid(&doc);
}

#[test]
fn all_inclusive_limits_are_reachable_and_label_lists_are_checked() {
    let edges: Vec<_> = (0..8)
        .flat_map(|i| [[i, (i + 1) % 8], [i, (i + 2) % 8]])
        .collect();
    valid(&package(vec![
        part(
            json!({"kind":"classify","items":labels(16),"categories":labels(8),"answer":vec![7;16]}),
        ),
        part(
            json!({"kind":"place","items":labels(16),"slots":labels(8),"answer":[15,14,13,12,11,10,9,8]}),
        ),
        part(
            json!({"kind":"mark","segments":vec!["同一站";32],"answer":(0..32).collect::<Vec<_>>()}),
        ),
        part(json!({"kind":"connect","directed":false,"nodes":labels(8),"answer":edges})),
    ]));
    valid(&package(vec![
        part(json!({"kind":"classify","items":labels(2),"categories":labels(2),"answer":[0,0]})),
        part(json!({"kind":"place","items":labels(2),"slots":["终点"],"answer":[1]})),
        part(json!({"kind":"mark","segments":["桥","桥"],"answer":[1]})),
        part(json!({"kind":"connect","directed":false,"nodes":labels(2),"answer":[[1,0]]})),
    ]));
    for (raw, name, min, max) in [
        (classify(), "items", 2, 16),
        (classify(), "categories", 2, 8),
        (place(), "slots", 1, 8),
        (place(), "items", 2, 16),
        (mark(), "segments", 2, 32),
        (connect(), "nodes", 2, 8),
    ] {
        for n in [min - 1, max + 1] {
            reject(&raw, name, json!(labels(n)), "PACKAGE_SHAPE", name);
        }
        reject(
            &raw,
            name,
            json!(["甲", "\u{200b}"]),
            "PACKAGE_SHAPE",
            &format!("{name}[1]"),
        );
        if name != "segments" {
            reject(
                &raw,
                name,
                json!(["é", " e\u{301}\u{200b} "]),
                "PACKAGE_SEMANTIC",
                &format!("{name}[1]"),
            );
        }
    }
}

#[test]
fn assignments_need_full_coverage_and_only_a_category_can_be_reused() {
    for (raw, answer, suffix) in [
        (classify(), json!([0, 1]), "answer"),
        (classify(), json!([0, 1, 1, 0]), "answer"),
        (classify(), json!([0, 2, 0]), "answer[1]"),
        (place(), json!([1]), "answer"),
        (place(), json!([1, 0, 2]), "answer"),
        (place(), json!([0, 0]), "answer[1]"),
        (place(), json!([3, 0]), "answer[0]"),
        (mark(), json!([1, 1]), "answer[1]"),
        (mark(), json!([3]), "answer[0]"),
    ] {
        reject(&raw, "answer", answer, "PACKAGE_SEMANTIC", suffix);
    }
    reject(
        &place(),
        "slots",
        json!(labels(4)),
        "PACKAGE_SEMANTIC",
        "items",
    );
    for (raw, answer, suffix) in [
        (classify(), json!([0, 1.0, 0]), "answer[1]"),
        (classify(), json!([0, 8, 0]), "answer[1]"),
        (classify(), json!(vec![0; 17]), "answer"),
        (place(), json!([16, 0]), "answer[0]"),
        (place(), json!(vec![0; 9]), "answer"),
        (mark(), json!([32]), "answer[0]"),
        (mark(), json!([-1]), "answer[0]"),
        (mark(), json!(vec![0; 33]), "answer"),
    ] {
        reject(&raw, "answer", answer, "PACKAGE_SHAPE", suffix);
    }
}

#[test]
fn edges_require_two_distinct_in_range_nodes_and_explicit_directionality() {
    let mut raw = connect();
    for (answer, path) in [
        (json!([0, 1]), "answer[0]"),
        (json!([[0]]), "answer[0]"),
        (json!([[0, 1, 2]]), "answer[0]"),
        (json!([[0, "1"]]), "answer[0][1]"),
        (json!([[8, 0]]), "answer[0][0]"),
        (json!(vec![[0, 1]; 17]), "answer"),
    ] {
        reject(&raw, "answer", answer, "PACKAGE_SHAPE", path);
    }
    for (answer, path) in [
        (json!([[3, 0]]), "answer[0][0]"),
        (json!([[0, 1], [2, 3]]), "answer[1][1]"),
        (json!([[1, 1]]), "answer[0]"),
        (json!([[1, 0], [1, 0]]), "answer[1]"),
    ] {
        reject(&raw, "answer", answer, "PACKAGE_SEMANTIC", path);
    }
    reject(
        &raw,
        "directed",
        json!(false),
        "PACKAGE_SEMANTIC",
        "answer[1]",
    );
    reject(&raw, "directed", json!("true"), "PACKAGE_SHAPE", "directed");
    raw.as_object_mut().unwrap().remove("directed");
    invalid_part(raw, "PACKAGE_SHAPE", "directed");
}
