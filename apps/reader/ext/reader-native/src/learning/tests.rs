use super::*;
use serde_json::json;
use std::process::Command;

const DRAFT: &str = r#"{"book":"vm","step":7,"choice":2}"#;
const FEEDBACK: &str = r#"{"book":"vm","step":7,"choice":2,"feedback":true}"#;
const BATCH: &str = r#"[{"id":"a-1","response":2,"snapshot":{"frames":4}}]"#;

fn isolated(test: impl FnOnce(&Path)) {
    let base = std::env::temp_dir().join(format!("lectio-learning-{}", unique_name()));
    fs::create_dir(&base).unwrap();
    test(&base);
    fs::remove_dir_all(base).unwrap();
}

fn saved(dir: &Path) -> Value {
    serde_json::from_str(&Store::open(dir).unwrap().load().unwrap()).unwrap()
}

fn as_json(data: &str) -> Value {
    serde_json::from_str(data).unwrap()
}

// Drive the exported bridge in fresh OS processes, not just a new Store handle.
#[test]
fn across_processes() {
    match std::env::var("LECTIO_TEST_ROUND").as_deref() {
        Ok("draft") => {
            assert!(Learning::learning_save(DRAFT.into(), "[]".into()).is_err());
            let first = as_json(&Learning::learning_load().unwrap());
            assert_eq!(first, json!({"state":null, "evidence":[]}));
            assert_eq!(
                Learning::learning_save(DRAFT.into(), "[]".into()).unwrap(),
                ""
            );
        }
        Ok("submit") => {
            let draft = as_json(&Learning::learning_load().unwrap());
            assert_eq!(draft, json!({"state":as_json(DRAFT), "evidence":[]}));
            Learning::learning_save(FEEDBACK.into(), BATCH.into()).unwrap();
        }
        Ok("resume") => {
            let feedback = as_json(&Learning::learning_load().unwrap());
            assert_eq!(
                feedback,
                json!({"state":as_json(FEEDBACK), "evidence":as_json(BATCH)})
            );
            Learning::learning_save(FEEDBACK.into(), BATCH.into()).unwrap();
        }
        _ => isolated(|dir| {
            for round in ["draft", "submit", "resume"] {
                let result = Command::new(std::env::current_exe().unwrap())
                    .args(["--exact", "learning::tests::across_processes"])
                    .env("LECTIO_LEARNING_DIR", dir)
                    .env("LECTIO_TEST_ROUND", round)
                    .output()
                    .unwrap();
                assert!(
                    result.status.success(),
                    "{}",
                    String::from_utf8_lossy(&result.stdout)
                );
                match round {
                    "draft" => assert!(!dir.join(EVIDENCE).exists()),
                    "submit" => {
                        // Only copy the two authoritative files to a clean directory.
                        let copy = dir.join("without-cache");
                        fs::create_dir(&copy).unwrap();
                        for file in [STATE, EVIDENCE] {
                            fs::copy(dir.join(file), copy.join(file)).unwrap();
                        }
                        assert_eq!(saved(&copy), saved(dir));
                    }
                    _ => {
                        assert_eq!(
                            fs::read_to_string(dir.join(EVIDENCE))
                                .unwrap()
                                .lines()
                                .count(),
                            1
                        );
                        assert_eq!(Store::open(dir).unwrap().snapshot.revision, 2);
                    }
                }
            }
        }),
    }
}

#[test]
fn repairs_either_interruption_without_duplicate_credit() {
    for projected in [false, true] {
        isolated(|dir| {
            let first = r#"[{"id":"q0"}]"#;
            Store::open(dir).unwrap().save(0, DRAFT, first).unwrap();
            {
                // Simulate a crash after publishing the snapshot, or after also
                // installing the JSONL but before clearing the committed batch.
                let mut store = Store::open(dir).unwrap();
                store.snapshot.revision += 1;
                store.snapshot.state = as_json(FEEDBACK);
                store.snapshot.evidence_ids.push("a-1".into());
                store.snapshot.pending = serde_json::from_str(BATCH).unwrap();
                store.write_snapshot().unwrap();
                if projected {
                    let mut jsonl = fs::read_to_string(dir.join(EVIDENCE)).unwrap();
                    jsonl.push_str(&format!("{}\n", as_json(BATCH)[0]));
                    store.replace(EVIDENCE, jsonl.as_bytes()).unwrap();
                }
            }
            let expected =
                json!({"state":as_json(FEEDBACK), "evidence":[{"id":"q0"},as_json(BATCH)[0]]});
            assert_eq!(saved(dir), expected);
            assert!(Store::open(dir).unwrap().snapshot.pending.is_empty());
            // A retry may arrive with the revision before the interruption.
            assert_eq!(
                Store::open(dir).unwrap().save(1, FEEDBACK, BATCH).unwrap(),
                2
            );
            assert_eq!(saved(dir), expected);
        });
    }
}

