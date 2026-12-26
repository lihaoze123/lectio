//! Exercise the same byte and path APIs used by both clients, including semantically
//! invalid documents that would pass an ordinary structural JSON Schema validator.
use base64::{Engine, engine::general_purpose::STANDARD};
use lectio_protocol::{MAX_PACKAGE_BYTES, parse_json, parse_package, read_bytes, read_package};
use serde_json::{Value, json};
use std::fs;
use tempfile::tempdir;

const INTRO: &[u8] = include_bytes!("fixtures/intro.json");

fn intro() -> Value {
    parse_json(INTRO).unwrap()
}

fn parse(package: &Value) -> Result<Value, String> {
    parse_package(&serde_json::to_vec(package).unwrap())
}

fn rejects(package: &Value, message: &str) {
    let error = parse(package).expect_err("a malformed package must not load");
    assert!(error.contains(message), "expected {message:?} in {error:?}");
}

fn full() -> Value {
    let mut package = intro();
    let book = &mut package["book"];
    book["citations"] = json!([{"id":"source","title":"操作系统","locator":"第 3 页","url":"https://example.org/书"}]);
    book["concepts"][0]["objectives"] = json!(["fifo.choose"]);
    book["concepts"][0]["aliases"] = json!(["FIFO"]);
    book["concepts"][0]["requires"] = json!(["hit"]);
    book["concepts"][0]["related"] = json!(["hit"]);
    book["concepts"][0]["partOf"] = json!(["hit"]);
    book["concepts"].as_array_mut().unwrap().push(json!({
        "id":"hit", "title":"命中", "definition":"访问的页已在内存中。", "related":["fifo"]
    }));
    book["lectures"][0]["sections"].as_array_mut().unwrap().push(json!({
        "anchor":"observe", "title":"观察队首", "teaches":["hit"], "references":["fifo"],
        "blocks":[
            {"kind":"text","markdown":"[FIFO](#fifo) 命中时队列不动。看 [第 2 步](#seek:demo:2)，换成 [四个页框](#frames:demo:4)。[来源](#cite:source)"},
            {"kind":"trace","id":"demo","sequence":[0,99,1,0,4],"frames":3,"alt":"读 0 时命中，装入 4 时仍换出 0。"},
            {"kind":"steps","trace":"demo","steps":[{"at":4,"caption":"命中"},{"at":5,"caption":"换出队首"}]},
            {"kind":"activity","question":"try","record":false},
            {"kind":"activity","question":"exam-one","record":true},
            {"kind":"math","tex":r"\frac{1}{5} = 20\%"},
            {"kind":"code","language":"rs","source":"if x < 4 {\n\treturn;\n}"},
            {"kind":"cite","citation":"source"},
            {"kind":"image","asset":"figure","alt":"红点标记队首"},
            {"kind":"reflect","prompt":"为什么换出 0？","answer":"它最早装入。","criteria":["分清命中与装入"]},
            {"kind":"fallback","capability":"3D","alt":"左侧是最早装入的页。"}
        ]
    }));
    let question = |id: &str, scope: &str| {
        json!({
            "id":id,"lecture":"queue","anchor":"observe","scope":scope,"targets":["hit","fifo.choose"],
            "prompt":"三框 FIFO 依次读 0、99、1、0、4，换出哪页？",
            "hint":"先看谁最早装入。","options":["0","99"],"correct":0,
            "feedback":["命中 0 时队列不动。","99 排在 0 的后面。"],"explanation":"0 最早装入。"
        })
    };
    book["questions"] = json!([
        question("try", "inline"),
        question("exam-one", "standalone")
    ]);
    book["plans"] =
        json!([{"id":"final","mode":"exam","questions":["exam-one"],"title":"节末测验"}]);
    book["path"] = json!([{"concept":"hit"},{"concept":"fifo"},{"plan":"final"}]);
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, 1, 1);
    encoder.set_color(png::ColorType::Rgb);
    encoder
        .write_header()
        .unwrap()
        .write_image_data(&[255, 0, 0])
        .unwrap();
    package["assets"] = json!([{"id":"figure","mime":"image/png","data":STANDARD.encode(png)}]);
    package
}

