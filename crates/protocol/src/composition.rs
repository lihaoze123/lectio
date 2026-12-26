//! A display object is immutable material, never a shared response. Author tools
//! and the untrusted-package loader use exactly the same projection to indices.
use crate::{PackageError, display, shape};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

fn invalid(path: &str, why: impl Into<String>) -> PackageError {
    PackageError::at("PACKAGE_SEMANTIC", path, why)
}

/// Check one display object and produce the visible, unambiguous option labels
/// in its immutable order. Use this when compiling named answers to a package.
pub fn display_options(object: &Value, path: &str) -> Result<Vec<String>, PackageError> {
    shape::DISPLAY.check(object, path)?;
    project(object, path)
}

fn project(object: &Value, path: &str) -> Result<Vec<String>, PackageError> {
    let entries = object["entries"].as_array().expect("validated display");
    let grid = object["kind"] == "grid";
    let mut ids = HashSet::new();
    let mut columns = 0;
    if grid {
        for field in ["rows", "columns"] {
            let mut names = HashSet::new();
            for (i, name) in object[field].as_array().unwrap().iter().enumerate() {
                if !names.insert(display::option_key(name.as_str().unwrap())) {
                    return Err(invalid(
                        &format!("{path}.{field}[{i}]"),
                        "行名或列名重复，请为每个位置提供不同的名称",
                    ));
                }
            }
        }
        columns = object["columns"].as_array().unwrap().len();
        if entries.len() != columns * object["rows"].as_array().unwrap().len() {
            return Err(invalid(
                &format!("{path}.entries"),
                "请按行填写每个单元格，数量须等于行数乘列数",
            ));
        }
    }
    let mut labels = Vec::with_capacity(entries.len());
    for (i, entry) in entries.iter().enumerate() {
        if !ids.insert(entry["id"].as_str().unwrap()) {
            return Err(invalid(
                &format!("{path}.entries[{i}].id"),
                "同一展示对象的部位 ID 不能重复",
            ));
        }
        let position = if grid {
            let row = object["rows"][i / columns].as_str().unwrap();
            let col = object["columns"][i % columns].as_str().unwrap();
            format!(
                "第 {} 行第 {} 列（{}，{}）",
                i / columns + 1,
                i % columns + 1,
                row,
                col
            )
        } else if object["kind"] == "code" {
            format!("第 {} 行", i + 1)
        } else {
            format!("第 {} 步", i + 1)
        };
        labels.push(format!("{position}　{}", entry["text"].as_str().unwrap()));
    }
    Ok(labels)
}

pub(crate) fn validate(questions: &[Value]) -> Result<(), PackageError> {
    let mut seen = HashMap::new();
    for (i, q) in questions.iter().enumerate() {
        for (j, p) in q["parts"].as_array().into_iter().flatten().enumerate() {
            let Some(display) = p.get("display") else {
                continue;
            };
            let path = format!("book.questions[{i}].parts[{j}]");
            if p.get("presentation").is_some() {
                return Err(invalid(
                    &format!("{path}.presentation"),
                    "展示对象已指定呈现方式，请移除 presentation",
                ));
            }
            let id = display["id"].as_str().unwrap();
            if let Some(previous) = seen.insert(id, display)
                && previous != display
            {
                return Err(invalid(
                    &format!("{path}.display.id"),
                    format!("同书中展示对象 {id} 的内容或部位顺序不一致"),
                ));
            }
            let labels = project(display, &format!("{path}.display"))?;
            let field = if p["kind"] == "mark" {
                "segments"
            } else {
                "options"
            };
            let actual = p[field].as_array().unwrap();
            if labels.len() != actual.len() {
                return Err(invalid(
                    &format!("{path}.{field}"),
                    "选项数量与展示对象的部位数不符",
                ));
            }
            for (n, label) in labels.iter().enumerate() {
                if actual[n].as_str() != Some(label.as_str()) {
                    return Err(invalid(
                        &format!("{path}.{field}[{n}]"),
                        "选项与展示对象的部位不符，请重新构建",
                    ));
                }
            }
        }
    }
    Ok(())
}
