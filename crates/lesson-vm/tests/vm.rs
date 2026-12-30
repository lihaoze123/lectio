use lectio_lesson_vm::Lesson;
use std::time::{Duration, Instant};

// A stand-in for the real SDK: the lesson exports the function that answers events.
const SDK: &str = "globalThis.__lectio = { start(lesson) { const m = { exports: {} }; lesson(() => ({}), m, m.exports); return m.exports; } };";
fn open(program: &str) -> Result<Lesson, String> {
    Lesson::open(SDK.into(), program.into()).map(|(lesson, _)| lesson)
}
fn fails(program: &str, words: &str) {
    match open(program) {
        Ok(_) => panic!("ran: {program}"),
        Err(e) => assert!(e.contains(words), "{program} -> {e}"),
    }
}

#[test]
fn nothing_outside_can_be_reached() {
    for name in [
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "process",
        "Date",
        "performance",
        "eval",
        "setTimeout",
        "std",
        "os",
        "__lectio",
        "WeakRef",
        "SharedArrayBuffer",
    ] {
        fails(
            &format!(
                "if (typeof {name} !== 'undefined') throw Error('found'); throw Error('none');"
            ),
            "none",
        );
    }
    fails(
        "if (typeof Math.random !== 'undefined') throw Error('found'); throw Error('none');",
        "none",
    );
    fails("import('fs'); throw Error('kept going')", "");
}

#[test]
fn a_lesson_that_does_not_end_is_ended() {
    let start = Instant::now();
    fails("for (;;);", "太长");
    fails("for (;;) { try { for (;;); } catch {} }", "太长");
    assert!(start.elapsed() < Duration::from_secs(4));
    fails("const a = []; for (;;) a.push(new Array(1e5).fill(1));", "");
    fails("(function f() { f(); })();", "");
    fails(
        "module.exports = () => ({ tree: [], problems: [{ message: 'x'.repeat(3e6) }] });",
        "太多",
    );
}

#[test]
fn lessons_do_not_see_each_other_and_outlive_each_other() {
    let count = "globalThis.n = globalThis.n || 0; module.exports = (e) => { if (e.hang) for (;;); return { tree: [{ id: 1, type: 'Prose', props: { markdown: String(n++) }, children: [] }], problems: [] }; };";
    let mut a = open(count).unwrap();
    let mut b = open(count).unwrap();
    a.send("{}".into()).unwrap();
    let text = |lesson: &mut Lesson| {
        lesson.send("{}".into()).unwrap().tree[0].props["markdown"].to_string()
    };
    assert_eq!(
        (text(&mut a), text(&mut b)),
        ("\"2\"".into(), "\"1\"".into())
    );
    assert!(a.send("{\"hang\":1}".into()).unwrap_err().contains("太长"));
    assert!(a.send("{}".into()).is_err());
    assert_eq!(text(&mut b), "\"2\"");
}

// Each of these ends with something still held. Freeing the interpreter must not abort.
#[test]
fn an_unfinished_lesson_is_freed() {
    for program in [
        "import('fs'); throw Error('x')",
        "async function f() { await new Promise(() => {}); } f(); throw Error('x')",
        "async function f() { for (;;) await 1; } f(); module.exports = () => ({ tree: [], problems: [] });",
        "function* g() { yield 1; } globalThis.a = g(); a.next(); throw Error('x')",
        "async function* g() { yield 1; } globalThis.a = g(); a.next(); throw Error('x')",
        "globalThis.a = {}; a.a = a; a.f = () => a; throw a",
        "const m = new Map(); m.set(m, new WeakMap([[m, m]])); throw m",
        "globalThis.r = /(a+)+$/; r.test('a'.repeat(40) + 'b')",
        "class A { static #x = new A(); } globalThis.A = A; Object.defineProperty(globalThis, 'z', { get() { for (;;); } }); z",
        "const s = []; for (;;) s.push({ a: {} });",
        "new Promise((_, no) => no(1)); Promise.reject(2); throw Error('x')",
        "[1, 2].sort(() => { for (;;); })",
        "JSON.stringify({ toJSON() { for (;;); } })",
    ] {
        drop(open(program));
    }
}

// packages/compiler/test/page.test.ts runs the same cases against the check a page uses.
#[test]
fn only_known_components_and_props_come_through() {
    let cases: Vec<serde_json::Value> = serde_json::from_str(include_str!("turns.json")).unwrap();
    for case in cases {
        let result = open(&format!(
            "module.exports = () => ({{ tree: {}, problems: [] }});",
            case["tree"]
        ));
        match (case["refused"].as_str(), result.err()) {
            (None, None) => {}
            (Some(words), Some(error)) if error.contains(words) => {}
            (wanted, got) => panic!("{} -> {got:?}, not {wanted:?}", case["tree"]),
        }
    }
}

#[test]
fn one_made_ready_serves_one_lesson_and_has_no_hole() {
    let probe = "if (globalThis.left) throw Error('another was here'); globalThis.left = 1; if (typeof eval !== 'undefined' || typeof __lectio !== 'undefined') throw Error('hole'); module.exports = () => ({ tree: [], problems: [] });";
    for _ in 0..3 {
        Lesson::prepare(SDK.into()).unwrap();
        Lesson::prepare(SDK.into()).unwrap();
        open(probe).unwrap();
        open(probe).unwrap();
    }
    // One that does not end has its own time, not what is left of making it ready.
    Lesson::prepare(SDK.into()).unwrap();
    fails("for (;;);", "太长");
}
