//! One closed set of fields drives both the runtime shape checks and the checked-in
//! JSON Schema. Only tests need the schema file. Cross-reference checks run afterward.
use crate::{PackageError, display::valid_text};
use Rule::*;
use question::QUESTION;
use serde_json::Value;

mod question;
#[cfg(test)]
mod schema;

/// Check the declared capture before an authoring tool supplies a numeric
/// placeholder. Trace references and queue contents still require a full book.
pub fn validate_capture_spec(spec: &Value, path: &str) -> Result<(), PackageError> {
    question::CAPTURE.check(spec, path)
}

type Fields = &'static [(&'static str, Rule)];

#[derive(Clone, Copy)]
pub(super) enum Rule {
    Id,
    PackageId,
    Text(usize),
    Display,
    Metadata,
    Code,
    Language,
    Base64,
    Bool,
    Integer(u64, u64),
    Integers(&'static [u64]),
    Decimal,
    UnsignedDecimal,
    Choice(&'static [&'static str]),
    List(&'static Rule, usize, usize),
    Record(Fields),
    Variant(&'static [Fields], &'static str),
}

const RESERVED: &[&str] = &[
    "constructor",
    "prototype",
    "__proto__",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "hasOwnProperty",
    "isPrototypeOf",
    "propertyIsEnumerable",
    "toLocaleString",
    "toString",
    "valueOf",
];

const LABEL: Rule = Text(512);
const BODY: Rule = Text(8192);
const IDS: Rule = List(&Id, 0, 128);
const VERSION: Rule = Text(128);
const MAX_BASE64: usize = (4 * 1024 * 1024_usize).div_ceil(3) * 4;

// A leading ? denotes an optional field. Only the four manifest metadata fields
// permit an explicit null. The first field distinguishes alternatives of a variant.
pub(super) const MANIFEST: Rule = Record(&[
    ("protocol", Choice(&["0.1"])),
    ("id", PackageId),
    ("title", LABEL),
    ("version", VERSION),
    ("?repository", Metadata),
    ("?sourceRevision", Metadata),
    ("?homepage", Metadata),
    ("?license", Metadata),
]);

const DISPLAY_ENTRIES: Rule = List(&Record(&[("id", Id), ("text", LABEL)]), 2, 32);
pub(super) const DISPLAY: Rule = Variant(
    &[
        &[
            ("kind", Choice(&["code", "steps"])),
            ("id", Id),
            ("title", LABEL),
            ("entries", DISPLAY_ENTRIES),
        ],
        &[
            ("kind", Choice(&["grid"])),
            ("id", Id),
            ("title", LABEL),
            ("rows", List(&Text(64), 1, 8)),
            ("columns", List(&Text(64), 1, 8)),
            ("entries", DISPLAY_ENTRIES),
        ],
    ],
    "展示对象须为 code、steps 或 grid",
);

const ASSET: Rule = Record(&[
    ("id", Id),
    ("mime", Choice(&["image/png", "image/jpeg"])),
    ("data", Base64),
]);
const CITATION: Rule = Record(&[
    ("id", Id),
    ("title", LABEL),
    ("?locator", LABEL),
    ("?url", Text(2048)),
]);
const CONCEPT: Rule = Record(&[
    ("id", Id),
    ("title", LABEL),
    ("definition", BODY),
    ("?aliases", List(&LABEL, 0, 64)),
    ("?requires", IDS),
    ("?partOf", IDS),
    ("?related", IDS),
    ("?objectives", IDS),
]);
const REVIEW: Rule = Record(&[("missed", Id), ("variant", Id)]);
const PLAN: Rule = Record(&[
    ("id", Id),
    ("title", LABEL),
    ("questions", List(&Id, 1, 256)),
    ("?mode", Choice(&["practice", "exam"])),
    ("?review", REVIEW),
    ("?reserve", Bool),
]);
const STEP: Rule = Record(&[("at", Integer(1, 40)), ("caption", BODY)]);
const PORT: Rule = Record(&[("trace", Id), ("field", Choice(&["step", "frames"]))]);
const BIND: Rule = Record(&[("?step", PORT), ("?frames", PORT)]);
const BLOCK: Rule = Variant(
    &[
        &[("kind", Choice(&["text"])), ("markdown", BODY)],
        &[
            ("kind", Choice(&["code"])),
            ("language", Language),
            ("source", Code),
        ],
        &[("kind", Choice(&["math"])), ("tex", LABEL)],
        &[("kind", Choice(&["image"])), ("asset", Id), ("alt", BODY)],
        &[("kind", Choice(&["cite"])), ("citation", Id)],
        &[
            ("kind", Choice(&["activity"])),
            ("question", Id),
            ("record", Bool),
        ],
        &[
            ("kind", Choice(&["reflect"])),
            ("prompt", BODY),
            ("answer", BODY),
            ("criteria", List(&BODY, 1, 16)),
        ],
        &[
            ("kind", Choice(&["trace"])),
            ("id", Id),
            ("sequence", List(&Integer(0, 99), 2, 40)),
            ("frames", Integer(3, 4)),
            ("?bind", BIND),
            ("alt", BODY),
        ],
        &[
            ("kind", Choice(&["steps"])),
            ("trace", Id),
            ("steps", List(&STEP, 1, 40)),
        ],
        &[
            ("kind", Choice(&["fallback"])),
            ("capability", LABEL),
            ("alt", BODY),
        ],
    ],
    "未知或缺失的内容块类型",
);
const SECTION: Rule = Record(&[
    ("anchor", Id),
    ("title", LABEL),
    ("teaches", IDS),
    ("references", IDS),
    ("blocks", List(&BLOCK, 1, 256)),
]);
const LECTURE: Rule = Record(&[
    ("id", Id),
    ("title", LABEL),
    ("headline", LABEL),
    ("sections", List(&SECTION, 1, 256)),
]);
const PATH_NODE: Rule = Variant(
    &[&[("concept", Id)], &[("plan", Id)]],
    "路径节点必须引用一个概念或一个计划",
);
const BOOK: Rule = Record(&[
    ("id", PackageId),
    ("title", LABEL),
    ("version", VERSION),
    ("subtitle", LABEL),
    ("author", LABEL),
    ("lectures", List(&LECTURE, 1, 4096)),
    ("concepts", List(&CONCEPT, 1, 16384)),
    ("questions", List(&QUESTION, 0, 16384)),
    ("plans", List(&PLAN, 0, 2048)),
    ("path", List(&PATH_NODE, 1, 18432)),
    ("?citations", List(&CITATION, 0, 8192)),
]);
pub(super) const PACKAGE: Rule = Record(&[
    ("format", Choice(&["lectio"])),
    ("manifest", MANIFEST),
    ("book", BOOK),
    ("assets", List(&ASSET, 0, 512)),
]);

fn valid_id(s: &str, package: bool) -> bool {
    let mut bytes = s.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    let syntax_ok = if package {
        s.len() <= 128
            && first.is_ascii_alphanumeric()
            && bytes.all(|b| b.is_ascii_alphanumeric() || b".-_".contains(&b))
    } else {
        s.len() <= 80
            && first.is_ascii_lowercase()
            && bytes.all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b".-".contains(&b))
    };
    syntax_ok && !RESERVED.contains(&s)
}

