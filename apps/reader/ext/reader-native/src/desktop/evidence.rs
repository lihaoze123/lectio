//! Check that storage receives the exact answers being shown by the host.
//! Domain grading and replay are owned by learning/behavior.ts and drill-state.ts.
use super::*;
use std::collections::HashSet;

fn items(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}

pub(super) fn edition(state: &Value, entry: &Entry) -> bool {
    state["active"] == entry.id
        && state["progress"]
            .as_object()
            .is_some_and(|books| books.len() == 1)
        && state["progress"][&entry.id].is_object()
        && state.get("editionKey").is_none_or(|k| k == &entry.key)
}

pub(super) fn belongs(row: &Value, entry: &Entry) -> bool {
    row["book"] == entry.id
        && row["version"] == entry.version
        && matches!(row["mode"].as_str(), Some("daily" | "exam" | "assessment"))
}

// An examination cannot acquire feedback by saving only its draft. A free
// exercise uses the same shape, but intentionally has no journal entries.
pub(super) fn check_drafts(state: &Value, entry: &Entry, ids: &[String]) -> std::io::Result<()> {
    let mut needed = HashSet::new();
    for draft in items(&state["progress"][&entry.id]["drafts"]) {
        let drill = &draft["drill"];
        if drill["book"] != entry.id || drill["version"] != entry.version {
            return Err(std::io::Error::other(
                "学习记录中的草稿属于其他教材或版本。",
            ));
        }
        if drill["mode"] == "free" {
            continue;
        }
        let answers = items(&drill["answers"]);
        if drill["mode"] == "exam" {
            let finished = drill["exam"]["stage"] == "finished";
            if (finished
                && (answers.is_empty() || answers.len() != items(&drill["questions"]).len()))
                || (!finished && !answers.is_empty())
            {
                return Err(std::io::Error::other("学习记录中的交卷题数不完整。"));
            }
        }
        for answer in answers {
            needed.insert(answer["id"].as_str().unwrap_or_default());
        }
    }
    if !needed.is_empty() {
        for id in ids.iter().rev() {
            needed.remove(id.as_str());
            if needed.is_empty() {
                return Ok(());
            }
        }
        return Err(std::io::Error::other("学习记录中的正式作答缺少对应证据。"));
    }
    Ok(())
}

fn consistent_result(event: &Value) -> bool {
    let q = &event["question"];
    let parts = items(&q["parts"]);
    if parts.is_empty() {
        return event["grading"] == "single-choice-v1"
            && event["choice"]
                .as_u64()
                .is_some_and(|n| n < items(&q["options"]).len() as u64)
            && event["correct"] == (event["choice"] == q["correct"])
            && event.get("results").is_none()
            && event.get("work").is_none();
    }
    let results = items(&event["results"]);
    let values = items(&event["work"]["values"]);
    let locks = items(&event["work"]["locks"]);
    let checkpoints = if q["timing"] == "checkpoint" {
        parts.len() - 1
    } else {
        0
    };
    event["grading"] == "parts-v1"
        && event["choice"].is_null()
        && results.len() == parts.len()
        && values.len() == parts.len()
        && values.iter().all(|v| !v.is_null())
        && event["work"]["locks"].is_array()
        && locks.len() == checkpoints
        && locks.iter().all(Value::is_u64)
        && event["correct"] == results.iter().all(|v| v["correct"] == true)
        && parts
            .iter()
            .zip(results)
            .enumerate()
            .all(|(i, (part, result))| {
                use lectio_protocol::{ReviewMode, review_mode};
                let (source, possible) = match review_mode(part) {
                    Some(ReviewMode::SelfAssessed) => ("self", 2),
                    Some(ReviewMode::Unscored) => ("review", 0),
                    None => match part["kind"].as_str() {
                        Some("sequence") => ("fifo-faults-v1", 1),
                        Some("place" | "classify") => {
                            ("standard", items(&part["answer"]).len() as u64)
                        }
                        Some("match") => ("standard", items(&part["left"]).len() as u64),
                        _ => ("standard", 1),
                    },
                };
                result["part"] == i
                    && result["target"] == part["target"]
                    && result["source"] == source
                    && result["possible"] == possible
                    && result["earned"].as_u64().is_some_and(|score| {
                        score <= possible
                            && result["correct"] == (possible > 0 && score == possible)
                    })
            })
}

fn inline(book: &Value, progress: &Value, row: &Value) -> bool {
    let Some(id) = row["question"]["id"].as_str() else {
        return false;
    };
    let activity = &progress["activities"][id];
    row["index"] == 0
        && row["plan"] == format!("activity:{id}")
        && activity["id"] == row["session"]
        && activity["checked"] == true
        && activity["hint"].is_boolean()
        && activity.get("outsideHint").is_none_or(|v| v == true)
        && activity.get("seenAnswer").is_none_or(|v| v == true)
        && row["hint"] == (activity["hint"] == true || activity["outsideHint"] == true)
        && activity.get("seenAnswer") == row.get("seenAnswer")
        && ["choice", "work", "peek"]
            .iter()
            .all(|k| activity[*k] == row[*k])
        && activity.get("frozen").is_none_or(|q| q == &row["question"])
        && items(&book["lectures"])
            .iter()
            .flat_map(|l| items(&l["sections"]))
            .flat_map(|s| items(&s["blocks"]))
            .any(|b| b["kind"] == "activity" && b["question"] == id && b["record"] == true)
}

