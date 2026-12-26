//! Author-only shorthand. Expand data before validating the whole package.
//! Keep enough information to report IR errors at their original JSON tokens.
use crate::{
    diagnostic::{Result, Sources},
    project::list,
};
use serde_json::{Value, json};
use std::collections::HashMap;

struct Origin {
    single: bool,
    default_reason: bool,
}

#[derive(Default)]
pub struct Recipes(HashMap<String, Origin>);

impl Recipes {
    pub fn source_path(&self, path: &str) -> String {
        let Some((key, suffix)) = path.split_once(".parts[0]") else {
            return path.into();
        };
        let Some(origin) = self.0.get(key) else {
            return path.into();
        };
        match suffix {
            ".target" => format!("{key}.targets[0]"),
            ".reason" if origin.default_reason => format!("{key}.explanation"),
            ".answer" | ".answer[0]" if origin.single => format!("{key}.recipe.correct"),
            _ => format!("{key}.recipe{suffix}"),
        }
    }
}

pub fn expand(questions: &mut Value, sources: &Sources) -> Result<Recipes> {
    let mut recipes = Recipes::default();
    for (i, q) in questions.as_array_mut().into_iter().flatten().enumerate() {
        if let Some(capture) = q.get("capture") {
            let path = format!("book.questions[{i}].capture");
            lectio_protocol::validate_capture_spec(capture, &path).map_err(|err| {
                sources.issue(
                    err.path.as_deref().unwrap_or(&path),
                    "INVALID_PACKAGE",
                    err.message,
                )
            })?;
        }
        if let Some(recipe) = q.as_object_mut().and_then(|m| m.remove("recipe")) {
            let key = format!("book.questions[{i}]");
            let (part, origin) = expand_one(q, recipe, &key, sources)?;
            q["parts"] = Value::Array(vec![part]);
            recipes.0.insert(key, origin);
        }
        if q.get("generator").is_some() && q["generator"]["kind"] != "page-split-v1" {
            return Err(sources.issue(
                &format!("book.questions[{i}].generator.kind"),
                "INVALID_GENERATOR",
                "不支持此生成器，请使用 page-split-v1。",
            ));
        }
        // Only the authoring surface can omit these literal placeholders.
        // Explicit answers, including null or an incorrect value, must fail.
        if (q["generator"]["kind"] == "page-split-v1" || q.get("capture").is_some())
            && let Some(parts) = q.get_mut("parts").and_then(Value::as_array_mut)
        {
            for part in parts {
                if part["kind"] == "number" && part.get("answer").is_none() {
                    part["answer"] = json!("0");
                }
            }
        }
    }
    Ok(recipes)
}

fn expand_one(q: &Value, recipe: Value, key: &str, sources: &Sources) -> Result<(Value, Origin)> {
    let fail = |suffix: &str, message: &str| {
        sources.issue(&format!("{key}.{suffix}"), "INVALID_RECIPE", message)
    };
    for field in ["parts", "generator", "options", "feedback", "correct"] {
        if q.get(field).is_some() {
            return Err(fail(
                field,
                &format!("recipe 不能与题目层的 {field} 同时使用"),
            ));
        }
    }
    let [target] = list(&q["targets"]) else {
        return Err(fail(
            "targets",
            "内置配方需要恰好一个目标，多目标题请直接填写 parts",
        ));
    };
    let Value::Object(mut part) = recipe else {
        return Err(fail("recipe", "请使用含 kind 的配方对象"));
    };
    let kind = part.remove("kind").unwrap_or_default();
    let (wire, label, fields): (_, _, &[&str]) = match kind.as_str() {
        Some("single") => (
            "select",
            "选择一项",
            &["options", "correct", "presentation"],
        ),
        Some("multiple") => (
            "select",
            "选择所有符合条件的选项",
            &["options", "answer", "min", "max", "presentation"],
        ),
        Some("text") => ("text", "填写答案", &["accept", "foldCase"]),
        Some("number") => (
            "number",
            "填写数值",
            &["answer", "unit", "base", "tolerance"],
        ),
        Some("flashcard") => ("recall", "回忆后核对", &["reference", "criteria"]),
        _ => {
            return Err(fail(
                "recipe.kind",
                "内置配方只接受 single、multiple、text、number 或 flashcard",
            ));
        }
    };
    for name in part.keys() {
        if !matches!(name.as_str(), "label" | "reason") && !fields.contains(&name.as_str()) {
            return Err(fail(
                &format!("recipe.{name}"),
                &format!("此配方不支持字段 {name:?}，请移除"),
            ));
        }
    }
    // The legacy shorthand always includes a rating. Never turn an incomplete
    // flashcard into writing-only recall by silently omitting its criteria.
    if kind == "flashcard" && !part.contains_key("criteria") {
        return Err(fail(
            "recipe.criteria",
            "flashcard 需要 1 至 8 条自评要点。只想回忆后对照时，请改用 parts 中的 recall",
        ));
    }
    let origin = Origin {
        single: kind == "single",
        default_reason: !part.contains_key("reason"),
    };
    part.insert("kind".into(), json!(wire));
    part.insert("target".into(), target.clone());
    part.entry("label").or_insert_with(|| json!(label));
    if origin.default_reason
        && let Some(explanation) = q.get("explanation")
    {
        part.insert("reason".into(), explanation.clone());
    }
    if origin.single {
        let correct = part
            .remove("correct")
            .ok_or_else(|| fail("recipe.correct", "请填写正确选项的下标 correct，从 0 开始"))?;
        part.insert("answer".into(), Value::Array(vec![correct]));
        part.insert("min".into(), json!(1));
        part.insert("max".into(), json!(1));
    } else if kind == "multiple" {
        let count = part.get("options").map_or(0, |v| list(v).len());
        part.entry("min").or_insert(json!(1));
        part.entry("max").or_insert(json!(count));
    }
    Ok((Value::Object(part), origin))
}