fn child(path: &str, key: &str) -> String {
    if path.is_empty() {
        key.into()
    } else {
        format!("{path}.{key}")
    }
}

impl Rule {
    pub(super) fn check(self, value: &Value, path: &str) -> Result<(), PackageError> {
        let fail = |why: &str| PackageError::at("PACKAGE_SHAPE", path, why);
        match self {
            Display => DISPLAY.check(value, path)?,
            Record(fields) => {
                let object = value.as_object().ok_or_else(|| fail("应为对象"))?;
                for (key, rule) in fields {
                    let name = key.trim_start_matches('?');
                    if let Some(v) = object.get(name) {
                        rule.check(v, &child(path, name))?;
                    } else if !key.starts_with('?') {
                        return Err(PackageError::at(
                            "PACKAGE_SHAPE",
                            &child(path, name),
                            "缺少必填字段",
                        ));
                    }
                }
                for name in object.keys() {
                    if !fields
                        .iter()
                        .any(|(key, _)| key.trim_start_matches('?') == name)
                    {
                        // Only append simple keys, so a supplied dot or bracket cannot
                        // point a diagnostic into an unrelated object.
                        let location = if !name.is_empty()
                            && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
                        {
                            child(path, name)
                        } else {
                            path.into()
                        };
                        return Err(PackageError::at(
                            "PACKAGE_SHAPE",
                            &location,
                            format!("未知字段 {name:?}，请移除"),
                        ));
                    }
                }
            }
            Variant(alternatives, missing) => {
                if !value.is_object() {
                    return Err(fail("应为对象"));
                }
                for &fields in alternatives {
                    let (key, discriminator) = fields[0];
                    if let Some(v) = value.get(key)
                        && match discriminator {
                            Choice(kinds) => v.as_str().is_some_and(|s| kinds.contains(&s)),
                            _ => true,
                        }
                    {
                        return Record(fields).check(value, path);
                    }
                }
                return Err(if alternatives[0][0].0 == "kind" {
                    PackageError::at("PACKAGE_SHAPE", &format!("{path}.kind"), missing)
                } else {
                    fail(missing)
                });
            }
            List(rule, min, max) => {
                let list = value.as_array().ok_or_else(|| fail("应为数组"))?;
                if !(min..=max).contains(&list.len()) {
                    return Err(fail(&format!("数组长度须为 {min} 至 {max}")));
                }
                for (i, item) in list.iter().enumerate() {
                    rule.check(item, &format!("{path}[{i}]"))?;
                }
            }
            Bool => {
                if !value.is_boolean() {
                    return Err(fail("应为布尔值"));
                }
            }
            Integer(min, max) => {
                if !value.as_u64().is_some_and(|n| (min..=max).contains(&n)) {
                    return Err(fail(&format!("须为 {min} 至 {max} 的整数")));
                }
            }
            Integers(choices) => {
                if !value.as_u64().is_some_and(|n| choices.contains(&n)) {
                    return Err(fail(&format!("只接受这些整数 {choices:?}")));
                }
            }
            Metadata if value.is_null() => {}
            _ => {
                let s = value.as_str().ok_or_else(|| fail("应为字符串"))?;
                match self {
                    Decimal | UnsignedDecimal if !question::decimal(s, matches!(self, Decimal)) => {
                        let sign = if matches!(self, Decimal) {
                            ""
                        } else {
                            "非负"
                        };
                        return Err(fail(&format!(
                            "请用{sign}十进制字符串，整数 1 至 9 位，小数最多 6 位，不用科学计数法"
                        )));
                    }
                    Id if !valid_id(s, false) => {
                        return Err(fail(
                            "无效或保留的局部 ID（小写字母开头，只含小写字母、数字、点和短横线，最多 80 字符）",
                        ));
                    }
                    PackageId if !valid_id(s, true) => {
                        return Err(fail("无效或保留的包 ID（最多 128 字符）"));
                    }
                    Text(_)
                        if matches!(path, "manifest.version" | "book.version")
                            && !crate::display::edition(s) =>
                    {
                        return Err(fail("版本不能包含不可见格式符或首尾空白"));
                    }
                    Text(max) if !valid_text(s, max, false) => {
                        return Err(fail(&format!(
                            "须为 1 至 {max} 字的单行文字，须有可见内容且不能含控制符"
                        )));
                    }
                    Metadata if !s.is_empty() && !valid_text(s, 2048, false) => {
                        return Err(fail("可选元数据如非空，须为 2048 字以内的可见单行文字"));
                    }
                    Code if !valid_text(s, 65536, true) => {
                        return Err(fail("代码限 1 至 65536 字，须有可见内容，可用换行和制表符"));
                    }
                    Language
                        if !(1..=32).contains(&s.len())
                            || !s
                                .bytes()
                                .all(|b| b.is_ascii_alphanumeric() || b"_+.#-".contains(&b)) =>
                    {
                        return Err(fail("无效的代码语言标记，可使用 text"));
                    }
                    Base64 if s.is_empty() || s.len() > MAX_BASE64 => {
                        return Err(fail("图片不能为空或超过 4 MiB"));
                    }
                    Choice(choices) if !choices.contains(&s) => {
                        return Err(fail(&format!("只接受 {}", choices.join("、"))));
                    }
                    _ => {}
                }
            }
        }
        Ok(())
    }
}
