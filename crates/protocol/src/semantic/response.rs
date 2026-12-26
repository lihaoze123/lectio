//! Cross-field rules after shape validation. Each error points to the part,
//! answer element or plan slot the author can correct.
use super::{PackageError, Value, invalid, list, review_mode, text};
use crate::display;
use std::collections::HashSet;

type Result<T = ()> = std::result::Result<T, PackageError>;

fn number(v: &Value) -> u64 {
    v.as_u64().expect("integer checked by the package shape")
}

fn options(item: &Value, field: &str, path: &str) -> Result<usize> {
    let choices = list(&item[field]);
    let mut labels = HashSet::new();
    for (i, option) in choices.iter().map(text).enumerate() {
        if !labels.insert(display::option_key(option)) {
            let name = match field {
                "items" if item["kind"] == "classify" => "对象",
                "items" => "物品",
                "slots" => "位置",
                "categories" => "类别",
                "nodes" => "节点",
                "labels" => "自评档位",
                "criteria" => "核对要点",
                _ => "选项",
            };
            return Err(invalid(
                &format!("{path}.{field}[{i}]"),
                format!("{name}不可重复。请检查 Unicode 等价写法、空白及不可见字符"),
            ));
        }
    }
    Ok(choices.len())
}

fn single(q: &Value, path: &str) -> Result {
    let count = options(q, "options", path)?;
    if number(&q["correct"]) as usize >= count {
        return Err(invalid(
            &format!("{path}.correct"),
            "正确选项越界，索引从 0 开始",
        ));
    }
    if count != list(&q["feedback"]).len() {
        return Err(invalid(
            &format!("{path}.feedback"),
            "需要逐项反馈，数量应与选项一致",
        ));
    }
    Ok(())
}

fn indices(part: &Value, path: &str, kind: &str) -> Result {
    let answer = list(&part["answer"]);
    let (count, name) = match kind {
        "match" => {
            let left = options(part, "left", path)?;
            if options(part, "right", path)? != left {
                return Err(invalid(&format!("{path}.right"), "配对两侧的选项须等长"));
            }
            (left, "选项")
        }
        "classify" => {
            if options(part, "items", path)? != answer.len() {
                return Err(invalid(
                    &format!("{path}.answer"),
                    "请按对象顺序为每个对象指定一个类别",
                ));
            }
            (options(part, "categories", path)?, "类别")
        }
        "place" => {
            let slots = options(part, "slots", path)?;
            let items = options(part, "items", path)?;
            if slots > items {
                return Err(invalid(
                    &format!("{path}.items"),
                    "物品数量不足，每个位置都需放入不同物品",
                ));
            }
            if slots != answer.len() {
                return Err(invalid(
                    &format!("{path}.answer"),
                    "请按位置顺序为每个位置指定一个物品",
                ));
            }
            (items, "物品")
        }
        // A segment's position is its identity, even when the text repeats.
        "mark" => (list(&part["segments"]).len(), "片段"),
        _ => (options(part, "options", path)?, "选项"),
    };
    let mut seen = HashSet::new();
    for (i, value) in answer.iter().map(number).enumerate() {
        if value as usize >= count {
            return Err(invalid(
                &format!("{path}.answer[{i}]"),
                format!("{name}越界，索引须为 0 至 {}", count - 1),
            ));
        }
        if !matches!(kind, "assemble" | "classify") && !seen.insert(value) {
            return Err(invalid(
                &format!("{path}.answer[{i}]"),
                format!("{name}索引不可重复"),
            ));
        }
    }
    if matches!(kind, "order" | "match") && count != answer.len() {
        return Err(invalid(
            &format!("{path}.answer"),
            "答案须恰好包含每个选项索引一次",
        ));
    }
    if kind == "select" {
        if number(&part["max"]) as usize > count {
            return Err(invalid(
                &format!("{path}.max"),
                "最多选择数量不能超过选项数",
            ));
        }
        let size = answer.len() as u64;
        if number(&part["min"]) > size || size > number(&part["max"]) {
            return Err(invalid(
                &format!("{path}.answer"),
                "正确选项数须在 min 和 max 之间，含两端",
            ));
        }
    }
    Ok(())
}

fn connect(part: &Value, path: &str) -> Result {
    let nodes = options(part, "nodes", path)?;
    let directed = part["directed"] == true;
    let mut seen = HashSet::new();
    for (i, edge) in list(&part["answer"]).iter().enumerate() {
        let key = format!("{path}.answer[{i}]");
        let mut pair = [number(&edge[0]), number(&edge[1])];
        for (end, node) in pair.iter().enumerate() {
            if *node as usize >= nodes {
                return Err(invalid(
                    &format!("{key}[{end}]"),
                    format!("节点越界，索引须为 0 至 {}", nodes - 1),
                ));
            }
        }
        if pair[0] == pair[1] {
            return Err(invalid(&key, "不能连接节点自身"));
        }
        if !directed {
            pair.sort_unstable();
        }
        if !seen.insert(pair) {
            return Err(invalid(
                &key,
                if directed {
                    "同一方向的连接不可重复"
                } else {
                    "无向连接重复，调换两端仍是同一条连接"
                },
            ));
        }
    }
    Ok(())
}