#[test]
fn missing_or_truncated_records_do_not_get_replaced() {
    isolated(|dir| {
        Store::open(dir).unwrap().save(0, FEEDBACK, BATCH).unwrap();
        let state = fs::read(dir.join(STATE)).unwrap();
        let log = fs::read_to_string(dir.join(EVIDENCE)).unwrap();
        for bad in [
            format!("{log}{{"),
            format!("{log}null\n"),
            format!("{log}{{\"id\":\"a-1\"}}\n"),
            "{\"id\":\"another\"}\n".to_owned(),
            "".to_owned(),
        ] {
            fs::write(dir.join(EVIDENCE), &bad).unwrap();
            assert!(Store::open(dir).is_err());
            assert_eq!(fs::read(dir.join(STATE)).unwrap(), state);
            assert_eq!(fs::read_to_string(dir.join(EVIDENCE)).unwrap(), bad);
        }
        fs::remove_file(dir.join(EVIDENCE)).unwrap();
        assert!(Store::open(dir).is_err());
        fs::write(dir.join(EVIDENCE), &log).unwrap();
        fs::remove_file(dir.join(STATE)).unwrap();
        assert!(Store::open(dir).is_err());
        for bad in [
            "{",
            "null",
            "{}",
            r#"{"format":2,"revision":1,"evidence_ids":["a-1"],"pending":[],"state":{}}"#,
        ] {
            fs::write(dir.join(STATE), bad).unwrap();
            assert!(Store::open(dir).is_err());
            assert_eq!(fs::read_to_string(dir.join(STATE)).unwrap(), bad);
            assert_eq!(fs::read_to_string(dir.join(EVIDENCE)).unwrap(), log);
        }
    });
}