fn submitted(drill: &Value, row: &Value, i: usize) -> bool {
    let answer = &drill["answers"][i];
    drill["id"] == row["session"]
        && drill["mode"] == row["mode"]
        && drill["book"] == row["book"]
        && drill["version"] == row["version"]
        && drill["plan"]["id"] == row["plan"]
        && row["question"]["scope"] == "standalone"
        && drill["questions"][i] == row["question"]
        && [
            "id",
            "at",
            "hint",
            "peek",
            "seenAnswer",
            "choice",
            "work",
            "results",
            "correct",
        ]
        .iter()
        .all(|k| answer[*k] == row[*k])
}

fn matches_question(book: &Value, source: &Value, q: &Value) -> bool {
    if source.get("capture").is_some() {
        return q["captured"]["frames"]
            .as_u64()
            .and_then(|n| usize::try_from(n).ok())
            .and_then(|frames| lectio_protocol::fifo_capture(book, source, frames))
            .is_some_and(|expected| expected == *q);
    }
    if !source["generator"].is_object() {
        return source == q;
    }
    // The TS grader owns the wording and numeric judgement. Check that
    // stored page parameters and answers describe this same frozen instance.
    let Some(seed) = q["instance"]["seed"]
        .as_u64()
        .and_then(|n| u32::try_from(n).ok())
    else {
        return false;
    };
    let Some(size) = source["generator"]["pageSize"].as_u64().filter(|n| *n > 0) else {
        return false;
    };
    let word = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
    let address = (u64::from(word) * size * 32) >> 32;
    let mut expected = source.clone();
    expected["instance"] = source["generator"].clone();
    expected["instance"]["seed"] = json!(seed);
    expected["instance"]["address"] = json!(address);
    expected["parts"][0]["answer"] = json!((address / size).to_string());
    expected["parts"][1]["answer"] = json!((address % size).to_string());
    expected["prompt"] = q["prompt"].clone();
    expected == *q
}

pub(super) fn batch(book: &Value, progress: &Value, events: &[Value]) -> Outcome<()> {
    let Some(first) = events.first() else {
        return Ok(());
    };
    let exam = first["mode"] == "exam";
    let drill = &progress["drafts"][0]["drill"];
    let plan = items(&book["plans"])
        .iter()
        .find(|plan| plan["id"] == first["plan"]);
    if exam {
        let slots = plan
            .filter(|p| p["mode"] == "exam")
            .map(|p| &p["questions"]);
        if !slots
            .is_some_and(|q| items(q).len() == events.len() && q == &drill["plan"]["questions"])
            || drill["exam"]["stage"] != "finished"
            || drill["summary"] != true
            || items(&drill["exam"]["sheets"]).len() != events.len()
            || items(&drill["answers"]).len() != events.len()
            || items(&drill["questions"]).len() != events.len()
        {
            return Err("学习记录中的考试必须整卷提交。请核对答题卡。".into());
        }
    } else if events.len() != 1 || plan.is_some_and(|p| p["mode"] == "exam") {
        return Err("学习记录中的测评方式与题组不符。".into());
    }
    for (position, row) in events.iter().enumerate() {
        let session = row["session"].as_str().unwrap_or_default();
        let Some(i) = row["index"].as_u64().and_then(|n| usize::try_from(n).ok()) else {
            return Err("学习记录中的题号无效。".into());
        };
        let q = &row["question"];
        let authored = items(&book["questions"])
            .iter()
            .find(|item| item["id"] == q["id"]);
        if session.len() != 36
            || row["id"] != format!("{session}-{i}")
            || row["mode"] != first["mode"]
            || row["plan"] != first["plan"]
            || row["at"] != first["at"]
            || !row["at"].is_u64()
            || !row["hint"].is_boolean()
            || row["peek"] != false
            || !authored.is_some_and(|source| matches_question(book, source, q))
            || !consistent_result(row)
        {
            return Err("学习记录中的题目或分项得分不完整。请核对原题。".into());
        }
        let valid = if first["mode"] == "assessment" {
            inline(book, progress, row)
        } else if exam {
            i == position
                && row["hint"] == items(&drill["hinted"]).contains(&q["id"])
                && if items(&drill["revealed"]).contains(&q["id"]) {
                    row["seenAnswer"] == true
                } else {
                    row.get("seenAnswer").is_none()
                }
                && row["session"] == first["session"]
                && drill["plan"]["questions"][i] == q["id"]
                && drill["exam"]["sheets"][i]["choice"] == row["choice"]
                && drill["exam"]["sheets"][i]["work"] == row["work"]
                && submitted(drill, row, i)
        } else {
            drill["index"] == i && submitted(drill, row, i)
        };
        if !valid {
            return Err("学习记录与本次提交的作答不一致。请核对原题。".into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod binding_tests {
    use super::*;

    #[test]
    fn captured_question_is_reconstructed_from_the_verified_edition() {
        let book = json!({"lectures":[{"id":"pair","sections":[{"blocks":[
            {"kind":"trace","id":"ordered","sequence":[1,2,3,4,1,2,5],"frames":3}
        ]}]}]});
        let source = json!({
            "lecture":"pair","capture":{"kind":"fifo-victim-v1","trace":"ordered","at":6},
            "parts":[{"kind":"number","answer":"0"}]
        });
        let frozen = lectio_protocol::fifo_capture(&book, &source, 3).unwrap();
        assert!(matches_question(&book, &source, &frozen));
        assert!(!matches_question(&book, &source, &source));
        for (path, value) in [
            ("/captured/frames", json!(4)),
            ("/captured/queue/0", json!(1)),
            ("/captured/next", json!(6)),
            ("/parts/0/answer", json!("1")),
            ("/capture/trace", json!("different")),
        ] {
            let mut copy = frozen.clone();
            *copy.pointer_mut(path).unwrap() = value;
            assert!(!matches_question(&book, &source, &copy), "{path}");
        }
    }
}
