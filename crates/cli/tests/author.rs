//! Exercise the actual command line, file system boundaries and shared package validator.
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{fs, os::unix::fs::symlink, path::Path, process::Command};
use tempfile::{TempDir, tempdir};

#[path = "author/assertion_fields.rs"]
mod assertion_fields;
#[path = "author/bindings.rs"]
mod bindings;
#[path = "author/responses.rs"]
mod responses;

const EXE: &str = env!("CARGO_BIN_EXE_lectio");
const LESSON: &str = "lectures/queue.mdx";
const BOOK: &str = "test.author.lectio";

fn invoke(root: &Path, argv: &[&str], exit: i32) -> Value {
    let output = Command::new(EXE)
        .args(argv)
        .arg("--json")
        .current_dir(root)
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(exit), "args={argv:?} {output:?}");
    assert!(output.stderr.is_empty(), "{output:?}");
    let result: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(result["ok"], exit == 0);
    result
}
fn ok(root: &Path, argv: &[&str]) -> Value {
    invoke(root, argv, 0)
}
fn fail(root: &Path, argv: &[&str]) -> Value {
    invoke(root, argv, 1)["diagnostics"][0].clone()
}
fn demo() -> TempDir {
    let d = tempdir().unwrap();
    ok(
        d.path(),
        &["init", "--id", "test.author", "--title", "离线实验"],
    );
    d
}
fn read(root: &Path, file: &str) -> Value {
    serde_json::from_slice(&fs::read(root.join(file)).unwrap()).unwrap()
}
fn write(root: &Path, file: &str, value: &Value) {
    fs::write(root.join(file), serde_json::to_vec_pretty(value).unwrap()).unwrap();
}
fn append(root: &Path, s: &str) {
    let path = root.join(LESSON);
    let mut text = fs::read_to_string(&path).unwrap();
    text.push_str("\n\n");
    text.push_str(s);
    fs::write(path, text).unwrap();
}

#[test]
fn template_checks_tests_inspects_and_builds_offline() {
    let d = demo();
    let root = d.path();
    fs::write(root.join("sources/original.txt"), "fixture-source-only").unwrap();
    fs::write(root.join("assets/unused.png"), "fixture-unlisted").unwrap();
    fs::write(root.join("lectures/extra.mdx"), "import extra").unwrap();
    let checked = ok(root, &["check"]);
    assert_eq!(checked["diagnostics"], json!([]));
    assert_eq!(checked["counts"]["predictions"], 1);
    assert_eq!(checked["counts"]["assessedInline"], 0);
    assert_eq!(
        checked["concepts"][0]["objectives"][0]["coverage"]["standalone"],
        json!(["first-out"])
    );
    assert_eq!(ok(root, &["test"])["assertions"], 3);
    assert!(!root.join(BOOK).exists());
    ok(root, &["build"]);
    let bytes = fs::read(root.join(BOOK)).unwrap();
    let text = std::str::from_utf8(&bytes).unwrap();
    for marker in [
        "fixture-",
        "import extra",
        "tests.json",
        "authors-test",
        "queue.mdx",
        "sources/",
        "tests",
        "location",
    ] {
        assert!(!text.contains(marker));
    }
    let parsed = lectio_protocol::parse_package(&bytes).unwrap();
    assert_eq!(parsed["manifest"]["title"], "离线实验");
    assert_eq!(parsed["book"]["path"], json!([{"concept":"fifo"}]));
    ok(root, &["build"]);
    assert_eq!(bytes, fs::read(root.join(BOOK)).unwrap());
    let elsewhere = tempdir().unwrap();
    fs::copy(root.join(BOOK), elsewhere.path().join("移动后.lectio")).unwrap();
    let inspected = ok(elsewhere.path(), &["inspect", "移动后.lectio"]);
    assert_eq!(inspected["counts"], checked["counts"]);
    assert_eq!(inspected["manifest"], checked["manifest"]);
    let legacy = Command::new(EXE)
        .args(["inspect", "manifest.json"])
        .current_dir(root)
        .output()
        .unwrap();
    assert!(legacy.status.success());
    assert_eq!(
        serde_json::from_slice::<Value>(&legacy.stdout).unwrap(),
        checked["manifest"]
    );
}

#[test]
fn minimal_project_and_readable_warnings() {
    let d = tempdir().unwrap();
    let root = d.path();
    ok(root, &["init", "小 书", "--minimal"]);
    let result = ok(root, &["check", "小 书"]);
    let issue = &result["diagnostics"][0];
    assert_eq!(issue["code"], "UNCOVERED_CONCEPT");
    assert_eq!(issue["severity"], "warning");
    assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
    assert!(issue["line"].as_u64().unwrap() > 1);
    assert_eq!(ok(root, &["test", "小 书"])["assertions"], 0);
    ok(root, &["build", "小 书", "-o", "只有讲义.lectio"]);
    let data = read(root, "只有讲义.lectio");
    assert_eq!(data["book"]["questions"], json!([]));
    assert_eq!(data["book"]["plans"], json!([]));
    assert_eq!(data["assets"], json!([]));
}