#[test]
fn minimal_and_complete_books_are_self_contained() {
    let dir = tempdir().unwrap();
    for package in [intro(), full()] {
        let file = dir.path().join("带 空格.lectio");
        fs::write(&file, serde_json::to_vec_pretty(&package).unwrap()).unwrap();
        let bytes = read_bytes(&file).unwrap();
        assert_eq!(serde_json::to_vec_pretty(&package).unwrap(), bytes);
        assert_eq!(parse_package(&bytes).unwrap(), package);
        assert_eq!(read_package(&file).unwrap(), package);
        assert_eq!(parse(&package).unwrap(), package);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}

#[test]
fn bounded_json_preserves_no_ambiguous_keys() {
    let bytes = br#"{"book":{"title":"one","tit\u006ce":"two"}}"#;
    let reason = parse_json(bytes).unwrap_err();
    assert!(
        reason.contains("重复字段") && reason.contains("title"),
        "{reason}"
    );
    for raw in [
        b"{} true".as_slice(),
        b"\xff",
        b"\xef\xbb\xbf{}",
        br#"{"x":"\ud800"}"#,
    ] {
        assert!(parse_json(raw).is_err());
    }
    let deep = format!("{}0{}", "[".repeat(16), "]".repeat(16));
    assert!(parse_json(deep.as_bytes()).unwrap_err().contains("16"));
    let wide = format!("[{}0]", "0,".repeat(499_999));
    assert!(parse_json(wide.as_bytes()).unwrap_err().contains("500000"));
    let mut large = INTRO.to_vec();
    large.resize(MAX_PACKAGE_BYTES, b' ');
    assert!(parse_package(&large).is_ok());
    large.push(b' ');
    assert!(parse_package(&large).unwrap_err().contains("32 MiB"));
}

#[test]
fn overlong_files_directories_and_symlinks_are_rejected() {
    let dir = tempdir().unwrap();
    assert!(read_package(dir.path()).is_err());
    let file = dir.path().join("huge.lectio");
    fs::File::create(&file)
        .unwrap()
        .set_len((MAX_PACKAGE_BYTES + 1) as u64)
        .unwrap();
    assert!(read_package(&file).unwrap_err().contains("32 MiB"));
    assert_eq!(
        lectio_protocol::read_bytes_detailed(&file)
            .unwrap_err()
            .code,
        "PACKAGE_LIMIT"
    );
    assert_eq!(
        lectio_protocol::read_bytes_detailed(dir.path())
            .unwrap_err()
            .code,
        "READ_FAILED"
    );
    #[cfg(unix)]
    {
        let other = dir.path().join("other.lectio");
        fs::write(&file, INTRO).unwrap();
        std::os::unix::fs::symlink(&file, &other).unwrap();
        assert!(read_package(&other).is_err());
    }
}

#[test]
fn closed_shapes_fail_at_the_nested_field() {
    for (pointer, bad, name) in [
        ("/manifest/protocol", json!("1.1"), "manifest.protocol"),
        ("/book/id", json!("other"), "book.id"),
        ("/book/version", json!("new"), "book.version"),
        ("/book/title", json!("错书"), "book.title"),
        ("/book/lectures", json!([]), "book.lectures"),
        (
            "/book/lectures/0/sections",
            json!([]),
            "book.lectures[0].sections",
        ),
        (
            "/book/lectures/0/sections/0/blocks",
            json!([]),
            "sections[0].blocks",
        ),
        (
            "/book/lectures/0/sections/1/blocks/4/record",
            json!(1),
            "blocks[4].record",
        ),
        (
            "/book/lectures/0/sections/1/blocks/10",
            json!({"kind":"fallback","capability":"widget","alt":"替代","script":"bad"}),
            "blocks[10]",
        ),
        (
            "/book/lectures/0/sections/1/blocks/6/language",
            json!("js onload=x"),
            "blocks[6].language",
        ),
        (
            "/book/lectures/0/sections/1/blocks/9/criteria",
            json!([]),
            "blocks[9].criteria",
        ),
        (
            "/book/concepts/0/aliases",
            Value::Null,
            "concepts[0].aliases",
        ),
        ("/book/concepts/0/title", json!(" \t"), "concepts[0].title"),
        (
            "/book/questions/0/options",
            json!(["only"]),
            "questions[0].options",
        ),
        (
            "/book/questions/1/prompt",
            json!("含\u{202e}控制字符"),
            "questions[1].prompt",
        ),
        (
            "/book/path/0",
            json!({"concept":"hit","plan":"final"}),
            "book.path[0]",
        ),
        ("/assets/0/mime", json!("image/svg+xml"), "assets[0].mime"),
    ] {
        let mut package = full();
        *package.pointer_mut(pointer).unwrap() = bad;
        rejects(&package, name);
    }
    for kind in ["fifo", "walkthrough", "prediction", "script", "widget"] {
        let mut package = intro();
        package["book"]["lectures"][0]["sections"][0]["blocks"][0] = json!({"kind":kind});
        rejects(&package, "blocks[0].kind");
    }
    let mut package = intro();
    package["book"]["authorScript"] = json!("never");
    rejects(&package, "authorScript");
    package = intro();
    package["book"].as_object_mut().unwrap().remove("path");
    rejects(&package, "book.path");
}

#[test]
fn ids_do_not_reach_js_as_prototype_keys_or_file_paths() {
    for id in [
        "constructor",
        "prototype",
        "toString",
        "__proto__",
        "hasOwnProperty",
        "a/../b",
        "..",
        "a\n",
    ] {
        let mut package = intro();
        package["manifest"]["id"] = json!(id);
        package["book"]["id"] = json!(id);
        rejects(&package, "manifest.id");
    }
    for id in [
        "constructor",
        "prototype",
        "0id",
        "UPPERCASE",
        "a/b",
        "a_b",
        &"a".repeat(81),
    ] {
        let mut package = intro();
        package["book"]["lectures"][0]["id"] = json!(id);
        rejects(&package, "book.lectures[0].id");
    }
}

#[test]
fn concepts_teaching_paths_and_objectives_resolve_uniquely() {
    for (pointer, bad, why) in [
        ("/book/concepts/1/id", json!("fifo"), "concepts[1].id"),
        (
            "/book/concepts/0/objectives",
            json!(["hit"]),
            "objectives[0]",
        ),
        (
            "/book/concepts/0/requires",
            json!(["unknown"]),
            "requires[0]",
        ),
        ("/book/concepts/0/related", json!(["fifo"]), "不可指向自己"),
        (
            "/book/concepts/0/partOf",
            json!(["hit", "hit"]),
            "partOf[1]",
        ),
        ("/book/lectures/0/sections/0/teaches", json!([]), "缺少讲解"),
        ("/book/lectures/0/sections/1/anchor", json!("first"), "锚点"),
        (
            "/book/lectures/0/sections/1/references",
            json!(["hit"]),
            "同时讲解和提及",
        ),
        (
            "/book/lectures/0/sections/1/references",
            json!([]),
            "未在本段",
        ),
        (
            "/book/lectures/0/sections/1/blocks/0/markdown",
            json!("没有术语。"),
            "references[0]",
        ),
        ("/book/path", json!([{"concept":"hit"}]), "缺少概念 fifo"),
        ("/book/path/0/concept", json!("fifo"), "path[1].concept"),
        ("/book/path/2/plan", json!("missing"), "path[2].plan"),
    ] {
        let mut package = full();
        *package.pointer_mut(pointer).unwrap() = bad;
        rejects(&package, why);
    }
    for edge in ["partOf", "requires"] {
        let mut package = full();
        package["book"]["concepts"][1][edge] = json!(["fifo"]);
        rejects(&package, "成环");
    }
    let mut package = full();
    package["book"]["concepts"][1]["objectives"] = json!(["fifo.choose"]);
    rejects(&package, "重名");
}

#[test]
fn question_origin_scoring_and_assessment_are_closed() {
    for (pointer, bad, why) in [
        ("/book/questions/1/id", json!("try"), "questions[1].id"),
        (
            "/book/questions/1/targets",
            json!(["missing"]),
            "targets[0]",
        ),
        (
            "/book/questions/0/targets",
            json!(["hit", "hit"]),
            "targets[1]",
        ),
        ("/book/questions/0/anchor", json!("first"), "来源段落不一致"),
        (
            "/book/questions/0/options",
            json!(["0", "0 "]),
            "options[1]",
        ),
        ("/book/questions/0/correct", json!(2), "正确选项越界"),
        (
            "/book/questions/0/correct",
            json!(0.5),
            "questions[0].correct",
        ),
        (
            "/book/questions/0/feedback",
            json!(["a", "b", "c"]),
            "feedback",
        ),
        (
            "/book/lectures/0/sections/1/blocks/3/question",
            json!("no-id"),
            "blocks[3].question",
        ),
        (
            "/book/lectures/0/sections/1/blocks/4/question",
            json!("try"),
            "安排过活动",
        ),
        (
            "/book/lectures/0/sections/1/blocks/3",
            json!({"kind":"text","markdown":"缺题"}),
            "随文题缺少",
        ),
        ("/book/plans/0/questions", json!(["try"]), "不可独立抽取"),
        (
            "/book/plans/0/questions",
            json!(["exam-one", "exam-one"]),
            "questions[1]",
        ),
        ("/book/plans/0/id", json!("retry"), "为宿主保留"),
    ] {
        let mut package = full();
        *package.pointer_mut(pointer).unwrap() = bad;
        rejects(&package, why);
    }
    let mut package = full();
    let book = &mut package["book"];
    let mut elsewhere = book["questions"][1].clone();
    elsewhere["id"] = json!("elsewhere");
    elsewhere["anchor"] = json!("first");
    book["questions"].as_array_mut().unwrap().push(elsewhere);
    rejects(&package, "未讲解或提及");
}

#[test]
fn review_has_spacing_unique_slots_and_matching_targets() {
    let mut package = full();
    let book = &mut package["book"];
    for id in ["other", "third", "variant"] {
        let mut question = book["questions"][1].clone();
        question["id"] = json!(id);
        book["questions"].as_array_mut().unwrap().push(question);
    }
    let plan = &mut book["plans"][0];
    plan["mode"] = json!("practice");
    plan["questions"] = json!(["exam-one", "other", "third"]);
    plan["review"] = json!({"missed":"exam-one","variant":"variant"});
    assert_eq!(parse(&package).unwrap(), package);
    for (field, value, why) in [
        ("/book/plans/0/mode", json!("exam"), "考试"),
        (
            "/book/plans/0/questions",
            json!(["exam-one", "third"]),
            "至少有 3 题",
        ),
        ("/book/plans/0/review/missed", json!("other"), "须对应首题"),
        (
            "/book/plans/0/review/variant",
            json!("third"),
            "占用已有题位",
        ),
        ("/book/plans/0/review/variant", json!("try"), "不可独立抽取"),
        ("/book/questions/4/targets", json!(["hit"]), "与首题一致"),
    ] {
        let mut bad = package.clone();
        *bad.pointer_mut(field).unwrap() = value;
        rejects(&bad, why);
    }
}

#[test]
fn no_external_navigation_html_or_unbounded_formula_language() {
    let mut package = intro();
    let field = "/book/lectures/0/sections/0/blocks/0/markdown";
    for s in [
        "x < 3，y > 5。**加粗**，行内公式 $2^{10}$。",
        "带空格的 [内链](#fifo) 和 $\\sqrt{4} = 2$。",
        "普通的括号 [0, 10]，集合 {1, 2}，还有问号？",
        "代码 `<script>never()</script>`。",
    ] {
        *package.pointer_mut(field).unwrap() = json!(s);
        assert_eq!(parse(&package).unwrap(), package);
    }
    for s in [
        "[外站](https://example.org)",
        "![图](https://example.org)",
        "![本地](file:///tmp/test)",
        "[脚本](javascript:alert(1))",
        "[来源](//example.com)",
        "[错](#fifo \"title\")",
        "<https://example.org>",
        "<img src='file:///tmp/never' />",
        "<script>alert(1)</script>",
        "查看 [本书](#unknown)",
        "内部 [链接](#fifo%20)",
        "[空](#)",
        "欢迎 [测试](#seek:demo:1)",
        r"计算 $\href{file:/x}{y}$。",
        r"计算 $\input{a}$。",
        r"计算 \(\input{a}\)。",
        r"计算 $\def\x{\x}\x$。",
        r"计算 $\aunknown$。",
        r"计算 $x^{n$。",
        &format!("{}正文", "- ".repeat(1024)),
    ] {
        *package.pointer_mut(field).unwrap() = json!(s);
        rejects(&package, "blocks[0].markdown");
    }
    for tex in [
        r"\includegraphics{http://example.org/a}",
        r"\href{file:a}{go}",
        r"\newcommand{\x}{a}",
        r"\begin{matrix} a \end{matrix}",
        "{a",
        "x}",
        &"x".repeat(513),
        &format!("{}x{}", "{".repeat(13), "}".repeat(13)),
        &r"\pi ".repeat(33),
    ] {
        package["book"]["lectures"][0]["sections"][0]["blocks"][0] =
            json!({"kind":"math","tex":tex});
        rejects(&package, "blocks[0].tex");
    }
}

#[test]
fn action_links_and_steps_match_the_lecture_local_trace() {
    let mut package = full();
    let mut second = package["book"]["lectures"][0].clone();
    second["id"] = json!("second");
    second["sections"][1]["blocks"]
        .as_array_mut()
        .unwrap()
        .truncate(3);
    package["book"]["lectures"]
        .as_array_mut()
        .unwrap()
        .push(second);
    assert_eq!(parse(&package).unwrap(), package);
    package["book"]["lectures"][1]["sections"][1]["blocks"][1]["id"] = json!("another");
    rejects(&package, "本讲义中的轨迹");
    let mut package = full();
    let blocks = &mut package["book"]["lectures"][0]["sections"][1]["blocks"];
    let trace = blocks[1].clone();
    blocks.as_array_mut().unwrap().push(trace);
    rejects(&package, "已有轨迹");
    for (pointer, bad, why) in [
        ("/1/frames", json!(5), "frames"),
        ("/1/sequence", json!([0]), "sequence"),
        ("/1/sequence/0", json!(100), "sequence[0]"),
        ("/1/sequence/0", json!(-1), "sequence[0]"),
        ("/2/steps/0/at", json!(6), "steps[0].at"),
        ("/2/trace", json!("other"), "blocks[2].trace"),
    ] {
        let mut bad_book = full();
        *bad_book["book"]["lectures"][0]["sections"][1]["blocks"]
            .pointer_mut(pointer)
            .unwrap() = bad;
        rejects(&bad_book, why);
    }
    for target in [
        "#seek:demo:0",
        "#seek:demo:2:",
        "#seek:demo:2:4:5",
        "#seek:demo:2:5",
        "#seek:demo:2:step",
        "#seek:demo:02:3",
        "#seek:demo:6",
        "#seek:demo:02",
        "#seek:demo:-1",
        "#frames:demo:2",
        "#frames:demo:3:a",
        "#cite:no",
        "#url:p",
    ] {
        let mut package = full();
        package["book"]["lectures"][0]["sections"][1]["blocks"][0]["markdown"] =
            json!(format!("[FIFO](#fifo) [跳转]({target})"));
        rejects(&package, "blocks[0].markdown");
    }
}

#[test]
fn assets_and_citations_are_not_file_or_network_capabilities() {
    for raw in [
        "file:///tmp/no",
        "javascript:alert(1)",
        "https:side",
        "https://",
        "https:///bad",
        "http://user:pass@example.com",
        "https://user name",
    ] {
        let mut package = full();
        package["book"]["citations"][0]["url"] = json!(raw);
        rejects(&package, "citations[0].url");
    }
    for raw in [
        "not base64",
        "dGVzdA==",
        "https://example.org/no.png",
        "Zg",
        "AA-_",
        "data:image/png;base64,AA==",
    ] {
        let mut package = full();
        package["assets"][0]["data"] = json!(raw);
        rejects(&package, "assets[0].data");
    }
    let mut package = full();
    package["assets"][0]["mime"] = json!("image/jpeg");
    rejects(&package, "JPEG");
    package["book"]["lectures"][0]["sections"][1]["blocks"][8]["asset"] = json!("other");
    rejects(&package, "图片 other 不存在");
    package["book"]["lectures"][0]["sections"][1]["blocks"]
        .as_array_mut()
        .unwrap()
        .remove(8);
    rejects(&package, "未引用的图片");
}

#[test]
fn long_prerequisite_chains_are_validated_without_recursive_walks() {
    const N: usize = 4096;
    let mut package = intro();
    let book = &mut package["book"];
    let mut path = Vec::new();
    let mut concepts = Vec::new();
    let mut lectures = Vec::new();
    for i in 0..N {
        let id = format!("c{i}");
        let requires = if i + 1 < N {
            vec![format!("c{}", i + 1)]
        } else {
            vec![]
        };
        concepts.push(
            json!({"id":id,"title":"同名概念","definition":"按稳定 ID 区分。","requires":requires}),
        );
        path.push(json!({"concept":id}));
    }
    for (i, group) in concepts.chunks(32).enumerate() {
        let mut lecture = book["lectures"][0].clone();
        lecture["id"] = json!(format!("chapter{i}"));
        lecture["title"] = json!("长标题".repeat(60));
        lecture["sections"][0]["teaches"] =
            json!(group.iter().map(|c| &c["id"]).collect::<Vec<_>>());
        lectures.push(lecture);
    }
    book["concepts"] = Value::Array(concepts);
    book["path"] = Value::Array(path);
    book["lectures"] = Value::Array(lectures);
    let loaded = parse(&package).unwrap();
    assert_eq!(loaded["book"]["lectures"].as_array().unwrap().len(), 128);
    package["book"]["concepts"][N - 1]["requires"] = json!(["c0"]);
    rejects(&package, "book.concepts[4095].requires[0]:");
}

#[test]
fn detailed_diagnostics_preserve_real_coordinates_or_field_paths() {
    use lectio_protocol::{parse_json_detailed, parse_package_detailed};

    let bad = "{\n  \"名🙂\": ?\n}";
    let e = parse_package_detailed(bad.as_bytes()).unwrap_err();
    assert_eq!(e.code, "PACKAGE_JSON");
    assert_eq!((e.line, e.column), (Some(2), Some(9)));
    assert_eq!(e.path, None);
    assert_eq!(parse_json_detailed(bad.as_bytes()).unwrap_err(), e);
    assert_eq!(parse_package(bad.as_bytes()).unwrap_err(), e.to_string());
    assert!(!e.message.contains(" at line "), "{e:?}");
    let empty = parse_package_detailed(b"").unwrap_err();
    assert_eq!((empty.line, empty.column), (None, None));
    let duplicate = parse_package_detailed(br#"{"id":"first","id":"second"}"#).unwrap_err();
    assert_eq!(duplicate.code, "PACKAGE_JSON");
    let deep = format!("{}0{}", "[".repeat(16), "]".repeat(16));
    assert_eq!(
        parse_package_detailed(deep.as_bytes()).unwrap_err().code,
        "PACKAGE_LIMIT"
    );
    for (pointer, bad, code, path) in [
        (
            "/manifest/protocol",
            json!("0.2"),
            "PACKAGE_SHAPE",
            "manifest.protocol",
        ),
        (
            "/book/questions/0/targets/0",
            json!("missing"),
            "PACKAGE_SEMANTIC",
            "book.questions[0].targets[0]",
        ),
        (
            "/assets/0/data",
            json!("AA=="),
            "PACKAGE_ASSET",
            "assets[0].data",
        ),
    ] {
        let mut package = full();
        *package.pointer_mut(pointer).unwrap() = bad;
        let bytes = serde_json::to_vec_pretty(&package).unwrap();
        let e = parse_package_detailed(&bytes).unwrap_err();
        assert_eq!(e.code, code);
        assert_eq!(e.path.as_deref(), Some(path));
        assert_eq!((e.line, e.column), (None, None));
        assert!(!e.message.contains(path), "{e:?}");
        assert_eq!(
            parse_package(&bytes).unwrap_err(),
            format!("{path}: {}", e.message)
        );
    }
}

#[test]
fn visible_content_is_required_after_markdown_decoding() {
    let blanks = [
        " ",
        "\u{200b}",
        "\u{200c}",
        "\u{200d}",
        "\u{2060}",
        "\u{fe0f}",
        "\u{3164}",
        "\u{2800}",
        "\u{e0100}",
        "\u{200f}",
        "\u{ad}",
        "\u{034f}",
        "\u{3000}\u{0300}",
    ];
    let block = "/book/lectures/0/sections/1/blocks";
    for blank in blanks {
        let mut package = full();
        for (pointer, name) in [
            ("/book/author", "book.author"),
            ("/book/questions/0/options/0", "options[0]"),
            ("/book/questions/1/feedback/1", "feedback[1]"),
            (&*format!("{block}/10/alt"), "blocks[10].alt"),
            (&*format!("{block}/8/alt"), "blocks[8].alt"),
            (&*format!("{block}/6/source"), "blocks[6].source"),
        ] {
            let old = package.pointer_mut(pointer).unwrap().take();
            *package.pointer_mut(pointer).unwrap() = json!(blank);
            rejects(&package, name);
            *package.pointer_mut(pointer).unwrap() = old;
        }
        *package.pointer_mut(&format!("{block}/0/markdown")).unwrap() =
            json!(format!("看 [{blank}](#fifo) 的队列。"));
        rejects(&package, "blocks[0].markdown");
    }
    for source in [
        "&#8203;",
        "&ZeroWidthSpace;",
        "**&#8203;**",
        "`\u{200c}`",
        "查看 [&#x200B;](#fifo)",
        "查看 [&#x202e;链接](#fifo)",
        "正文&NewLine;换行",
        "$\u{200b}$",
        "$\\quad$",
        "$\\text{\u{200b}}$",
    ] {
        let mut package = intro();
        package["book"]["lectures"][0]["sections"][0]["blocks"][0]["markdown"] = json!(source);
        rejects(&package, "blocks[0].markdown");
    }
}

#[test]
fn comparison_ignores_formatting_and_canonical_equivalence_without_rewriting_words() {
    for (a, b) in [
        ("fifo", "fi\u{200b}fo"),
        ("中文", "\u{200d}中\u{200c}文\u{fe0f}"),
        (" A B ", "A\u{a0}B"),
        ("é", "e\u{301}"),
        ("é", "e\u{200c}\u{301}"),
        ("页", "\u{2060} 页 \u{2060}"),
        ("🙂", "🙂\u{fe0f}"),
    ] {
        let mut package = full();
        package["book"]["questions"][0]["options"] = json!([a, b]);
        rejects(&package, "questions[0].options[1]");
    }
    for (a, b) in [
        ("می\u{200c}روم", "نمی\u{200c}روم"),
        ("👩\u{200d}💻", "🧑\u{200d}🔬"),
        ("e\u{301}", "e"),
        ("頁", "页"),
        ("A", "a"),
        ("²", "2"),
    ] {
        let mut package = full();
        package["book"]["questions"][0]["options"] = json!([a, b]);
        package["book"]["lectures"][0]["sections"][0]["blocks"][0]["markdown"] =
            json!(format!("[{a}](#fifo)"));
        assert_eq!(parse(&package).unwrap(), package);
    }
}

#[test]
fn review_flags_assessed_activities_in_the_same_section_only() {
    use lectio_protocol::review_warnings;
    let mut package = full();
    let warnings = review_warnings(&parse(&package).unwrap());
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].contains("book.lectures[0].sections[1].blocks[4]"));
    assert!(warnings[0].contains("exam-one"));
    let sections = &mut package["book"]["lectures"][0]["sections"];
    let fallback = sections[1]["blocks"][10].clone();
    sections[1]["blocks"]
        .as_array_mut()
        .unwrap()
        .insert(0, fallback.clone());
    sections[1]["blocks"][4]["record"] = json!(true);
    assert_eq!(review_warnings(&parse(&package).unwrap()).len(), 2);
    let sections = &mut package["book"]["lectures"][0]["sections"];
    sections[1]["blocks"]
        .as_array_mut()
        .unwrap()
        .retain(|b| b["kind"] != "fallback");
    sections[0]["blocks"]
        .as_array_mut()
        .unwrap()
        .push(fallback.clone());
    assert!(review_warnings(&parse(&package).unwrap()).is_empty());
    let blocks = &mut package["book"]["lectures"][0]["sections"][1]["blocks"];
    blocks.as_array_mut().unwrap().push(fallback);
    blocks[3]["record"] = json!(false);
    blocks[4]["record"] = json!(false);
    assert!(review_warnings(&parse(&package).unwrap()).is_empty());
}

