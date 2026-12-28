use lectio_press::{Book, pack, page, paper};
use std::{
    collections::BTreeMap,
    io::{Cursor, Write},
};
use zip::{ZipWriter, write::SimpleFileOptions};

type Files = BTreeMap<String, String>;
fn files() -> Files {
    let lesson = |n: u8, id: &str| {
        format!(
            r#"{{"number":"1.{n}","id":"{id}","title":"题{id}</script>","headed":false,"headings":[],"questions":[],"text":[{{"text":"题","under":"题"}},{{"text":"图","board":"b"}}],"formulas":{{"a<b":{{"paths":["M0,0 L1,1 Z"],"terms":[{{"width":1,"height":0.7,"depth":0.2,"shapes":[{{"x":0,"y":0.7,"path":0,"scale":-0.5,"stroke":false}}],"rules":[],"labels":[{{"x":0,"y":0.7,"scale":1,"text":"甲"}}]}}]}}}}}}"#
        )
    };
    let outline = format!(
        r#"{{"chapters":[{{"title":"章","lessons":[{},{}]}}]}}"#,
        lesson(1, "a"),
        lesson(2, "b")
    );
    [
        ("manifest.json", r#"{"format":"lectio-trial-1","sdk":"0.1","id":"x","title":"书 <!--","version":"1.0.0","authors":["我"],"source":false}"#),
        ("outline.json", &outline),
        ("lessons/a.js", "甲的程序</script><script>"),
        ("lessons/b.js", "乙的程序"),
        ("handout/a.json", "[]"),
        ("handout/b.json", "[]"),
    ]
    .map(|(k, v)| (k.into(), v.into()))
    .into()
}
fn with(name: &str, text: &str) -> Files {
    let mut all = files();
    all.insert(name.into(), text.into());
    all
}
fn refused(files: &Files, words: &str) {
    let error = pack(files).expect_err(words);
    assert!(error.contains(words), "{error} / {words}");
}

#[test]
fn the_same_files_give_the_same_bytes() {
    let bytes = pack(&files()).unwrap();
    assert_eq!(bytes, pack(&files()).unwrap());
    let book = Book::read(bytes).unwrap();
    assert_eq!(book.program("b"), "乙的程序");
}

#[test]
fn a_package_that_is_not_whole_or_holds_more_is_refused() {
    let mut less = files();
    less.remove("handout/b.json");
    refused(&less, "缺少 handout/b.json");
    refused(&with("extra.txt", ""), "不认识的文件 extra.txt");
    refused(&with("source/a.mdx", ""), "不认识的文件");
    refused(&with("../a", ""), "不认识的文件");
    refused(&with("lessons/a.js", &"x".repeat(9 << 20)), "太大");
    let manifest = &files()["manifest.json"];
    refused(
        &with("manifest.json", &manifest.replace("\"0.1\"", "\"0.2\"")),
        "需要作者重新构建",
    );
    refused(
        &with(
            "manifest.json",
            &manifest.replace("\"source\"", "\"homepage\":\"javascript:1\",\"source\""),
        ),
        "http(s)",
    );
    let outline = &files()["outline.json"];
    refused(
        &with(
            "outline.json",
            &outline.replace("\"id\":\"b\"", "\"id\":\"../b\""),
        ),
        "名字",
    );
    refused(
        &with(
            "outline.json",
            &outline.replace("\"id\":\"b\"", "\"id\":\"a\""),
        ),
        "两次",
    );
    assert!(Book::read(b"{}".to_vec()).unwrap_err().contains("旧格式"));
    assert!(
        Book::read(b"zip?".to_vec())
            .unwrap_err()
            .contains("不是 .lectio")
    );
}

#[test]
fn many_large_files_do_not_add_up() {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let blank = vec![b' '; 8 << 20];
    for i in 0..10 {
        zip.start_file(format!("f{i}"), SimpleFileOptions::default())
            .unwrap();
        zip.write_all(&blank).unwrap();
    }
    let bytes = zip.finish().unwrap().into_inner();
    assert!(Book::read(bytes).unwrap_err().contains("太大"));
}

// Needs the fonts nix develop names.
#[test]
fn a_book_is_set_with_its_answers_at_the_end() {
    let Some(fonts) = std::env::var_os("LECTIO_PRINT_FONTS") else {
        panic!("run inside nix develop: LECTIO_PRINT_FONTS is not set");
    };
    let folders: Vec<_> = std::env::split_paths(&fonts).collect();
    let question = r##"[{"type":"Prose","props":{"blocks":[{"runs":[{"text":"#panic() $x$ *a*"}]}]},"children":[]},
      {"type":"Question","props":{"name":"q","n":1,"use":"pick","label":"选","among":[],"answers":["第 1 行"],"right":"对","notes":[],"after":[]},
       "children":[{"type":"Code","props":{"id":"c","language":"c","lines":[{"id":"1","text":"  a();"}]},"children":[]}]}]"##;
    let book = |files: &Files| Book::read(pack(files).unwrap()).unwrap();
    let set = |b: &Book| paper(b, folders.iter().map(|p| p.as_path()));
    let whole = book(&with("handout/a.json", question));
    let pdf = set(&whole).unwrap();
    assert!(pdf.starts_with(b"%PDF"));
    assert_eq!(pdf, set(&whole).unwrap());
    assert!(set(&whole.only("1.1").unwrap()).is_ok());
    let error = paper(&book(&files()), []).unwrap_err();
    assert!(error.contains("找不到字体"));
}

const SHELL: &str = "<title><!--lectio:title--></title><p id=a><!--lectio:params--></p><p id=b><!--lectio:package--></p>";

#[test]
fn a_page_holds_the_whole_book_and_nothing_in_it_ends_a_script() {
    let html = page(&Book::read(pack(&files()).unwrap()).unwrap(), SHELL).unwrap();
    assert!(!html.contains("</script"));
    assert!(html.contains("书 &lt;!--</title>"));
    assert!(html.contains("乙的程序") && !html.contains("<p id=b></p>"));
}

#[test]
fn a_part_holds_nothing_of_the_rest() {
    let book = Book::read(pack(&files()).unwrap())
        .unwrap()
        .only("1.1")
        .unwrap();
    let html = page(&book, SHELL).unwrap();
    assert!(html.contains("甲的程序") && !html.contains("乙的程序") && !html.contains("题b"));
    assert!(html.contains("<p id=b></p>") && html.contains("\"file\":null"));
    let error = Book::read(pack(&files()).unwrap())
        .unwrap()
        .only("9")
        .unwrap_err();
    assert!(error.contains("1.1、1.2"));
}

#[test]
fn a_formula_is_only_outlines() {
    let outline = &files()["outline.json"];
    for (from, to) in [
        ("M0,0 L1,1 Z", "M0,0<script>"),
        ("\"path\":0", "\"path\":1"),
        ("\"scale\":-0.5", "\"scale\":1e9"),
        ("\"text\":\"甲\"", "\"text\":\"甲乙\""),
    ] {
        assert!(outline.contains(from), "{from}");
        refused(&with("outline.json", &outline.replace(from, to)), "公式");
    }
}
