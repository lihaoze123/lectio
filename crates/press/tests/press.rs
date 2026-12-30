use lectio_press::{Book, pack, page, paper};
use std::{
    collections::BTreeMap,
    io::{Cursor, Write},
};
use zip::{ZipWriter, write::SimpleFileOptions};

type Files = BTreeMap<String, String>;
const NONE: BTreeMap<String, Vec<u8>> = BTreeMap::new();
fn files() -> Files {
    let lesson = |n: u8, id: &str| {
        format!(
            r#"{{"number":"1.{n}","id":"{id}","title":"题{id}</script>","name":"{id}","headed":false,"headings":[],"points":[{{"id":"p-{id}","title":"点","under":"题"}}],"questions":[],"text":[{{"text":"题","under":"题"}},{{"text":"图","board":"b"}}],"formulas":{{"a<b":{{"paths":["M0,0 L1,1 Z"],"terms":[{{"width":1,"height":0.7,"depth":0.2,"shapes":[{{"x":0,"y":0.7,"path":0,"scale":-0.5,"stroke":false}}],"rules":[],"labels":[{{"x":0,"y":0.7,"scale":1,"text":"甲"}}]}}]}}}},"drill":[]}}"#
        )
    };
    let outline = format!(
        r#"{{"chapters":[{{"title":"章","lessons":[{},{}]}}],"sets":[]}}"#,
        lesson(1, "a"),
        lesson(2, "b")
    );
    [
        ("manifest.json", r#"{"format":"lectio-1","sdk":"0.1","id":"x","title":"书 <!--","version":"1.0.0","authors":["我"],"source":false}"#),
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
    let error = pack(files, &NONE).expect_err(words);
    assert!(error.contains(words), "{error} / {words}");
}

#[test]
fn the_same_files_give_the_same_bytes() {
    let bytes = pack(&files(), &NONE).unwrap();
    assert_eq!(bytes, pack(&files(), &NONE).unwrap());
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

// Lesson a with a question to practise.
fn practised() -> Files {
    let outline = &files()["outline.json"];
    let mut all = with(
        "outline.json",
        &outline
            .replacen(
                "\"drill\":[]",
                r#""practice":{"questions":[{"name":"q","under":"题"}],"formulas":{}},"drill":["q"]"#,
                1,
            )
            .replace(
                "\"sets\":[]",
                r#""sets":[{"id":"s","title":"测验","questions":["a/q"]}]"#,
            ),
    );
    all.insert("practice/a.js".into(), "练习的程序".into());
    all
}

#[test]
fn practice_goes_along_and_every_name_leads_somewhere() {
    let book = Book::read(pack(&practised(), &NONE).unwrap()).unwrap();
    assert_eq!(book.practice("a"), Some("练习的程序"));
    assert_eq!(book.practice("b"), None);
    let names: Vec<_> = book.names().into_iter().collect();
    assert_eq!(names, ["知识点 p-a", "知识点 p-b", "题目 a/q"]);
    let part = book.only("1.1").unwrap();
    assert!(part.practice("a").is_none() && part.outline.sets.is_empty());
    let broken = |from: &str, to: &str, words: &str| {
        let mut all = practised();
        let outline = &all["outline.json"];
        assert!(outline.contains(from), "{from}");
        let outline = outline.replace(from, to);
        all.insert("outline.json".into(), outline);
        refused(&all, words);
    };
    broken("p-b", "p-a", "知识点 p-a 出现了两次");
    broken("[\"q\"]", "[\"w\"]", "a/w 找不到");
    broken("a/q", "b/q", "b/q 找不到");
    broken(
        "\"q\",\"under\":\"题\"",
        "\"q\",\"under\":\"无\"",
        "没有对应的知识点",
    );
    broken("\"name\":\"q\",", "", "练习不对");
    let mut less = practised();
    less.remove("practice/a.js");
    refused(&less, "缺少 practice/a.js");
}

#[test]
fn a_cover_is_the_picture_its_name_says() {
    let png = b"\x89PNG\r\n\x1a\n....".to_vec();
    let cover = |name: &str, bytes: &[u8]| pack(&files(), &[(name.into(), bytes.to_vec())].into());
    let book = Book::read(cover("cover.png", &png).unwrap()).unwrap();
    assert_eq!(book.cover(), Some(&("cover.png".into(), png.clone())));
    assert!(book.only("1.1").unwrap().cover().is_none());
    assert!(cover("cover.webp", b"RIFF1234WEBP").is_ok());
    assert!(cover("cover.jpg", &png).unwrap_err().contains("扩展名"));
    assert!(
        cover("cover.svg", b"<svg/>")
            .unwrap_err()
            .contains("cover.svg")
    );
    let big = [&png[..], &vec![0; 5 << 20]].concat();
    assert!(cover("cover.png", &big).unwrap_err().contains("4 MB"));
}

#[test]
fn a_photo_goes_along_with_the_lesson_that_shows_it() {
    let png = b"\x89PNG\r\n\x1a\n....".to_vec();
    let mut shown = files();
    let outline = shown.get_mut("outline.json").unwrap();
    *outline = outline.replacen(
        "\"drill\":[]",
        r#""pictures":{"a.png":"01.png"},"drill":[]"#,
        1,
    );
    let zip = |files: &Files, name: &str| pack(files, &[(name.into(), png.clone())].into());
    let book = || Book::read(zip(&shown, "pictures/01.png").unwrap()).unwrap();
    let html = page(&book(), SHELL).unwrap();
    assert!(html.contains(r#""pictures":{"01.png":"data:image/png;base64,iVBOR"#));
    assert_eq!(book().only("1.1").unwrap().pictures().len(), 1);
    assert!(book().only("1.2").unwrap().pictures().is_empty());
    assert!(
        pack(&shown, &NONE)
            .unwrap_err()
            .contains("缺少 pictures/01.png")
    );
    let spare = zip(&files(), "pictures/01.png").unwrap_err();
    assert!(spare.contains("不认识的文件"));
    assert!(
        zip(&shown, "pictures/01.jpg")
            .unwrap_err()
            .contains("扩展名")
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

fn speaking(files: &mut Files, language: &str) {
    let text = files.get_mut("manifest.json").unwrap();
    *text = text.replace(
        "\"source\"",
        &format!("\"language\":\"{language}\",\"source\""),
    );
}

#[test]
fn a_page_names_the_language_of_its_book() {
    let of = |language: Option<&str>| {
        let mut all = files();
        language.inspect(|l| speaking(&mut all, l));
        Book::read(pack(&all, &NONE)?).and_then(|b| page(&b, SHELL))
    };
    assert!(of(None).unwrap().starts_with("<html lang=\"zh-CN\">"));
    let english = of(Some("en")).unwrap();
    assert!(english.starts_with("<html lang=\"en\">") && english.contains("\"language\":\"en\""));
    let error = of(Some("en'><script>")).unwrap_err();
    assert!(error.contains("language"));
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
    let book = |files: &Files| Book::read(pack(files, &NONE).unwrap()).unwrap();
    let set = |b: &Book| paper(b, folders.iter().map(|p| p.as_path()));
    let whole = book(&with("handout/a.json", question));
    let pdf = set(&whole).unwrap();
    assert!(pdf.starts_with(b"%PDF"));
    assert_eq!(pdf, set(&whole).unwrap());
    assert!(set(&whole.only("1.1").unwrap()).is_ok());
    let english = question.replace("第 1 行", "Line 1");
    let mut foreign = with("handout/a.json", &english);
    speaking(&mut foreign, "en");
    assert_ne!(set(&book(&foreign)).unwrap(), pdf);
    let error = paper(&book(&files()), []).unwrap_err();
    assert!(error.contains("找不到字体"));
}

const SHELL: &str = "<html lang=\"<!--lectio:language-->\"><title><!--lectio:title--></title><p id=a><!--lectio:params--></p><p id=b><!--lectio:package--></p>";

#[test]
fn a_page_holds_the_whole_book_and_nothing_in_it_ends_a_script() {
    let html = page(&Book::read(pack(&files(), &NONE).unwrap()).unwrap(), SHELL).unwrap();
    assert!(!html.contains("</script"));
    assert!(html.contains("书 &lt;!--</title>"));
    assert!(html.contains("乙的程序") && !html.contains("<p id=b></p>"));
}

#[test]
fn a_part_holds_nothing_of_the_rest() {
    let book = Book::read(pack(&files(), &NONE).unwrap())
        .unwrap()
        .only("1.1")
        .unwrap();
    let html = page(&book, SHELL).unwrap();
    assert!(html.contains("甲的程序") && !html.contains("乙的程序") && !html.contains("题b"));
    assert!(html.contains("<p id=b></p>") && html.contains("\"file\":null"));
    let error = Book::read(pack(&files(), &NONE).unwrap())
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