#[test]
fn portable_examples_match_the_published_expectations() {
    use lectio_protocol::{parse_package_detailed, review_warnings};
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let cases: Value = serde_json::from_str(include_str!("fixtures/cases.json")).unwrap();
    for case in cases["packages"].as_array().unwrap() {
        let bytes = fs::read(dir.join(case["file"].as_str().unwrap())).unwrap();
        let result = parse_package_detailed(&bytes);
        assert_eq!(case["ok"], result.is_ok(), "{case}: {result:?}");
        match result {
            Ok(book) => assert_eq!(case["warningCount"], review_warnings(&book).len()),
            Err(e) => {
                assert_eq!(case["code"], e.code);
                assert_eq!(case["path"], e.path.unwrap());
            }
        }
    }
    let base = fs::read(dir.join(cases["base"].as_str().unwrap())).unwrap();
    let mut package = parse_package(&base).unwrap();
    for case in cases["blocks"].as_array().unwrap() {
        *package
            .pointer_mut(cases["replace"].as_str().unwrap())
            .unwrap() = case["value"].clone();
        let result = parse(&package);
        assert_eq!(case["ok"], result.is_ok(), "{case}: {result:?}");
    }
}

#[test]
fn publication_reviews_standalone_items_once_and_locates_missing_lecture() {
    use lectio_protocol::{parse_package_detailed, publication_warnings};
    let mut package = full();
    assert_eq!(publication_warnings(&parse(&package).unwrap()).len(), 1);
    package["book"]["lectures"][0]["sections"][1]["blocks"][4]["record"] = json!(false);
    let warnings = publication_warnings(&parse(&package).unwrap());
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].contains("book.questions[1]"));
    package["book"]["questions"][1]["lecture"] = json!("missing");
    let err = parse_package_detailed(&serde_json::to_vec(&package).unwrap()).unwrap_err();
    assert_eq!(err.path.as_deref(), Some("book.questions[1].lecture"));
}

