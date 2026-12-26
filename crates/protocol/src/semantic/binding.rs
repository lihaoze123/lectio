//! Only two writable ports are public. References alias one value, never a
//! whole simulation. Neither declaration order nor page identities imply a link.
use super::{Catalog, HashMap, PackageError, Value, invalid, list, text};
use serde_json::json;

type Result = std::result::Result<(), PackageError>;

pub(super) fn lecture(sections: &[Value], path: &str, catalog: &Catalog<'_>) -> Result {
    let mut traces = Vec::new();
    let mut ids = HashMap::new();
    let mut captures = Vec::new();
    for (s, section) in sections.iter().enumerate() {
        for (b, block) in list(&section["blocks"]).iter().enumerate() {
            if block["kind"] == "trace" {
                ids.insert(text(&block["id"]), traces.len());
                traces.push((block, format!("{path}.sections[{s}].blocks[{b}].bind")));
            } else if block["kind"] == "activity"
                && let Some(&i) = catalog.question_ids.get(text(&block["question"]))
                && let Some(spec) = catalog.questions[i].get("capture")
            {
                captures.push((i, spec));
            }
        }
    }
    for (block, path) in &traces {
        if block["bind"].as_object().is_some_and(|m| m.is_empty()) {
            return Err(invalid(
                path,
                "请指定要同步的 step 或 frames，独立推演请省略 bind",
            ));
        }
    }
    for field in ["step", "frames"] {
        let mut edges = vec![None; traces.len()];
        for (i, (block, path)) in traces.iter().enumerate() {
            let Some(port) = block["bind"].get(field) else {
                continue;
            };
            let path = format!("{path}.{field}");
            let target = text(&port["trace"]);
            let Some(&j) = ids.get(target) else {
                return Err(invalid(
                    &format!("{path}.trace"),
                    format!("本讲义中没有轨迹 {target}，请核对 Trace 的 id"),
                ));
            };
            if port["field"] != field {
                return Err(invalid(
                    &format!("{path}.field"),
                    format!("类型不匹配，{field} 只能绑定另一条轨迹的 {field}"),
                ));
            }
            let source = traces[j].0;
            if field == "step" && list(&source["sequence"]).len() != list(&block["sequence"]).len()
            {
                return Err(invalid(
                    &format!("{path}.trace"),
                    "同步步骤的范围不同，请让两条访问序列等长，或只同步页框数",
                ));
            }
            if field == "frames" && source["frames"] != block["frames"] {
                return Err(invalid(
                    &format!("{path}.trace"),
                    "同步页框数的初值不同，请让 frames 一致，或只同步步骤",
                ));
            }
            edges[i] = Some(j);
        }

        // Follow each chain once. An unbounded recursive walk is unsafe on
        // untrusted input. Edges on different ports cannot close a cycle.
        let mut visits = vec![0; traces.len()];
        for start in 0..traces.len() {
            let mut pos = start;
            while visits[pos] == 0 {
                visits[pos] = start + 1;
                let Some(next) = edges[pos] else { break };
                if visits[next] == start + 1 {
                    let (block, path) = &traces[pos];
                    let id = text(&block["id"]);
                    let to = text(&traces[next].0["id"]);
                    return Err(invalid(
                        &format!("{path}.{field}.trace"),
                        format!(
                            "{id} 到 {to} 的 {field} 绑定形成循环。删除这条绑定，共享值已可双向操作"
                        ),
                    ));
                }
                pos = next;
            }
        }
    }
    for (i, spec) in captures {
        let path = format!("book.questions[{i}].capture");
        let target = text(&spec["trace"]);
        let Some(&j) = ids.get(target) else {
            return Err(invalid(
                &format!("{path}.trace"),
                format!("本讲义中没有轨迹 {target}，请核对 Trace 的 id"),
            ));
        };
        let sequence = list(&traces[j].0["sequence"]);
        for frames in [3, 4] {
            if snapshot(sequence, spec, frames).is_none() {
                return Err(invalid(
                    &format!("{path}.at"),
                    format!(
                        "用 {frames} 个页框时下一步没有换出页。请选择三框、四框都已满且下一步都缺页的位置"
                    ),
                ));
            }
        }
    }
    Ok(())
}

pub(super) fn question(q: &Value, path: &str) -> Result {
    if q.get("capture").is_none() {
        return Ok(());
    }
    let fail = |suffix: &str, reason| invalid(&format!("{path}.{suffix}"), reason);
    if q["scope"] != "inline" {
        return Err(fail("scope", "引用实验的测评须放回讲义，请设为 inline"));
    }
    if q.get("generator").is_some() {
        return Err(fail("generator", "已有 capture，不可同时使用 generator"));
    }
    let [part] = list(&q["parts"]) else {
        return Err(fail("parts", "预测换出页需要且只需一项 number"));
    };
    if part["kind"] != "number" {
        return Err(fail("parts[0].kind", "换出页号须使用 number 作答"));
    }
    if part["answer"] != "0" {
        return Err(fail(
            "parts[0].answer",
            "答案由冻结队列确定，发行包只允许占位字符串 0",
        ));
    }
    if part.get("base").is_some_and(|n| n != 10) {
        return Err(fail(
            "parts[0].base",
            "换出页号使用十进制，请省略 base 或设为 10",
        ));
    }
    if part.get("tolerance").is_some_and(|n| n != "0") {
        return Err(fail(
            "parts[0].tolerance",
            "页号必须准确，请省略 tolerance 或设为字符串 0",
        ));
    }
    Ok(())
}

// Reconstruct the queue from a verified source. At is the number of accesses
// already completed. It must not point past the last available next access.
fn snapshot(sequence: &[Value], spec: &Value, frames: usize) -> Option<Value> {
    if !matches!(frames, 3 | 4) || spec["kind"] != "fifo-victim-v1" {
        return None;
    }
    let at = usize::try_from(spec["at"].as_u64()?).ok()?;
    let next = sequence.get(at)?.as_u64()?;
    let mut queue = Vec::with_capacity(frames);
    for page in &sequence[..at] {
        let page = page.as_u64()?;
        if !queue.contains(&page) {
            if queue.len() == frames {
                queue.remove(0);
            }
            queue.push(page);
        }
    }
    if queue.len() != frames || queue.contains(&next) {
        return None;
    }
    Some(json!({"frames":frames, "queue":queue, "next":next}))
}

/// Recreate a validated inline question for replay or independent verification.
/// Only the selected capacity comes from the reader. All other values are
/// derived from the source lecture and its declared capture point.
pub fn fifo_capture(book: &Value, question: &Value, frames: usize) -> Option<Value> {
    let spec = question.get("capture")?;
    let lecture = list(&book["lectures"])
        .iter()
        .find(|l| l["id"] == question["lecture"])?;
    let trace = list(&lecture["sections"])
        .iter()
        .flat_map(|s| list(&s["blocks"]))
        .find(|b| b["kind"] == "trace" && b["id"] == spec["trace"])?;
    let frozen = snapshot(list(&trace["sequence"]), spec, frames)?;
    let mut result = question.clone();
    *result.get_mut("parts")?.get_mut(0)?.get_mut("answer")? =
        json!(frozen["queue"][0].to_string());
    result["captured"] = frozen;
    Some(result)
}