#[test]
fn test_assertions_are_independent_and_local() {
    let d = demo();
    let root = d.path();
    let mut tests = read(root, "tests.json");
    tests["answers"][0]["expected"] = json!("页面 4");
    write(root, "tests.json", &tests);
    let issue = fail(root, &["test"]);
    assert_eq!(issue["code"], "TEST_FAILED");
    assert_eq!(issue["path"], "tests.answers[0]");
    assert!(issue["message"].as_str().unwrap().contains("页面 2"));
    ok(root, &["check"]);
    tests["answers"] = json!([]);
    tests["traces"][1]["faults"] = json!(8);
    write(root, "tests.json", &tests);
    assert_eq!(fail(root, &["test"])["path"], "tests.traces[1]");
}

#[test]
fn escapes_unknown_fields_and_non_json_attributes_fail_at_source() {
    for (s, code) in [
        ("import x from 'evil.js'", "DYNAMIC_VALUE"),
        ("export const x=42", "DYNAMIC_VALUE"),
        ("{process.exit(1)}", "DYNAMIC_VALUE"),
        ("正文{1 + 1}", "DYNAMIC_VALUE"),
        ("<Cite {...props} />", "DYNAMIC_VALUE"),
        ("<Trace frames={2+1} />", "DYNAMIC_VALUE"),
        ("<Reflect criteria={[\"a\",alert()]} />", "DYNAMIC_VALUE"),
        (
            "<Cite citation=\"a\" citation=\"b\" />",
            "INVALID_ATTRIBUTE",
        ),
        ("<Cite kind=\"text\" />", "INVALID_ATTRIBUTE"),
        ("<script>throw 1</script>", "INLINE"),
        ("<Other />", "UNKNOWN_COMPONENT"),
        ("<Cite onClick=\"a\" />", "INVALID_ATTRIBUTE"),
        ("![图](./private.png)", "LINK"),
        ("[点击](https://example.org)", "LINK"),
    ] {
        let d = demo();
        let root = d.path();
        fs::write(root.join(LESSON), format!("# 课\n\n## order 顺序\n\n{s}\n")).unwrap();
        let issue = fail(root, &["check"]);
        assert_eq!(issue["code"], code, "{s}: {issue}");
        assert_eq!(issue["line"], 5, "{s}: {issue}");
        assert!(issue["file"].as_str().unwrap().ends_with(LESSON));
    }
}

#[test]
fn locator_points_to_mdx_and_json_including_duplicate_members() {
    let d = demo();
    let root = d.path();
    append(root, "查看[缺失术语](#missing)。");
    let issue = fail(root, &["check"]);
    assert_eq!(issue["code"], "INVALID_PACKAGE");
    assert!(issue["file"].as_str().unwrap().ends_with(LESSON), "{issue}");
    assert!(issue["line"].as_u64().unwrap() > 10);
    let mut b = read(root, "book.json");
    b["lectures"][0]["teaches"]["absent"] = json!(["fifo"]);
    write(root, "book.json", &b);
    let issue = fail(root, &["check"]);
    assert_eq!(issue["code"], "MISSING_ANCHOR");
    assert!(issue["line"].as_u64().unwrap() > 1);
    assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
    assert!(issue["related"]["file"].as_str().unwrap().ends_with(LESSON));
    assert!(issue["related"].get("line").is_none());
    fs::write(
        root.join("book.json"),
        "{\n \"标题\":\"中文\",\n \"标题\":\"重复\"\n}",
    )
    .unwrap();
    let issue = fail(root, &["check"]);
    assert_eq!(issue["code"], "INVALID_JSON");
    assert_eq!(issue["line"], 3);
}

#[test]
fn pasted_controls_in_strings_point_to_the_paste_in_each_json_document() {
    let d = demo();
    let root = d.path();
    ok(root, &["build"]);
    let package = fs::read(root.join(BOOK)).unwrap();
    let prefix = r#"{
    "前文": "转义\n和引号\"及反斜杠\\",
    "正文": "甲🌱乙"#;
    let column = prefix.lines().last().unwrap().chars().count() + 1;
    for file in ["manifest.json", "book.json", "tests.json", "bad.lectio"] {
        let path = root.join(file);
        let original = fs::read(&path).ok();
        for (control, hint) in [
            ("\n", "改为单行"),
            ("\r\n", "改为单行"),
            ("\t", "制表符"),
            ("\0", "U+0000"),
        ] {
            fs::write(&path, format!("{prefix}{control}丙\n丁\"}}")).unwrap();
            let (code, issues) = if file == "bad.lectio" {
                (
                    "PACKAGE_JSON",
                    vec![fail(root, &["inspect", "--package", file])],
                )
            } else {
                (
                    "INVALID_JSON",
                    vec![fail(root, &["test"]), fail(root, &["build"])],
                )
            };
            for issue in issues {
                assert_eq!(issue["code"], code, "{issue}");
                assert!(issue["file"].as_str().unwrap().ends_with(file));
                assert_eq!(issue["line"], 3, "{issue}");
                assert_eq!(issue["column"], column, "{issue}");
                assert!(issue["message"].as_str().unwrap().contains(hint), "{issue}");
            }
        }
        if let Some(bytes) = original {
            fs::write(path, bytes).unwrap();
        }
    }
    assert_eq!(fs::read(root.join(BOOK)).unwrap(), package);
    // An earlier syntax error must take precedence over a later raw newline.
    fs::write(
        root.join("tests.json"),
        "{\n\"key\": \"\\q\",\n\"后文\": \"一\n二\"}",
    )
    .unwrap();
    assert_eq!(fail(root, &["test"])["line"], 2);
}