fn adjust(part: &Value, path: &str) -> Result {
    let min = number(&part["min"]);
    let max = number(&part["max"]);
    let step = number(&part["step"]);
    let answer = number(&part["answer"]);
    if min >= max {
        return Err(invalid(&format!("{path}.max"), "调节上限须大于下限"));
    }
    if !(max - min).is_multiple_of(step) || (max - min) / step > 100 {
        return Err(invalid(
            &format!("{path}.step"),
            "从 min 开始，须在 100 步内恰好到达 max",
        ));
    }
    if !(min..=max).contains(&answer) || !(answer - min).is_multiple_of(step) {
        return Err(invalid(
            &format!("{path}.answer"),
            "答案须在调节范围内，且能从 min 按步长到达",
        ));
    }
    Ok(())
}

fn numeric(part: &Value, path: &str, generated: bool) -> Result {
    let base = part["base"].as_u64().unwrap_or(10);
    let answer = text(&part["answer"]);
    let tolerance = part["tolerance"].as_str().unwrap_or("0");
    if generated {
        if base != 10 {
            return Err(invalid(&format!("{path}.base"), "分页生成题使用十进制"));
        }
        if answer != "0" {
            return Err(invalid(
                &format!("{path}.answer"),
                "分页生成题的占位答案须为字符串 0",
            ));
        }
        if tolerance != "0" {
            return Err(invalid(
                &format!("{path}.tolerance"),
                "分页生成题的容差只能省略或写字符串 0",
            ));
        }
    } else if base != 10 {
        if answer.contains('.') {
            return Err(invalid(
                &format!("{path}.answer"),
                "非十进制输入的标准答案须用十进制整数字符串表示",
            ));
        }
        if tolerance.bytes().any(|digit| !matches!(digit, b'.' | b'0')) {
            return Err(invalid(
                &format!("{path}.tolerance"),
                "非十进制输入的容差须为零",
            ));
        }
    }
    Ok(())
}

fn timing(q: &Value) -> &str {
    q["timing"].as_str().unwrap_or("submit")
}

pub(super) fn validate(q: &Value, path: &str) -> Result {
    let Some(parts) = q.get("parts").and_then(Value::as_array) else {
        return single(q, path);
    };
    let generated = q.get("generator").is_some();
    if generated && parts.len() != 2 {
        return Err(invalid(
            &format!("{path}.parts"),
            "分页生成题需要两个 number，依次填写页号与页内偏移",
        ));
    }
    let targets = list(&q["targets"]);
    for (i, part) in parts.iter().enumerate() {
        let key = format!("{path}.parts[{i}]");
        if !targets.contains(&part["target"]) {
            return Err(invalid(
                &format!("{key}.target"),
                "分项目标须在题目的 targets 中",
            ));
        }
        let kind = text(&part["kind"]);
        if generated && kind != "number" {
            return Err(invalid(
                &format!("{key}.kind"),
                "分页生成题的页号与页内偏移均须使用 number",
            ));
        }
        if review_mode(part).is_some() {
            if parts.len() != 1 {
                return Err(invalid(
                    &format!("{key}.kind"),
                    format!("{kind} 须单独成题，请将其移到另一道题中"),
                ));
            }
            if timing(q) != "submit" {
                return Err(invalid(
                    &format!("{path}.timing"),
                    format!("{kind} 只支持提交时确认，请省略 timing 或使用 submit"),
                ));
            }
        }
        match kind {
            "select" | "order" | "match" | "assemble" | "classify" | "place" | "mark" => {
                indices(part, &key, kind)?
            }
            "connect" => connect(part, &key)?,
            "adjust" => adjust(part, &key)?,
            "number" => numeric(part, &key, generated)?,
            "self-assess" if part.get("labels").is_some() => {
                options(part, "labels", &key)?;
            }
            "rubric" => {
                options(part, "criteria", &key)?;
            }
            _ => {}
        }
    }
    for (i, target) in targets.iter().enumerate() {
        if !parts.iter().any(|part| &part["target"] == target) {
            return Err(invalid(
                &format!("{path}.targets[{i}]"),
                "此目标缺少对应的作答分项",
            ));
        }
    }
    match timing(q) {
        "checkpoint" if parts.len() < 2 => Err(invalid(
            &format!("{path}.timing"),
            "分步判定至少需要两项作答",
        )),
        "immediate"
            if parts.len() != 1
                || parts[0]["kind"] != "select"
                || parts[0]["min"] != 1
                || parts[0]["max"] != 1 =>
        {
            Err(invalid(
                &format!("{path}.timing"),
                "即时判定仅支持一项 min 和 max 均为 1 的 select",
            ))
        }
        _ => Ok(()),
    }
}

pub(super) fn exam(q: &Value, path: &str) -> Result {
    let id = text(&q["id"]);
    if timing(q) != "submit" {
        return Err(invalid(
            path,
            format!("考试只支持提交时判定，请将题目 {id} 的 timing 改为 submit 或移除此题"),
        ));
    }
    if list(&q["parts"])
        .iter()
        .any(|part| review_mode(part).is_some())
    {
        return Err(invalid(
            path,
            format!("考试不能使用自评或对照题 {id}，请改为可独立判定的题目"),
        ));
    }
    Ok(())
}