#[test]
fn invisible_accepted_spelling_is_flagged_without_rewriting() {
    use lectio_protocol::publication_warnings;
    let original = serde_json::json!({"book":{"lectures":[],"questions":[
        {"id":"fifo","parts":[{"kind":"text","accept":["FIFO","FIFO\u{200b}"]}]},
        {"id":"greek","parts":[{"kind":"text","accept":["οσ","ΟΣ"]}]}
    ]}});
    let warnings = publication_warnings(&original);
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].starts_with("book.questions[0].parts[0].accept[1]:"));
    assert!(warnings[0].contains("U+200B"));
    assert_eq!(
        original["book"]["questions"][0]["parts"][0]["accept"][1],
        "FIFO\u{200b}"
    );
}

#[test]
fn reserved_exams_do_not_feed_inline_or_practice() {
    let mut p = full();
    p["book"]["plans"][0]["reserve"] = json!(true);
    rejects(&p, "考试专用题");
    for lecture in p["book"]["lectures"].as_array_mut().unwrap() {
        for section in lecture["sections"].as_array_mut().unwrap() {
            section["blocks"]
                .as_array_mut()
                .unwrap()
                .retain(|b| b["question"] != "exam-one");
        }
    }
    parse(&p).unwrap();
    p["book"]["plans"].as_array_mut().unwrap().insert(
        0,
        json!({"id":"pre","title":"练习","questions":["exam-one"]}),
    );
    rejects(&p, "考试专用题");
    p["book"]["plans"][1]
        .as_object_mut()
        .unwrap()
        .remove("reserve");
    parse(&p).unwrap();
    p["book"]["plans"][0]["reserve"] = json!(true);
    rejects(&p, "只有考试");
}

#[test]
fn step_presets_are_explicit_and_bounded() {
    for view in ["3", "4", "both"] {
        let mut p = full();
        let src = &mut p["book"]["lectures"][0]["sections"][1]["blocks"][0]["markdown"];
        *src = json!(format!("[FIFO](#fifo) [同步](#seek:demo:2:{view})"));
        parse(&p).unwrap();
        assert!(lectio_protocol::has_trace_presets(&p["book"]));
    }
    assert!(!lectio_protocol::has_trace_presets(&full()["book"]));
}