#[test]
fn missing_anchors_point_to_both_the_declaration_and_the_relevant_heading() {
    let d = demo();
    let root = d.path();
    let original = fs::read_to_string(root.join(LESSON)).unwrap();
    // An extra review section and a heading inside a code block do not
    // obscure the malformed anchor or create fictitious heading locations.
    let text = format!(
        "# 示范\n\n## recap 复习\n\n```\n## ? 代码\n```\n\n## ? 顺序\n\n{}",
        original
            .split_once("## order 命中会改变队列吗？")
            .unwrap()
            .1
            .trim_start()
    );
    fs::write(root.join(LESSON), text.replace('\n', "\r\n")).unwrap();
    for cmd in ["check", "test", "build", "inspect"] {
        let issue = fail(root, &[cmd]);
        assert_eq!(issue["code"], "MISSING_ANCHOR");
        assert_eq!(issue["path"], "book.lectures[0].teaches.order");
        assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
        assert_eq!(
            (issue["line"].as_u64(), issue["column"].as_u64()),
            (Some(8), Some(29))
        );
        assert!(
            issue["message"]
                .as_str()
                .unwrap()
                .contains("lectures/queue.mdx:9:4")
        );
        assert!(issue["related"]["file"].as_str().unwrap().ends_with(LESSON));
        assert_eq!(issue["related"]["line"], 9);
        assert_eq!(issue["related"]["column"], 4);
    }
    assert!(!root.join(BOOK).exists());
    fs::write(
        root.join(LESSON),
        text.replace("## ? 顺序", "## other 顺序"),
    )
    .unwrap();
    let ambiguous = fail(root, &["check"]);
    assert!(ambiguous["related"].get("line").is_none());
    assert!(ambiguous["message"].as_str().unwrap().contains(LESSON));
    fs::write(root.join(LESSON), original).unwrap();
    ok(root, &["check"]);

    // A misspelled book.json key must keep the manifest-side token even
    // when the manuscript is valid, including the Markdown-only template.
    ok(root, &["init", "notes", "--minimal"]);
    let mut book = read(root, "notes/book.json");
    book["lectures"][0]["teaches"] = json!({"exmple":["observe"]});
    write(root, "notes/book.json", &book);
    let issue = fail(root, &["check", "notes"]);
    assert_eq!(issue["path"], "book.lectures[0].teaches.exmple");
    assert!(issue["file"].as_str().unwrap().ends_with("notes/book.json"));
    assert!(
        issue["related"]["file"]
            .as_str()
            .unwrap()
            .ends_with("notes/lectures/intro.md")
    );
    assert_eq!(issue["related"]["line"], 3);
    let message = issue["message"].as_str().unwrap();
    assert!(message.contains("## exmple") && message.contains("## example"));
}

#[test]
fn file_boundaries_and_safe_rebuild() {
    let d = demo();
    let root = d.path();
    assert_eq!(fail(root, &["init"])["code"], "NONEMPTY_DIRECTORY");
    assert_eq!(
        invoke(root, &["build", "--unknown"], 2)["diagnostics"][0]["code"],
        "USAGE"
    );
    ok(root, &["build"]);
    let previous = fs::read(root.join(BOOK)).unwrap();
    fs::write(root.join("mine.lectio"), b"keep").unwrap();
    assert_eq!(
        fail(root, &["build", "-o", "mine.lectio"])["code"],
        "OUTPUT_EXISTS"
    );
    assert_eq!(fs::read(root.join("mine.lectio")).unwrap(), b"keep");
    symlink(root.join(BOOK), root.join("shortcut.lectio")).unwrap();
    assert_eq!(
        fail(root, &["build", "-o", "shortcut.lectio"])["code"],
        "OUTPUT_EXISTS"
    );
    assert_eq!(
        fail(root, &["build", "-o", "book.json"])["code"],
        "OUTPUT_PATH"
    );
    append(root, "<Trace frames={3 + 1} />");
    fail(root, &["build"]);
    assert_eq!(previous, fs::read(root.join(BOOK)).unwrap());
    fs::rename(root.join("lectures"), root.join("external")).unwrap();
    symlink("external", root.join("lectures")).unwrap();
    assert_eq!(fail(root, &["check"])["code"], "READ_FAILED");
}

#[test]
fn reject_traversal_symlinks_and_oversize_before_loading_assets() {
    let d = demo();
    let root = d.path();
    let mut book = read(root, "book.json");
    for invalid in [
        "../sources/original.png",
        "/etc/passwd",
        "nested/a.png",
        "a\\pic.png",
        "icon.svg",
        ".hidden.png",
    ] {
        book["assets"] = json!([{"id":"pic","file":invalid}]);
        write(root, "book.json", &book);
        assert_eq!(fail(root, &["check"])["code"], "INVALID_ASSET", "{invalid}");
    }
    book["assets"] = json!([{"id":"pic","file":"pic.png"}]);
    write(root, "book.json", &book);
    let path = root.join("assets/pic.png");
    symlink("../book.json", &path).unwrap();
    assert_eq!(fail(root, &["check"])["code"], "READ_FAILED");
    fs::remove_file(&path).unwrap();
    fs::File::create_new(path)
        .unwrap()
        .set_len(4 * 1024 * 1024 + 1)
        .unwrap();
    assert_eq!(fail(root, &["check"])["code"], "INPUT_LIMIT");
}

