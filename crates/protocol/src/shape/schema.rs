//! Generate only in tests, so runtime builds don't require the repository layout.
use super::*;
use serde_json::{Map, json};
use std::path::Path;

fn text(max: usize, code: bool) -> Value {
    let controls = if code {
        r"[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]"
    } else {
        r"[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\ufeff]"
    };
    json!({
        "type":"string", "minLength":1, "maxLength":max,
        "pattern":r"\S", "not":{"pattern":controls}
    })
}

fn id(package: bool) -> Value {
    let pattern = if package {
        r"^[A-Za-z0-9][A-Za-z0-9._-]*$"
    } else {
        r"^[a-z][a-z0-9.-]*$"
    };
    json!({
        "type":"string", "maxLength": if package {128} else {80},
        "pattern":pattern, "not":{"enum":RESERVED}
    })
}

impl Rule {
    fn schema(self) -> Value {
        match self {
            Id => json!({"$ref":"#/$defs/id"}),
            PackageId => json!({"$ref":"#/$defs/packageId"}),
            Text(512) => json!({"$ref":"#/$defs/label"}),
            Text(8192) => json!({"$ref":"#/$defs/body"}),
            Text(max) => text(max, false),
            Display => json!({"$ref":"#/$defs/display"}),
            Metadata => json!({"$ref":"#/$defs/metadata"}),
            Code => text(65536, true),
            Language => json!({"type":"string", "pattern":r"^[A-Za-z0-9_+.#-]{1,32}$"}),
            Base64 => json!({
                "type":"string", "contentEncoding":"base64", "minLength":1,
                "maxLength":MAX_BASE64, "pattern":r"^[A-Za-z0-9+/]+={0,2}$"
            }),
            Bool => json!({"type":"boolean"}),
            Integer(min, max) => json!({"type":"integer", "minimum":min,"maximum":max}),
            Integers(choices) => json!({"type":"integer", "enum":choices}),
            Decimal | UnsignedDecimal => {
                let sign = if matches!(self, Decimal) { "-?" } else { "" };
                json!({"type":"string", "pattern":format!(r"^{sign}[0-9]{{1,9}}(\.[0-9]{{1,6}})?$"),"not":{"pattern":r"[\n\r\u2028\u2029]"}})
            }
            Choice([only]) => json!({"const":only}),
            Choice(choices) => json!({"enum":choices}),
            List(rule, min, max) => json!({
                "type":"array", "minItems":min,"maxItems":max, "items":rule.schema()
            }),
            Record(fields) => {
                let mut required = Vec::new();
                let mut properties = Map::new();
                for (key, rule) in fields {
                    if !key.starts_with('?') {
                        required.push(*key);
                    }
                    let name = key.trim_start_matches('?');
                    assert!(properties.insert(name.to_owned(), rule.schema()).is_none());
                }
                json!({"type":"object", "required":required, "properties": properties, "additionalProperties":false})
            }
            Variant(choices, _) => json!({
                "oneOf":choices.iter().map(|fields| Record(fields).schema()).collect::<Vec<_>>()
            }),
        }
    }
}

#[test]
fn distribution_schema_matches_loader() {
    let mut root = PACKAGE.schema();
    root["$schema"] = "https://json-schema.org/draft/2020-12/schema".into();
    root["title"] = "Lectio 0.1 离线知识包".into();
    root["description"] =
        "由 crates/protocol 字段定义生成。仅描述结构，完整校验请使用共享 Rust 加载器。".into();
    root["$defs"] = json!({
        "display":DISPLAY.schema(),
        "id": id(false), "packageId": id(true),
        "label": text(512, false), "body": text(8192, false),
        "metadata":{"anyOf":[{"type":"null"},{"const":""}, text(2048,false)]}
    });
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../schemas/package.schema.json");
    if std::env::var("LECTIO_UPDATE_SCHEMA").as_deref() == Ok("1") {
        std::fs::write(&path, serde_json::to_string_pretty(&root).unwrap() + "\n").unwrap();
    }
    let actual: Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    assert_eq!(actual, root, "请重新生成知识包 Schema");
}
