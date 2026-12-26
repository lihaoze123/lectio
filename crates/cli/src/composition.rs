//! Named material is an author convenience. Freeze the complete display and
//! resolve its local IDs into the existing, independently graded reply format.
use crate::{
    diagnostic::{Result, Sources},
    project::list,
};
use lectio_protocol::{MAX_PACKAGE_BYTES, display_options};
use serde_json::{Value, json};
use std::collections::HashMap;

struct Material<'a> {
    display: &'a Value,
    options: Value,
    bytes: usize,
    used: bool,
}

// Both the test runner and inspect read the frozen object, including its
// original order. Answer order may differ or contain repetitions.
pub fn binding(display: &Value) -> Value {
    let order: Vec<_> = list(&display["entries"]).iter().map(|e| &e["id"]).collect();
    let mut fields =
        json!({"object":display["id"], "objectKind":display["kind"], "entryOrder":order});
    if display["kind"] == "grid" {
        fields["rows"] = display["rows"].clone();
        fields["columns"] = display["columns"].clone();
    }
    fields
}

pub fn bindings(book: &Value) -> Value {
    let mut items = Vec::new();
    for q in list(&book["questions"]) {
        for (i, part) in list(&q["parts"]).iter().enumerate() {
            if let Some(display) = part.get("display") {
                let mut item = binding(display);
                item["question"] = q["id"].clone();
                item["part"] = json!(i);
                item["kind"] = part["kind"].clone();
                item["title"] = display["title"].clone();
                items.push(item);
            }
        }
    }
    Value::Array(items)
}

pub fn expand(book: &mut Value, sources: &Sources) -> Result<()> {
    let fail = |path: &str, message: &str| sources.issue(path, "INVALID_OBJECT", message);
    let raw = book
        .as_object_mut()
        .unwrap()
        .remove("objects")
        .unwrap_or(json!([]));
    let objects = raw
        .as_array()
        .filter(|items| items.len() <= 1024)
        .ok_or_else(|| fail("book.objects", "请用数组填写展示对象，最多 1024 个"))?;
    let mut materials = HashMap::new();
    for (i, display) in objects.iter().enumerate() {
        let path = format!("book.objects[{i}]");
        let labels = display_options(display, &path)
            .map_err(|err| fail(err.path.as_deref().unwrap_or(&path), &err.message))?;
        let id = display["id"].as_str().unwrap();
        if materials.contains_key(id) {
            return Err(fail(
                &format!("{path}.id"),
                "展示对象 ID 重复，请合并定义或更名",
            ));
        }
        let options = Value::Array(labels.into_iter().map(Value::String).collect());
        let bytes = serde_json::to_vec(display).unwrap().len()
            + serde_json::to_vec(&options).unwrap().len();
        materials.insert(
            id,
            Material {
                display,
                options,
                bytes,
                used: false,
            },
        );
    }

    // Bound fan-out before cloning any large display, even on malformed input.
    let mut budget = MAX_PACKAGE_BYTES;
    for (i, q) in book["questions"]
        .as_array_mut()
        .into_iter()
        .flatten()
        .enumerate()
    {
        let Some(parts) = q.get_mut("parts").and_then(Value::as_array_mut) else {
            continue;
        };
        for (j, part) in parts.iter_mut().enumerate() {
            let Some(fields) = part.as_object_mut() else {
                continue;
            };
            let path = format!("book.questions[{i}].parts[{j}]");
            let issue = |key: &str, msg: &str| fail(&format!("{path}.{key}"), msg);
            if fields.contains_key("display") {
                return Err(issue(
                    "display",
                    "display 由构建生成。请在 objects 定义材料，分项用 object 引用",
                ));
            }
            let Some(id) = fields.remove("object") else {
                continue;
            };
            let field = match fields.get("kind").and_then(Value::as_str) {
                Some("mark") => "segments",
                Some("select" | "order" | "assemble") => "options",
                _ => {
                    return Err(issue(
                        "kind",
                        "展示对象可用于 mark、select、order 或 assemble",
                    ));
                }
            };
            for key in ["segments", "options"] {
                if fields.contains_key(key) {
                    return Err(issue(key, "已引用 object，请移除重复填写的候选材料"));
                }
            }
            let material = id
                .as_str()
                .and_then(|id| materials.get_mut(id))
                .ok_or_else(|| {
                    issue(
                        "object",
                        &format!("找不到展示对象 {id}，请引用本书 objects 中的 ID"),
                    )
                })?;
            let entries = material.display["entries"].as_array().unwrap();
            if field == "options" && entries.len() > 16 {
                return Err(issue(
                    "object",
                    "此行为最多接受 16 个部位，请缩短材料或改用 mark",
                ));
            }
            let answer = fields
                .get_mut("answer")
                .and_then(Value::as_array_mut)
                .ok_or_else(|| issue("answer", "请用部位 ID 数组填写答案"))?;
            for (n, value) in answer.iter_mut().enumerate() {
                let index = entries
                    .iter()
                    .position(|entry| entry["id"] == *value)
                    .ok_or_else(|| {
                        issue(
                            &format!("answer[{n}]"),
                            &format!("展示对象 {id} 没有部位 {value}，请填 entries 中的部位 ID"),
                        )
                    })?;
                *value = json!(index);
            }
            budget = budget.checked_sub(material.bytes).ok_or_else(|| {
                issue(
                    "object",
                    "展开的展示对象已超出整包 32 MiB 上限，请减少引用或缩短材料",
                )
            })?;
            material.used = true;
            fields.insert("display".to_owned(), material.display.clone());
            fields.insert(field.to_owned(), material.options.clone());
        }
    }
    for (i, object) in objects.iter().enumerate() {
        if !materials[object["id"].as_str().unwrap()].used {
            return Err(fail(
                &format!("book.objects[{i}].id"),
                "此展示对象未被引用，请在分项添加 object 或移除这份材料",
            ));
        }
    }
    Ok(())
}
