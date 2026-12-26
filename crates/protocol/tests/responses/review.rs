use super::*;
use lectio_protocol::{ReviewMode, publication_warnings, review_mode};

fn activities() -> [Value; 6] {
    [
        recall(),
        part(json!({"kind":"recall","reference":"命中无需再次装入。"})),
        part(json!({"kind":"reveal","reference":"访问后队列仍为 2、1、4。"})),
        part(json!({"kind":"self-assess"})),
        part(json!({"kind":"self-assess","labels":["想不起来","记得一部分","能复述"]})),
        part(json!({"kind":"rubric","criteria":["明确页框数","说明队首"]})),
    ]
}

#[test]
fn reviews_have_no_objective_grade_and_only_ratings_have_a_level() {
    assert_eq!(review_mode(&number()), None);
    for (i, response) in activities().into_iter().enumerate() {
        let expected = if matches!(i, 0 | 3 | 4) {
            ReviewMode::SelfAssessed
        } else {
            ReviewMode::Unscored
        };
        let mut doc = package(vec![response.clone()]);
        valid(&doc);
        assert_eq!(review_mode(&response), Some(expected));
        doc["book"]["questions"][0]["timing"] = json!("submit");
        valid(&doc);
        doc["book"]["plans"][0]["mode"] = json!("exam");
        invalid(&doc, "PACKAGE_SEMANTIC", "book.plans[0].questions[0]");
        doc["book"]["plans"][0]["reserve"] = json!(true);
        invalid(&doc, "PACKAGE_SEMANTIC", "book.plans[0].questions[0]");
        for timing in ["checkpoint", "immediate"] {
            let mut bad = package(vec![response.clone()]);
            bad["book"]["questions"][0]["timing"] = json!(timing);
            invalid(&bad, "PACKAGE_SEMANTIC", "book.questions[0].timing");
        }
        invalid(
            &package(vec![number(), response.clone()]),
            "PACKAGE_SEMANTIC",
            "book.questions[0].parts[1].kind",
        );
        invalid(
            &package(vec![response.clone(), recall()]),
            "PACKAGE_SEMANTIC",
            "book.questions[0].parts[0].kind",
        );
        let mut with_score = response;
        with_score["answer"] = json!(1);
        invalid_part(with_score, "PACKAGE_SHAPE", "answer");
    }
}

#[test]
fn reviews_are_valid_in_context_and_fallbacks_do_not_promise_points() {
    for item in activities() {
        let mut doc = package(vec![item]);
        doc["book"]["questions"][0]["scope"] = json!("inline");
        doc["book"]["plans"] = json!([]);
        doc["book"]["lectures"][0]["sections"][0]["blocks"] = json!([
            {"kind":"fallback","capability":"模拟器","alt":"按装入时间排队。"},
            {"kind":"activity","question":"trial","record":true}
        ]);
        valid(&doc);
        let warnings = publication_warnings(&doc);
        assert_eq!(warnings.len(), 1);
        assert!(warnings[0].contains("自评或对照题 trial"));
        doc["book"]["lectures"][0]["sections"][0]["blocks"][1]["record"] = json!(false);
        valid(&doc);
        assert!(publication_warnings(&doc).is_empty());
    }
}

#[test]
fn fields_are_closed_and_legacy_card_criteria_stay_compatible() {
    for (raw, path) in [
        (json!({"kind":"recall"}), "reference"),
        (
            json!({"kind":"recall","reference":"参考","criteria":[]}),
            "criteria",
        ),
        (
            json!({"kind":"recall","reference":"参考","criteria":null}),
            "criteria",
        ),
        (json!({"kind":"reveal"}), "reference"),
        (json!({"kind":"reveal","reference":"\u{200B}"}), "reference"),
        (
            json!({"kind":"reveal","reference":"参考","criteria":["内容"]}),
            "criteria",
        ),
        (
            json!({"kind":"self-assess","reference":"参考"}),
            "reference",
        ),
        (json!({"kind":"self-assess","labels":null}), "labels"),
        (json!({"kind":"self-assess","labels":["低","高"]}), "labels"),
        (
            json!({"kind":"self-assess","labels":["低","中","高","满分"]}),
            "labels",
        ),
        (
            json!({"kind":"self-assess","labels":["低"," ","高"]}),
            "labels[1]",
        ),
        (
            json!({"kind":"self-assess","labels":["低","中","多".repeat(513)]}),
            "labels[2]",
        ),
        (json!({"kind":"rubric"}), "criteria"),
        (json!({"kind":"rubric","criteria":[]}), "criteria"),
        (
            json!({"kind":"rubric","criteria":["\u{2800}"]}),
            "criteria[0]",
        ),
        (
            json!({"kind":"rubric","criteria":vec!["检查";9]}),
            "criteria",
        ),
        (
            json!({"kind":"rubric","criteria":["要点"],"reference":"答案"}),
            "reference",
        ),
    ] {
        invalid_part(raw, "PACKAGE_SHAPE", path);
    }
    for (raw, path) in [
        (
            json!({"kind":"self-assess","labels":["低","中"," 低\u{200b}"]}),
            "labels[2]",
        ),
        (
            json!({"kind":"rubric","criteria":["é","e\u{301}"]}),
            "criteria[1]",
        ),
    ] {
        invalid_part(raw, "PACKAGE_SEMANTIC", path);
    }
    for item in [
        json!({"kind":"self-assess","labels":["Not yet","Some parts","I can explain"]}),
        json!({"kind":"rubric","criteria":["先写队首"]}),
        json!({"kind":"rubric","criteria":(1..=8).map(|i|format!("查看第 {i} 步")).collect::<Vec<_>>()}),
        // Previously valid cards did not require distinct checklist entries.
        json!({"kind":"recall","reference":"先装入的先换出。","criteria":["检查","检查"]}),
    ] {
        valid(&package(vec![part(item)]));
    }
}