#[test]
fn malformed_and_conflicting_proposals_cannot_advance_state() {
    isolated(|dir| {
        Store::open(dir).unwrap().save(0, FEEDBACK, BATCH).unwrap();
        let before = saved(dir);
        for (state, batch) in [
            ("null", "[]"),
            ("[]", "[]"),
            ("{", "[]"),
            (DRAFT, "{}"),
            (DRAFT, "[null]"),
            (DRAFT, r#"[{"id":"b"},{"id":""}]"#),
            (DRAFT, r#"[{"id":"b"},{"id":"a-1","response":1}]"#),
        ] {
            assert!(Store::open(dir).unwrap().save(1, state, batch).is_err());
            assert_eq!(saved(dir), before);
        }
        assert!(
            Store::open(dir)
                .unwrap()
                .save(1, DRAFT, r#"[{"id":"a-1","response":1}]"#)
                .is_err()
        );
        assert_eq!(
            fs::read_dir(dir)
                .unwrap()
                .flatten()
                .filter(|f| f.file_name().to_string_lossy().starts_with("conflict-"))
                .count(),
            1
        );
        let conflict = fs::read_dir(dir)
            .unwrap()
            .find_map(|entry| {
                let file = entry.unwrap();
                file.file_name()
                    .to_string_lossy()
                    .starts_with("conflict-")
                    .then(|| file.path())
            })
            .unwrap();
        assert_eq!(
            as_json(&fs::read_to_string(conflict).unwrap()),
            json!({"id":"a-1","response":1})
        );
        let batch = r#"[{"id":"b"},{"id":"b"},{"id":"c"}]"#;
        Store::open(dir).unwrap().save(1, DRAFT, batch).unwrap();
        assert_eq!(saved(dir)["evidence"].as_array().unwrap().len(), 3);
    });
}

#[test]
fn overlapping_and_stale_writers_are_rejected() {
    isolated(|dir| {
        let writer = Store::open(dir).unwrap();
        assert!(Store::open(dir).is_err());
        writer.save(0, DRAFT, "[]").unwrap();
        assert!(Store::open(dir).unwrap().save(0, FEEDBACK, BATCH).is_err());
        assert_eq!(saved(dir), json!({"state":as_json(DRAFT),"evidence":[]}));
    })
}

#[cfg(unix)]
#[test]
fn does_not_follow_state_or_evidence_symlinks() {
    isolated(|dir| {
        let other = dir.join("user.json");
        fs::write(&other, "unrelated").unwrap();
        for filename in [STATE, EVIDENCE] {
            std::os::unix::fs::symlink(&other, dir.join(filename)).unwrap();
            assert!(Store::open(dir).is_err());
            fs::remove_file(dir.join(filename)).unwrap();
        }
        assert_eq!(fs::read_to_string(other).unwrap(), "unrelated");
    })
}

#[test]
fn recovers_every_byte_boundary_in_a_committed_batch_without_rewriting_history() {
    isolated(|dir| {
        let batch = vec![
            json!({"id":"one","value":"甲"}),
            json!({"id":"two","value":"乙"}),
        ];
        let bytes = format!("{}\n{}\n", batch[0], batch[1]);
        let log = dir.join(EVIDENCE);
        let old = b"{ \"id\" : \"old\" }\n";
        let snapshot = Snapshot {
            format: 1,
            revision: 2,
            state: as_json(FEEDBACK),
            evidence_ids: ["old", "one", "two"].map(String::from).to_vec(),
            pending: batch.clone(),
        };
        let state = serde_json::to_vec_pretty(&snapshot).unwrap();
        for end in 0..=bytes.len() {
            fs::write(&log, [old.as_slice(), &bytes.as_bytes()[..end]].concat()).unwrap();
            fs::write(dir.join(STATE), &state).unwrap();
            let result = saved(dir);
            assert_eq!(
                result["evidence"],
                json!([{"id":"old"}, batch[0], batch[1]])
            );
            assert_eq!(
                fs::read(&log).unwrap(),
                [old.as_slice(), bytes.as_bytes()].concat()
            );
            assert_eq!(saved(dir), result);
            assert_eq!(
                Store::persist(
                    dir,
                    1,
                    snapshot.state.clone(),
                    batch.clone(),
                    |_, _, _| Ok(()),
                    || Ok(())
                )
                .unwrap(),
                2
            );
        }
        // A tail unrelated to the pending batch must never be silently truncated.
        let damaged = [old.as_slice(), b"{\"id\":\"foreign"].concat();
        fs::write(&log, &damaged).unwrap();
        fs::write(dir.join(STATE), &state).unwrap();
        assert!(Store::open(dir).is_err());
        assert_eq!(fs::read(&log).unwrap(), damaged);
        assert_eq!(fs::read(dir.join(STATE)).unwrap(), state);
    });
}

#[cfg(unix)]
#[test]
fn append_reuses_the_journal_and_refuses_aliases_and_outside_edits() {
    use std::os::unix::fs::MetadataExt;
    isolated(|dir| {
        let log = dir.join(EVIDENCE);
        let write = |revision, state, batch| {
            Store::persist(
                dir,
                revision,
                as_json(state),
                batch,
                |_, _, _| Ok(()),
                || Ok(()),
            )
        };
        write(0, FEEDBACK, vec![json!({"id":"one"})]).unwrap();
        let inode = fs::metadata(&log).unwrap().ino();
        write(1, DRAFT, vec![json!({"id":"two"})]).unwrap();
        assert_eq!(fs::metadata(&log).unwrap().ino(), inode);
        let state = fs::read(dir.join(STATE)).unwrap();
        let before = fs::read(&log).unwrap();
        let other = dir.join("unrelated");
        fs::hard_link(&log, &other).unwrap();
        assert!(write(2, FEEDBACK, vec![json!({"id":"three"})]).is_err());
        assert_eq!(fs::read(&other).unwrap(), before);
        assert_eq!(fs::read(dir.join(STATE)).unwrap(), state);
        fs::remove_file(other).unwrap();
        let _ = saved(dir);
        let mut corrupt = before.clone();
        corrupt[0] = b'?';
        fs::write(&log, &corrupt).unwrap();
        assert!(write(2, FEEDBACK, vec![]).is_err());
        assert_eq!(fs::read(dir.join(STATE)).unwrap(), state);
        assert_eq!(fs::read(&log).unwrap(), corrupt);
        fs::write(&log, &before).unwrap();
        assert!(write(2, FEEDBACK, vec![json!({"id":"one","response":2})]).is_err());
        assert_eq!(fs::read(dir.join(STATE)).unwrap(), state);
        assert_eq!(fs::read(&log).unwrap(), before);
    });
}

#[cfg(unix)]
#[test]
fn closing_the_guard_releases_the_lock_even_with_an_inherited_descriptor() {
    isolated(|dir| {
        let writer = Store::open(dir).unwrap();
        let inherited = writer.lock.0.try_clone().unwrap();
        assert!(Store::open(dir).is_err());
        drop(writer);
        let successor = Store::open(dir).unwrap();
        assert!(Store::open(dir).is_err());
        drop(inherited);
        assert!(Store::open(dir).is_err());
        drop(successor);
        assert!(Store::open(dir).is_ok());
    });
}
