//! Native desktop library, with separate namespaces for the original experiments.
use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

mod desktop;
mod learning;
mod notation;
mod preview;

// This host opens only the bundled example, never a path supplied by a book.
const PACKAGE: &str = "lectio.virtual-memory";
const VERSION: &str = "0.1.0";

#[native_module("reader-native")]
fn native(registry: &mut Registry) {
    registry
        .module::<desktop::Desktop>()
        .module::<preview::Preview>()
        .module::<notation::Notation>()
        .module::<Practice>()
        .module::<learning::Learning>();
}

#[derive(Clone, Debug, PartialEq, JsObject, Serialize, Deserialize)]
pub struct Answer {
    pub text: String,
    pub correct: bool,
}

#[derive(Clone, Debug, PartialEq, JsObject, Serialize, Deserialize)]
pub struct Question {
    pub id: String,
    pub target: String,
    pub prompt: String,
    pub options: Vec<Answer>,
    pub explanation: String,
}

#[derive(Clone, Debug, PartialEq, JsObject)]
pub struct ResultView {
    pub attempt: u32,
    pub choice: u32,
    pub correct: bool,
}

#[derive(Serialize, Deserialize)]
struct Evidence {
    id: String,
    at: String,
    package: String,
    version: String,
    snapshot: Question,
    response: u32,
    attempt: u32,
    earned: u8,
}

fn result(question: &Question, choice: u32, attempt: u32) -> io::Result<ResultView> {
    let answer = question
        .options
        .get(choice as usize)
        .ok_or_else(|| io::Error::other("无效的选项"))?;
    Ok(ResultView {
        attempt,
        choice,
        correct: answer.correct,
    })
}

// One local exercise. Only a finalized response is appended. Treat a changed
// manuscript as a new question, leaving the original snapshots intact.
fn journal(
    path: &Path,
    question: Question,
    submit: Option<(u32, u32)>,
) -> io::Result<Option<ResultView>> {
    if question.options.len() < 2 || question.options.iter().filter(|a| a.correct).count() != 1 {
        return Err(io::Error::other("题目需要唯一正确答案"));
    }
    if submit.is_some() {
        fs::create_dir_all(path.parent().unwrap())?;
    }
    let mut file = match OpenOptions::new()
        .read(true)
        .append(submit.is_some())
        .create(submit.is_some())
        .open(path)
    {
        Ok(f) => f,
        Err(e) if submit.is_none() && e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let _guard = learning::DirectoryLock::lock_file(file.try_clone()?, "记录正在使用中，请重试")?;
    let mut text = String::new();
    file.read_to_string(&mut text)?;
    if !text.is_empty() && !text.ends_with('\n') {
        return Err(io::Error::other("末条记录不完整，已停止追加"));
    }
    let mut last = None;
    let mut count = 0;
    for (i, line) in text.lines().enumerate() {
        let saved: Evidence = serde_json::from_str(line)
            .map_err(|_| io::Error::other(format!("第 {} 条记录损坏", i + 1)))?;
        if saved.package == PACKAGE && saved.version == VERSION && saved.snapshot == question {
            let entry = result(&question, saved.response, saved.attempt)?;
            if saved.attempt != count + 1 || saved.earned != u8::from(entry.correct) {
                return Err(io::Error::other("尝试次数或评分不一致"));
            }
            count = saved.attempt;
            last = Some(entry);
        }
    }
    let Some((choice, expected)) = submit else {
        return Ok(last);
    };
    // A stale window or a replay of the same click cannot create another attempt.
    if count != expected {
        return Err(io::Error::other("记录有更新，请重新读取"));
    }
    let entry = result(&question, choice, count + 1)?;
    let event = Evidence {
        id: format!("local-{}", text.lines().count() + 1),
        at: chrono::Utc::now().to_rfc3339(),
        package: PACKAGE.into(),
        version: VERSION.into(),
        snapshot: question,
        response: choice,
        attempt: entry.attempt,
        earned: u8::from(entry.correct),
    };
    let mut bytes = serde_json::to_vec(&event)?;
    bytes.push(b'\n');
    file.write_all(&bytes)?;
    file.sync_data()?;
    Ok(Some(entry))
}

fn journal_path() -> Result<PathBuf, String> {
    nsh_core::data_dir()
        .map(|p| p.join("prototype").join("attempts.jsonl"))
        .ok_or_else(|| "无法访问应用数据目录".into())
}

/// Local single-choice practice for the built-in lecture.
#[module]
pub struct Practice;

#[module]
impl Practice {
    /// Read the last submission matching this exact question snapshot.
    pub async fn latest(question: Question) -> Result<Option<ResultView>, String> {
        let path = journal_path()?;
        blocking(move || journal(&path, question, None))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())
    }

    /// Grade and append one response, checking the previous attempt number.
    pub async fn submit(
        question: Question,
        choice: u32,
        previous: u32,
    ) -> Result<ResultView, String> {
        let path = journal_path()?;
        blocking(move || journal(&path, question, Some((choice, previous))))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "没有写入记录".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_confirmed_responses_are_appended() {
        let question = Question {
            id: "fifo-test".into(),
            target: "belady".into(),
            prompt: "更多页框一定更好吗？".into(),
            options: vec![
                Answer {
                    text: "是".into(),
                    correct: false,
                },
                Answer {
                    text: "否".into(),
                    correct: true,
                },
            ],
            explanation: "存在反例".into(),
        };
        let dir = std::env::temp_dir().join(format!(
            "lectio-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_micros()
        ));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("attempts.jsonl");
        let run = |args| journal(&path, question.clone(), args);

        assert_eq!(run(None).unwrap(), None);
        assert!(!path.exists());
        let first = run(Some((0, 0))).unwrap().unwrap();
        assert!(!first.correct);
        assert!(run(Some((0, 0))).is_err()); // stale window
        assert!(run(Some((2, 1))).is_err()); // out of bounds
        assert_eq!(run(None).unwrap(), Some(first));
        let second = run(Some((1, 1))).unwrap().unwrap();
        assert!(second.correct);
        assert_eq!(second.attempt, 2);
        assert_eq!(run(None).unwrap(), Some(second));
        let mut revised = question.clone();
        revised.prompt.push('!');
        assert_eq!(journal(&path, revised, None).unwrap(), None);

        let mut data = fs::read_to_string(&path).unwrap();
        assert_eq!(data.lines().count(), 2);
        data.push_str("{\"id\":");
        fs::write(&path, &data).unwrap();
        assert!(run(None).is_err());
        assert!(run(Some((1, 2))).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), data);
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
