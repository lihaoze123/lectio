//! A question has one closed response form. No recipe or executable expression
//! survives into either of these wire formats.
use super::*;

// In every variant the first field selects the alternative. Keep the common
// fields in one place so the schema and loader cannot diverge between kinds.
macro_rules! part {
    ($kind:literal, $($field:expr),+ $(,)?) => {
        &[
            ("kind", Choice(&[$kind])),
            ("label", LABEL),
            ("target", Id),
            ("reason", BODY),
            $($field),+
        ]
    };
}

const OPTIONS: Rule = List(&BODY, 2, 16);
const INDICES: Rule = List(&Integer(0, 15), 1, 16);
const SIDE: Rule = List(&BODY, 2, 8);
const PART: Rule = Variant(
    &[
        part!(
            "select",
            ("?display", Display),
            ("options", OPTIONS),
            ("answer", INDICES),
            ("min", Integer(1, 16)),
            ("max", Integer(1, 16)),
            ("?presentation", Choice(&["list", "compact"])),
        ),
        part!("text", ("accept", List(&BODY, 1, 16)), ("?foldCase", Bool)),
        part!(
            "number",
            ("answer", Decimal),
            ("?base", Integers(&[2, 8, 10, 16])),
            ("?tolerance", UnsignedDecimal),
            ("?unit", LABEL),
        ),
        part!(
            "adjust",
            ("min", Integer(0, 10000)),
            ("max", Integer(0, 10000)),
            ("step", Integer(1, 10000)),
            ("answer", Integer(0, 10000)),
        ),
        part!(
            "order",
            ("?display", Display),
            ("options", OPTIONS),
            ("answer", List(&Integer(0, 15), 2, 16))
        ),
        part!(
            "match",
            ("left", SIDE),
            ("right", SIDE),
            ("answer", List(&Integer(0, 7), 2, 8))
        ),
        part!(
            "assemble",
            ("?display", Display),
            ("options", OPTIONS),
            ("answer", INDICES)
        ),
        part!(
            "classify",
            ("items", OPTIONS),
            ("categories", SIDE),
            ("answer", List(&Integer(0, 7), 2, 16)),
        ),
        part!(
            "place",
            ("slots", List(&BODY, 1, 8)),
            ("items", OPTIONS),
            ("answer", List(&Integer(0, 15), 1, 8)),
        ),
        part!(
            "mark",
            ("?display", Display),
            ("segments", List(&BODY, 2, 32)),
            ("answer", List(&Integer(0, 31), 1, 32)),
        ),
        part!(
            "connect",
            ("nodes", SIDE),
            ("directed", Bool),
            ("answer", List(&List(&Integer(0, 7), 2, 2), 1, 16)),
        ),
        part!(
            "recall",
            ("reference", BODY),
            ("?criteria", List(&BODY, 1, 8)),
        ),
        part!("reveal", ("reference", BODY)),
        part!("self-assess", ("?labels", List(&LABEL, 3, 3))),
        part!("rubric", ("criteria", List(&BODY, 1, 8))),
        part!(
            "sequence",
            ("grader", Choice(&["fifo-faults-v1"])),
            ("sequence", List(&Integer(0, 99), 3, 16)),
            ("frames", Integer(3, 4)),
        ),
    ],
    "未知或缺失的作答类型",
);

pub(super) const CAPTURE: Rule = Record(&[
    ("kind", Choice(&["fifo-victim-v1"])),
    ("trace", Id),
    ("at", Integer(1, 39)),
]);

const GENERATOR: Rule = Record(&[
    ("kind", Choice(&["page-split-v1"])),
    (
        "pageSize",
        Integers(&[256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536]),
    ),
]);

macro_rules! question {
    ($($field:expr),+ $(,)?) => {
        &[
            $($field),+,
            ("id", Id),
            ("targets", List(&Id, 1, 16)),
            ("scope", Choice(&["standalone", "inline"])),
            ("prompt", BODY),
            ("explanation", BODY),
            ("hint", BODY),
            ("lecture", Id),
            ("anchor", Id),
        ]
    };
}

pub(super) const QUESTION: Rule = Variant(
    &[
        question!(
            ("parts", List(&PART, 1, 8)),
            ("?timing", Choice(&["submit", "checkpoint", "immediate"])),
            ("?generator", GENERATOR),
            ("?capture", CAPTURE),
        ),
        question!(
            ("options", OPTIONS),
            ("correct", Integer(0, 15)),
            ("feedback", List(&BODY, 2, 16)),
        ),
    ],
    "请声明 parts，或为单选题填写 options、correct 和 feedback",
);

pub(super) fn decimal(raw: &str, signed: bool) -> bool {
    let value = if signed {
        raw.strip_prefix('-').unwrap_or(raw)
    } else {
        raw
    };
    let digits =
        |s: &str, max| (1..=max).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit());
    match value.split_once('.') {
        Some((whole, fraction)) => digits(whole, 9) && digits(fraction, 6),
        None => digits(value, 9),
    }
}
