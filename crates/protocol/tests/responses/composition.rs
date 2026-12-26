use super::*;
use lectio_protocol::display_options;

fn program() -> Value {
    json!({"kind":"code","title":"两次读取","id":"memory",
           "entries":[{"id":"first","text":"read(3)"},{"id":"second","text":"read(3)"}]})
}

#[test]
fn independent_displays_must_resolve_exactly_to_the_material_the_reader_will_grade() {
    let options = json!(["第 1 行　read(3)", "第 2 行　read(3)"]);
    let p = part(json!({"kind":"mark","display":program(),"segments":options,"answer":[0]}));
    let second = part(
        json!({"kind":"select","display":program(),"options":options,"min":1,"max":1,"answer":[1]}),
    );
    let mut both = package(vec![p.clone(), second]);
    valid(&both);
    both["book"]["questions"][0]["parts"][1]["display"]["title"] = json!("另一个程序");
    invalid(
        &both,
        "PACKAGE_SEMANTIC",
        "book.questions[0].parts[1].display.id",
    );
    for (path, value, wire, expected) in [
        (
            "/display/entries/1/id",
            json!("first"),
            "PACKAGE_SEMANTIC",
            "display.entries[1].id",
        ),
        (
            "/display/entries/1/text",
            json!("read(8)"),
            "PACKAGE_SEMANTIC",
            "segments[1]",
        ),
        (
            "/display/entries/1/id",
            json!("constructor"),
            "PACKAGE_SHAPE",
            "display.entries[1].id",
        ),
        (
            "/display/kind",
            json!("script"),
            "PACKAGE_SHAPE",
            "display.kind",
        ),
        (
            "/display/entries/1/text",
            json!("\u{200b}"),
            "PACKAGE_SHAPE",
            "display.entries[1].text",
        ),
        (
            "/segments",
            json!(["1", "2", "3"]),
            "PACKAGE_SEMANTIC",
            "segments",
        ),
    ] {
        let mut changed = p.clone();
        *changed.pointer_mut(path).unwrap() = value;
        invalid_part(changed, wire, expected);
    }
    let mut changed = p.clone();
    changed["display"]["execute"] = json!("arbitraryCode()");
    invalid_part(changed, "PACKAGE_SHAPE", "display.execute");
    let mut presented = select();
    presented["display"] = program();
    invalid_part(presented, "PACKAGE_SEMANTIC", "presentation");
    let mut n = number();
    n["display"] = program();
    invalid_part(n, "PACKAGE_SHAPE", "display");
}

#[test]
fn display_grid_is_row_major_and_rejects_ambiguous_headings_and_wrong_cell_count() {
    let mut grid = program();
    grid["kind"] = json!("grid");
    grid["rows"] = json!(["甲", "乙"]);
    grid["columns"] = json!(["页号"]);
    assert_eq!(
        display_options(&grid, "table").unwrap(),
        vec![
            "第 1 行第 1 列（甲，页号）　read(3)",
            "第 2 行第 1 列（乙，页号）　read(3)"
        ]
    );
    for (path, value, expected) in [
        ("rows", json!(["甲", "甲\u{200b}"]), "table.rows[1]"),
        ("columns", json!(["é", "e\u{301}"]), "table.columns[1]"),
        ("rows", json!(["甲"]), "table.entries"),
        ("columns", json!([]), "table.columns"),
        (
            "entries",
            Value::Array(vec![json!({"id":"a","text":"t"}); 33]),
            "table.entries",
        ),
    ] {
        let mut bad = grid.clone();
        bad[path] = value;
        assert_eq!(
            display_options(&bad, "table").unwrap_err().path.as_deref(),
            Some(expected)
        );
    }
}