#[test]
fn supports_declared_images_math_code_steps_citations_and_fallback() {
    let d = demo();
    let root = d.path();
    const PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    fs::write(root.join("assets/图.png"), STANDARD.decode(PNG).unwrap()).unwrap();
    let mut b = read(root, "book.json");
    b["assets"] = json!([{"id":"pic","file":"图.png"}]);
    b["citations"] = json!([{"id":"origin","title":"人工推演","locator":"第 4 步"}]);
    write(root, "book.json", &b);
    append(
        root,
        r#"<Figure asset="pic" alt="单像素测试图" />

<Steps trace="demo" steps={[{"at":4,"caption":"命中"}]} />

<Reflect prompt="谁先离开？" answer="最早装入的页。" criteria={["说明理由"]} />

<Cite citation="origin" />

<Fallback capability="3D" alt="队列从左到右表示装入顺序。" />

看[出处](#cite:origin)和 `fifo`，计算 $1+2$。

$$
1+2=3
$$

```js
import x from "./never.js";
```"#,
    );
    let result = ok(root, &["build"]);
    assert_eq!(result["diagnostics"][0]["code"], "FALLBACK");
    assert_eq!(result["diagnostics"][1]["code"], "REVIEW_ASSESSMENT");
    let package = read(root, BOOK);
    assert_eq!(
        package["assets"][0],
        json!({"id":"pic","mime":"image/png","data":PNG})
    );
    let blocks = package["book"]["lectures"][0]["sections"][0]["blocks"]
        .as_array()
        .unwrap();
    assert_eq!(blocks.last().unwrap()["kind"], "code");
    assert!(blocks.iter().any(|v| v["kind"] == "math"));
}

#[test]
fn independent_objectives_have_distinct_warnings_and_predictions_do_not_fill_gaps() {
    let d = demo();
    let root = d.path();
    let mut b = read(root, "book.json");
    b["questions"][0]["scope"] = json!("inline");
    b["plans"] = json!([]);
    b["concepts"][0]["objectives"] = json!(["choose-victim", "explain-hit"]);
    write(root, "book.json", &b);
    let result = ok(root, &["check"]);
    assert_eq!(result["diagnostics"].as_array().unwrap().len(), 3);
    assert_eq!(result["diagnostics"][2]["code"], "UNCOVERED_OBJECTIVE");
    let path = root.join(LESSON);
    fs::write(
        &path,
        fs::read_to_string(&path)
            .unwrap()
            .replace("record={false}", "record={true}"),
    )
    .unwrap();
    let result = ok(root, &["check"]);
    assert_eq!(result["diagnostics"].as_array().unwrap().len(), 1);
    assert_eq!(
        result["diagnostics"][0]["path"],
        "book.concepts[0].objectives[1]"
    );
    assert_eq!(result["counts"]["assessedInline"], 1);
}

#[test]
fn multi_lecture_topology_mentions_and_stress() {
    let d = demo();
    let root = d.path();
    let mut lectures = vec![];
    let mut concepts = vec![];
    for i in 0..50 {
        let id = format!("lesson-{i}");
        let taught: Vec<_> = (0..6).map(|j| format!("term-{}", 6 * i + j)).collect();
        lectures.push(json!({"id":id,"title":format!("第 {} 节",i+1),"teaches":{"main":taught}}));
        for term in taught {
            concepts.push(
                json!({"id":term,"title":"同名术语","definition":format!("定义在第 {} 节",i+1)}),
            );
        }
        fs::write(
            root.join(format!("lectures/{id}.mdx")),
            format!(
                "# 第 {} 讲\n\n## main 带有相同标题的段落\n\n引用[另一节的概念](#term-{})。",
                i + 1,
                (i * 6 + 6) % 300
            ),
        )
        .unwrap();
    }
    concepts[0]["requires"] = json!(["term-299"]);
    let mut b =
        json!({"author":"压力样本","subtitle":"跨度检查","lectures":lectures,"concepts":concepts});
    b["questions"] = json!([{"id":"pressure","lecture":"lesson-0","anchor":"main","targets":["term-0"],"scope":"standalone","prompt":"术语 0 在第几节定义？","options":["第 1 节","第 50 节"],"correct":0,"feedback":["首节给出了定义。","最后一节只提及它。"],"hint":"查看第一节的术语表。","explanation":"它在第一节有定义，在第五十节被提及。"}]);
    write(root, "book.json", &b);
    let stale = fail(root, &["build"]);
    assert_eq!(stale["code"], "TEST_FAILED");
    assert_eq!(stale["path"], "tests.answers[0]");
    assert!(!root.join(BOOK).exists());
    write(
        root,
        "tests.json",
        &json!({"answers":[{"question":"pressure","expected":"第 1 节"}]}),
    );
    let result = ok(root, &["build"]);
    assert_eq!(result["assertions"], 1);
    assert_eq!(result["counts"]["lectures"], 50);
    assert_eq!(result["counts"]["concepts"], 300);
    assert_eq!(result["path"][299]["concept"], "term-0");
    assert_eq!(
        result["concepts"][0]["coverage"]["mentionedAt"],
        json!(["lesson-49/main"])
    );
    b["concepts"][299]["requires"] = json!(["term-0"]);
    write(root, "book.json", &b);
    assert_eq!(fail(root, &["build"])["code"], "INVALID_PACKAGE");
}

fn plain(root: &Path, argv: &[&str]) -> String {
    let result = Command::new(EXE)
        .args(argv)
        .current_dir(root)
        .output()
        .unwrap();
    assert!(result.status.success(), "{result:?}");
    format!(
        "{}{}",
        String::from_utf8(result.stdout).unwrap(),
        String::from_utf8(result.stderr).unwrap()
    )
}

#[test]
fn build_runs_assertions_before_writing_or_replacing_any_file() {
    let d = demo();
    let root = d.path();
    assert_eq!(ok(root, &["build"])["assertions"], 3);
    let previous = fs::read(root.join(BOOK)).unwrap();
    let mut b = read(root, "book.json");
    b["questions"][0]["correct"] = json!(1);
    write(root, "book.json", &b);
    ok(root, &["check"]);
    for args in [&["test"][..], &["build"], &["build", "-o", "other.lectio"]] {
        let issue = fail(root, args);
        assert_eq!(issue["code"], "TEST_FAILED");
        assert_eq!(issue["path"], "tests.answers[0]");
    }
    assert!(!root.join("other.lectio").exists());
    assert_eq!(fs::read(root.join(BOOK)).unwrap(), previous);
    fs::write(root.join("tests.json"), "[]").unwrap();
    assert_eq!(fail(root, &["build"])["code"], "TEST_FAILED");
    assert_eq!(fs::read(root.join(BOOK)).unwrap(), previous);
}

#[test]
fn reports_same_stem_and_unlisted_drafts_without_reading_them() {
    let d = demo();
    let root = d.path();
    fs::write(root.join("lectures/queue.md"), "另一个格式的稿件").unwrap();
    fs::write(root.join("lectures/future.mdx"), [0xff, 0xfe]).unwrap();
    let checked = ok(root, &["check"]);
    assert_eq!(checked["diagnostics"][0]["code"], "DUPLICATE_FORMAT");
    assert_eq!(checked["info"][0]["code"], "UNLISTED_LECTURE");
    let text = plain(root, &["build"]);
    for needle in [
        "采用 lectures/queue.mdx",
        "忽略 lectures/queue.md",
        "format",
        "lectures/future.mdx",
    ] {
        assert!(text.contains(needle), "{text}");
    }
    assert!(
        !fs::read_to_string(root.join(BOOK))
            .unwrap()
            .contains("另一个格式")
    );
    fs::remove_file(root.join(LESSON)).unwrap();
    let issue = fail(root, &["check"]);
    assert_eq!(issue["code"], "MISSING_LECTURE");
    assert!(issue["message"].as_str().unwrap().contains("queue.md"));
    assert!(issue["message"].as_str().unwrap().contains("format"));
    assert!(issue.get("line").is_none());
}

#[test]
fn source_columns_count_unicode_characters_in_markdown_and_json() {
    let d = demo();
    let root = d.path();
    append(root, "我今天给大家开一节调色课[配比](#bad)");
    let e = fail(root, &["check"]);
    assert_eq!(e["column"], 13, "{e}");
    let malformed = r#"{"作者":"甲乙","标题":?}"#;
    fs::write(root.join("book.json"), malformed).unwrap();
    let e = fail(root, &["check"]);
    assert_eq!(e["line"], 1);
    assert_eq!(
        e["column"],
        malformed.chars().position(|c| c == '?').unwrap() + 1,
        "{e}"
    );
    let missing = r#"{"author":"调色课","concepts":[]}"#;
    fs::write(root.join("book.json"), missing).unwrap();
    let e = fail(root, &["check"]);
    assert_eq!(
        e["column"],
        missing.chars().position(|c| c == '[').unwrap() + 1
    );
    assert!(e["message"].as_str().unwrap().contains("至少讲解一个概念"));
}

#[test]
fn inspect_lists_actual_path_activities_and_nonblocking_review_hints() {
    let d = demo();
    let root = d.path();
    let mut book = read(root, "book.json");
    book["concepts"][0]["requires"] = json!(["base"]);
    book["concepts"]
        .as_array_mut()
        .unwrap()
        .push(json!({"id":"base","title":"基础","definition":"先认识队列。"}));
    book["lectures"][0]["teaches"]["order"] = json!(["fifo", "base"]);
    book["path"] = json!([{"concept":"fifo"},{"concept":"base"},{"plan":"practice-queue"}]);
    let mut q = book["questions"][0].clone();
    q["id"] = json!("formal");
    q["scope"] = json!("inline");
    book["questions"].as_array_mut().unwrap().push(q);
    write(root, "book.json", &book);
    append(
        root,
        r#"<Reflect prompt="怎么判断先后？" answer="看装入顺序。" criteria={["提到装入"]} />

<Fallback capability="未安装的模型" alt="页面 2 最先装入。" />

<Activity question="formal" record={true} />"#,
    );
    for cmd in [&["check"][..], &["build"], &["inspect", BOOK]] {
        let report = ok(root, cmd);
        assert_eq!(report["path"], book["path"]);
        assert!(
            report["reviewWarnings"][0]
                .as_str()
                .unwrap()
                .contains("formal")
        );
        for code in ["PREREQUISITE_ORDER", "REVIEW_ASSESSMENT"] {
            assert!(
                report["diagnostics"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|issue| issue["code"] == code)
            );
        }
    }
    let text = plain(root, &["inspect", BOOK]);
    for needle in [
        "生效路径  fifo → base → 计划 practice-queue",
        "先进先出",
        "刚读过",
        "随文预测  first-out  queue/order",
        "随文测评  formal  queue/order",
        "自评 Reflect",
        "先修",
        "计分题",
    ] {
        assert!(text.contains(needle), "{text}");
    }
}

#[test]
fn help_is_specific_and_minimal_is_a_non_arithmetic_lesson() {
    let d = tempdir().unwrap();
    let root = d.path();
    for (cmd, needle) in [
        ("init", "至少讲解一个概念"),
        ("check", "覆盖"),
        ("test", "traces"),
        ("build", "-o"),
        ("inspect", "--package"),
    ] {
        let text = plain(root, &[cmd, "--help"]);
        assert!(text.starts_with(&format!("lectio {cmd} ")));
        assert!(text.contains(needle), "{text}");
    }
    let text = plain(root, &["init", "--minimal"]);
    assert!(text.contains("至少要讲解一个概念"));
    assert!(
        fs::read_to_string(root.join("lectures/intro.md"))
            .unwrap()
            .contains("观察")
    );
}

#[test]
fn inspect_handles_json_packages_full_validation_and_original_byte_digest() {
    let d = demo();
    let root = d.path();
    let built = ok(root, &["build"]);
    assert_eq!(built["validatedAs"], "project");
    fs::copy(root.join(BOOK), root.join("renamed.json")).unwrap();
    let renamed = ok(root, &["inspect", "renamed.json"]);
    assert_eq!(renamed["validatedAs"], "package");
    assert_eq!(renamed["sha256"], built["sha256"]);
    assert_eq!(renamed["sha256"].as_str().unwrap().len(), 64);
    let package = read(root, BOOK);
    write(root, "formatted.json", &package);
    let formatted = ok(root, &["inspect", "--package", "formatted.json"]);
    assert_ne!(formatted["sha256"], renamed["sha256"]);
    assert_eq!(formatted["manifest"], renamed["manifest"]);
    assert_eq!(
        ok(root, &["inspect", "manifest.json"])["validatedAs"],
        "manifest"
    );
    assert_eq!(
        fail(root, &["inspect", "--package", "manifest.json"])["code"],
        "PACKAGE_SHAPE"
    );
    assert!(
        fail(root, &["check", BOOK])["message"]
            .as_str()
            .unwrap()
            .contains("inspect")
    );
    assert_eq!(invoke(root, &["inspect", "--package"], 2)["ok"], false);
    let mut invalid = package;
    invalid["book"]["questions"][0]["correct"] = json!(12);
    write(root, "broken.json", &invalid);
    let e = fail(root, &["inspect", "broken.json"]);
    assert_eq!(e["path"], "book.questions[0].correct");
    assert!(e["line"].as_u64().unwrap() > 10, "{e}");
    let raw = fs::read_to_string(root.join("broken.json")).unwrap();
    let line = raw
        .lines()
        .nth(e["line"].as_u64().unwrap() as usize - 1)
        .unwrap();
    assert!(line.contains("\"correct\": 12"));
    assert_eq!(e["column"], line.find("12").unwrap() + 1);
}

#[test]
fn inspect_rejects_oversized_or_linked_manifests_and_handles_closed_pipes() {
    let d = demo();
    let root = d.path();
    let manifest = fs::read_to_string(root.join("manifest.json")).unwrap();
    fs::write(
        root.join("oversize.json"),
        manifest + &" ".repeat(64 * 1024),
    )
    .unwrap();
    assert_eq!(
        fail(root, &["inspect", "oversize.json"])["code"],
        "INPUT_LIMIT"
    );
    symlink("manifest.json", root.join("alias.json")).unwrap();
    let issue = fail(root, &["inspect", "alias.json"]);
    assert_eq!(issue["code"], "READ_FAILED");
    assert!(issue.get("column").is_none());
    for args in [&["inspect"][..], &["inspect", "--json"]] {
        let (reader, writer) = std::io::pipe().unwrap();
        drop(reader);
        let out = Command::new(EXE)
            .current_dir(root)
            .args(args)
            .stdout(writer)
            .output()
            .unwrap();
        assert!(out.status.success() && out.stderr.is_empty(), "{out:?}");
    }
}

#[test]
fn display_math_must_not_swallow_activities_and_citations() {
    for suffix in ["", "\n\n$$"] {
        let d = demo();
        let root = d.path();
        ok(root, &["build"]);
        let original = fs::read(root.join(BOOK)).unwrap();
        append(
            root,
            &format!(
                "$$\n1 + 2\n\n<Cite citation=\"card\" />\n\n<Activity question=\"first-out\" record={{true}} />{suffix}"
            ),
        );
        for cmd in ["check", "test", "build"] {
            let error = fail(root, &[cmd]);
            assert_eq!(error["code"], "MATH_FENCE", "{error}");
            let source = fs::read_to_string(root.join(LESSON)).unwrap();
            assert_eq!(
                source
                    .lines()
                    .nth(error["line"].as_u64().unwrap() as usize - 1),
                Some("$$")
            );
        }
        assert_eq!(fs::read(root.join(BOOK)).unwrap(), original);
    }
    let d = demo();
    append(
        d.path(),
        "$$\r\n1+2\r\n$$\n\n公式之外的代码 \x60\\(x\\)\x60 和 \x60\\[n\\]\x60 可以原样展示。",
    );
    ok(d.path(), &["build"]);
}

fn points_to(issue: &Value, source: &str, token: &str) {
    let at = source.rfind(token).unwrap();
    let before = &source[..at];
    let (line, column) = (
        before.matches('\n').count() + 1,
        before.rsplit('\n').next().unwrap().chars().count() + 1,
    );
    assert!(issue["file"].as_str().unwrap().ends_with(LESSON), "{issue}");
    assert_eq!(issue["line"], line, "{token:?} {issue}");
    assert_eq!(issue["column"], column, "{token:?} {issue}");
}

#[test]
fn precise_inline_targets_in_multiline_paragraphs_and_forward_references() {
    let d = demo();
    let root = d.path();
    let path = root.join(LESSON);
    let original = fs::read_to_string(&path).unwrap();
    for (target, why) in [
        ("cite:missing", "来源"),
        ("seek:absent:1", "没有轨迹"),
        ("seek:demo:06", "1 至 5"),
        ("seek:demo:6", "1 至 5"),
        ("frames:absent:3", "没有轨迹"),
        ("frames:demo:7", "页框数"),
    ] {
        let text = format!("{original}\n先看[第一步](#seek:demo:1)。\n参考[材料](#{target})。")
            .replace('\n', "\r\n");
        fs::write(&path, &text).unwrap();
        let issue = fail(root, &["check"]);
        points_to(&issue, &text, "[材料]");
        assert_eq!(issue["column"], 3);
        let message = issue["message"].as_str().unwrap();
        assert!(message.contains(target) && message.contains(why), "{issue}");
        assert!(issue["path"].as_str().unwrap().ends_with(".markdown"));
    }
    let text = format!("{original}\n先看 $a+b$。\n再算 🧭 $5 \\mull 3$。");
    fs::write(&path, &text).unwrap();
    points_to(&fail(root, &["check"]), &text, "$5");
    let text = original.replace(
        "<Trace",
        "[先看后文](#seek:demo:3)，[切换](#frames:demo:4)。\n\n<Trace",
    );
    fs::write(&path, &text).unwrap();
    ok(root, &["build"]);
}

#[test]
fn attribute_positions_follow_original_json_across_lines_and_nested_objects() {
    let d = demo();
    let root = d.path();
    let path = root.join(LESSON);
    let original = fs::read_to_string(&path).unwrap();
    for (component, field, token) in [
        (
            r#"<Reflect
          prompt="问题"
          answer="回答"
          criteria={["找对角",""]} />"#,
            ".criteria[1]",
            "\"\"",
        ),
        (
            r#"<Trace id="trial"
          frames={3}
          sequence={[
              1,2,3,
              100
          ]} alt="照着试" />"#,
            ".sequence[3]",
            "100",
        ),
        (
            r#"<Steps
          trace='demo'
          steps={[
             {"at":1,"caption":"先看 } 和 {"},
             {"caption":"再看 🧭","at":9}
          ]} />"#,
            ".steps[1].at",
            "9}",
        ),
        (
            r#"<Reflect prompt={"原样 }"}
          criteria={["空"]}
          answer='' />"#,
            ".answer",
            "''",
        ),
        (
            r#"<Activity
          question="first-out"
          record="true" />"#,
            ".record",
            "\"true\"",
        ),
        (
            r#"<Reflect prompt="问题" answer="回答"
          criteria={[
             "左花括号 {", truth
          ]} />"#,
            ".criteria",
            "th\n",
        ),
    ] {
        for newline in ["\n", "\r\n"] {
            let text = format!("{original}\n{component}").replace('\n', newline);
            fs::write(&path, &text).unwrap();
            let issue = fail(root, &["check"]);
            assert!(
                issue["path"].as_str().is_some_and(|p| p.ends_with(field)),
                "{issue}"
            );
            points_to(&issue, &text, &token.replace('\n', newline));
        }
    }
    let text = format!("{original}\n<Activity question=\"first-out\"\n  record = \"true\" />");
    fs::write(&path, &text).unwrap();
    let issue = fail(root, &["check"]);
    assert_eq!(issue["code"], "SYNTAX", "{issue}");
    points_to(&issue, &text, "= \"true\"");
}

#[test]
fn braces_inside_json_strings_round_trip_without_executing_expressions() {
    let d = demo();
    let root = d.path();
    append(
        root,
        r#"<Reflect prompt={"请写出 }"} answer="左括号 {"
    criteria={["找对 {","单个 }","引号 \" 和 }","反斜杠 \\ 和 {","\u007b","{}"]} />

<Steps trace="demo"
    steps={[{"at":1,"caption":"读 }"},{"at":2,"caption":"读 {"}]} />"#,
    );
    let path = root.join(LESSON);
    let text = fs::read_to_string(&path).unwrap().replace('\n', "\r\n");
    fs::write(&path, &text).unwrap();
    ok(root, &["build"]);
    let book = read(root, BOOK);
    let blocks = book["book"]["lectures"][0]["sections"][0]["blocks"]
        .as_array()
        .unwrap();
    let r = &blocks[blocks.len() - 2];
    assert_eq!(r["prompt"], "请写出 }");
    assert_eq!(r["answer"], "左括号 {");
    assert_eq!(
        r["criteria"],
        json!([
            "找对 {",
            "单个 }",
            "引号 \" 和 }",
            "反斜杠 \\ 和 {",
            "{",
            "{}"
        ])
    );
    assert_eq!(blocks.last().unwrap()["steps"][1]["caption"], "读 {");
    assert_eq!(fs::read_to_string(&path).unwrap(), text);
    for bad in [
        r#"["}",alert()]"#,
        r#"[{"k":"{","k":"}"}]"#,
        r#"["{"].map(fn)"#,
    ] {
        fs::write(
            &path,
            format!("{text}\n\n<Reflect prompt=\"问\" answer=\"答\" criteria={{{bad}}} />"),
        )
        .unwrap();
        assert_eq!(fail(root, &["check"])["code"], "DYNAMIC_VALUE");
    }
}

#[test]
fn tables_and_private_notes_give_actionable_errors_but_code_is_opaque() {
    let d = demo();
    let root = d.path();
    let path = root.join(LESSON);
    let original = fs::read_to_string(&path).unwrap();
    for table in ["|角|值|\n|---|---|\n|A|1|", "角 | 值\n:---|---:\nA | 1"] {
        let text = format!("{original}\n{table}");
        fs::write(&path, &text).unwrap();
        let error = fail(root, &["build"]);
        assert_eq!(error["code"], "TABLE");
        points_to(&error, &text, table);
        assert!(error["message"].as_str().unwrap().contains("围栏代码块"));
    }
    for note in [
        "<!-- 课前准备 -->",
        "{/* 备课 */}",
        "请看这里。{/* 备课 */}",
    ] {
        fs::write(&path, format!("{original}\n{note}")).unwrap();
        let error = fail(root, &["check"]);
        let msg = error["message"].as_str().unwrap();
        assert!(msg.contains("sources/") && !msg.contains("{/*"), "{error}");
    }
    let code = "|角|值|\n|---|---|\n|A|1|\n<!-- 备课 -->\n{/* 内容 */}\n$$\n1+2";
    fs::write(
        &path,
        format!("{original}\n甲 | 乙\n或者 A | B。\n\n```text\n{code}\n```\n\n$$\n1+2\n$$"),
    )
    .unwrap();
    ok(root, &["build"]);
    let book = read(root, BOOK);
    let blocks = book["book"]["lectures"][0]["sections"][0]["blocks"]
        .as_array()
        .unwrap();
    assert_eq!(blocks[blocks.len() - 3]["markdown"], "甲 | 乙 或者 A | B。");
    assert_eq!(blocks[blocks.len() - 2]["source"], code);
    assert_eq!(blocks.last().unwrap()["tex"], "1+2");
    let text = original
        .replace("<Activity", "$$\n1+2\n\n<Activity")
        .replace('\n', "\r\n");
    fs::write(&path, &text).unwrap();
    let error = fail(root, &["build"]);
    assert_eq!(error["code"], "MATH_FENCE");
    points_to(&error, &text, "$$");
    assert_eq!(read(root, BOOK), book);
}

#[test]
fn inspect_identifies_incomplete_manifest_and_exact_package_size_boundary() {
    use sha2::{Digest, Sha256};
    let d = demo();
    let root = d.path();
    let mut m = read(root, "manifest.json");
    m.as_object_mut().unwrap().remove("protocol");
    write(root, "incomplete.json", &m);
    let issue = fail(root, &["inspect", "incomplete.json"]);
    assert_eq!(issue["code"], "INVALID_MANIFEST");
    assert_eq!(issue["path"], "manifest.protocol");
    assert!(issue.get("line").is_none());
    assert_eq!(
        fail(root, &["inspect", "--package", "incomplete.json"])["path"],
        "format"
    );
    ok(root, &["build"]);
    let mut data = fs::read(root.join(BOOK)).unwrap();
    data.resize(32 * 1024 * 1024, b' ');
    fs::write(root.join(BOOK), &data).unwrap();
    let inspected = ok(root, &["inspect", "--package", BOOK]);
    let digest = inspected["sha256"].as_str().unwrap();
    assert_eq!(digest.len(), 64);
    for (i, byte) in Sha256::digest(&data).iter().enumerate() {
        assert_eq!(
            u8::from_str_radix(&digest[2 * i..2 * i + 2], 16).unwrap(),
            *byte
        );
    }
    fs::File::options()
        .write(true)
        .open(root.join(BOOK))
        .unwrap()
        .set_len(data.len() as u64 + 1)
        .unwrap();
    for args in [&["inspect", "--package", BOOK][..], &["inspect", BOOK][..]] {
        let issue = fail(root, args);
        assert_eq!(issue["code"], "PACKAGE_LIMIT");
        assert!(issue.get("line").is_none() && issue.get("column").is_none());
    }
}

#[test]
fn independent_assertions_fail_together_with_locations() {
    let d = demo();
    let root = d.path();
    let mut tests = read(root, "tests.json");
    tests["answers"] = serde_json::json!([
        {"question":"unknown-one","expected":"a"},
        {"question":"unknown-two","expected":"b"},
        {"question":"unknown-three","expected":"c"}
    ]);
    write(root, "tests.json", &tests);
    for command in ["test", "build"] {
        let report = invoke(root, &[command], 1);
        let issues = report["diagnostics"].as_array().unwrap();
        assert_eq!(issues.len(), 3);
        for (i, issue) in issues.iter().enumerate() {
            assert_eq!(issue["code"], "TEST_FAILED");
            assert!(
                issue["path"]
                    .as_str()
                    .unwrap()
                    .starts_with(&format!("tests.answers[{i}]"))
            );
            assert!(issue["line"].as_u64().is_some());
        }
    }
}
