use super::*;

#[path = "edition_tests.rs"]
mod editions;
#[path = "loose_tests.rs"]
mod loose;

fn isolated(test: impl FnOnce(&Path)) {
    let root = std::env::temp_dir().join(format!("lectio-library-{}", unique_name()));
    fs::create_dir(&root).unwrap();
    test(&root);
    fs::remove_dir_all(&root).unwrap();
}

fn write_book(path: &Path, version: &str, title: &str) -> String {
    let package = json!({
        "format":"lectio",
        "manifest":{"protocol":"0.1","id":"test.book","version":version,"title":title},
        "book":{
            "id":"test.book","title":title,"version":version,"author":"A","subtitle":"B",
            "lectures":[{"id":"start","title":"First","headline":"Hello",
                "sections":[{"anchor":"here","title":"Here","teaches":["unit"],"references":[],
                             "blocks":[{"kind":"text","markdown":"Text."}]}]}],
            "concepts":[{"id":"unit","title":"Unit","definition":"A single item."}],
            "plans":[],"questions":[],"path":[{"concept":"unit"}]
        },"assets":[]
    });
    let data = serde_json::to_vec(&package).unwrap();
    fs::write(path, &data).unwrap();
    key(&data)
}

#[test]
fn preview_is_non_committing_and_the_choice_is_bound_to_bytes() {
    isolated(|root| {
        let file = root.join("课程.lectio");
        let a = write_book(&file, "1.0", "甲");
        let preview = import_from(root, &file, None).unwrap();
        assert!(preview.contains(&a));
        assert!(Library::lock(root).unwrap().catalog.books.is_empty());
        let b = write_book(&file, "1.1", "乙");
        assert!(import_from(root, &file, Some((&a, "add"))).is_err());
        assert!(Library::lock(root).unwrap().catalog.books.is_empty());
        import_from(root, &file, Some((&b, "add"))).unwrap();
        assert!(import_from(root, &file, Some((&b, "add"))).is_err());
        import_from(root, &file, Some((&b, "open"))).unwrap();
        assert_eq!(Library::lock(root).unwrap().catalog.books.len(), 1);
        write_book(&file, "1.1", "冒名");
        assert!(import_from(root, &file, None).is_err());
        fs::remove_file(&file).unwrap();
        assert!(
            Library::lock(root)
                .unwrap()
                .activate(&b)
                .unwrap()
                .contains("乙")
        );
    });
}

#[test]
fn corrupted_and_archived_books_are_isolated_and_repair_keeps_records() {
    isolated(|root| {
        let file = root.join("test.lectio");
        let a = write_book(&file, "1", "甲");
        import_from(root, &file, Some((&a, "add"))).unwrap();
        let b = write_book(&file, "2", "乙");
        import_from(root, &file, Some((&b, "add"))).unwrap();
        let state = r#"{"active":"test.book","progress":{"test.book":{"read":["start"]}}}"#;
        let dest = {
            let mut lib = Library::lock(root).unwrap();
            assert!(Library::lock(root).is_err());
            lib.activate(&a).unwrap();
            lib.save(&a, 0, state, "[]").unwrap();
            lib.archive(&a, true).unwrap();
            assert!(lib.activate(&a).is_err());
            assert!(lib.catalog.selected.is_none());
            assert!(lib.save(&a, 1, state, "[]").is_err());
            lib.archive(&a, false).unwrap();
            let dest = lib.package(&a).unwrap();
            fs::write(&dest, b"damage").unwrap();
            assert!(lib.activate(&a).is_err());
            assert!(lib.activate(&b).unwrap().contains("\"state\":null"));
            dest
        };
        write_book(&file, "1", "甲");
        assert!(import_from(root, &file, None).unwrap().contains("repair"));
        import_from(root, &file, Some((&a, "repair"))).unwrap();
        assert!(
            Library::lock(root)
                .unwrap()
                .activate(&a)
                .unwrap()
                .contains("\"read\":[\"start\"]")
        );
        assert!(
            dest.parent()
                .unwrap()
                .read_dir()
                .unwrap()
                .flatten()
                .any(|v| v.path().extension().is_some_and(|e| e == "bak")
                    && fs::read(v.path()).unwrap() == b"damage")
        );
    });
}

#[test]
fn wrong_book_or_mode_never_writes_an_attempt() {
    isolated(|root| {
        let file = root.join("test.lectio");
        let k = write_book(&file, "1", "甲");
        import_from(root, &file, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        for (id, version, mode) in [
            ("test.book", "2", "daily"),
            ("test.book", "1", "free"),
            ("other", "1", "daily"),
        ] {
            let events = json!([{"id":"e","book":id,"version":version,"mode":mode}]).to_string();
            assert!(
                lib.save(
                    &k,
                    0,
                    r#"{"active":"test.book","progress":{"test.book":{}}}"#,
                    &events
                )
                .is_err()
            );
        }
        assert!(
            lib.save(
                &k,
                0,
                r#"{"active":"other","progress":{"test.book":{}}}"#,
                "[]"
            )
            .is_err()
        );
        assert!(lib.activate(&k).unwrap().contains("\"evidence\":[]"));
        assert!(lib.package("../bad").is_err());
    });
}

#[test]
fn sidecar_books_are_regular_opt_in_files_and_use_the_real_importer() {
    isolated(|root| {
        let books = root.join("Books");
        let library = root.join("isolated");
        fs::create_dir(&books).unwrap();
        let source = books.join("本地示例.lectio");
        let k = write_book(&source, "4", "本地示例");
        fs::create_dir(books.join("deep.lectio")).unwrap();
        fs::write(books.join("notes.txt"), "unlisted").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(&source, books.join("alias.lectio")).unwrap();
        assert_eq!(copies(&books), std::slice::from_ref(&source));
        assert!(Library::lock(&library).unwrap().catalog.books.is_empty());
        assert!(
            import_from(&library, &source, None)
                .unwrap()
                .contains("本地示例")
        );
        assert!(Library::lock(&library).unwrap().catalog.books.is_empty());
        import_from(&library, &source, Some((&k, "add"))).unwrap();
        fs::remove_file(source).unwrap();
        assert!(
            Library::lock(&library)
                .unwrap()
                .activate(&k)
                .unwrap()
                .contains("本地示例")
        );
    });
}

#[cfg(unix)]
#[test]
fn unwritable_targets_leave_neither_copy_nor_entry_and_retry_succeeds() {
    use std::os::unix::fs::PermissionsExt;
    for (dir, prefix) in [
        ("Library", "书库副本"),
        ("Vault", "书库索引"),
        ("Vault/packages", "学习记录"),
    ] {
        isolated(|root| {
            let file = root.join("outside.lectio");
            let old = write_book(&file, "1", "同名");
            import_from(root, &file, Some((&old, "add"))).unwrap();
            Library::lock(root).unwrap().activate(&old).unwrap();
            let index = root.join("Vault/library.json");
            let before = fs::read(&index).unwrap();
            let new = write_book(&file, "2", "同名");
            let source = fs::read(&file).unwrap();
            import_from(root, &file, None).unwrap();
            let path = root.join(dir);
            let original = fs::metadata(&path).unwrap().permissions();
            fs::set_permissions(&path, fs::Permissions::from_mode(0o500)).unwrap();
            let enforced = fs::write(path.join("test-write"), b"").is_err();
            if !enforced {
                // A privileged CI process may bypass Unix permissions.
                fs::set_permissions(path, original).unwrap();
                return;
            }
            let result = import_from(root, &file, Some((&new, "add")));
            fs::set_permissions(path, original).unwrap();
            let problem = result.unwrap_err();
            eprintln!("{dir}: {problem}");
            assert!(problem.starts_with(prefix), "{problem}");
            assert_eq!(fs::read(&index).unwrap(), before);
            assert_eq!(fs::read(&file).unwrap(), source);
            assert_eq!(fs::read_dir(root.join("Library")).unwrap().count(), 1);
            assert!(!root.join("Vault/packages").join(&new).exists());
            // Only the four permanent entries may remain after rollback.
            let mut names: Vec<_> = fs::read_dir(root.join("Vault"))
                .unwrap()
                .map(|f| f.unwrap().file_name().into_string().unwrap())
                .collect();
            names.sort();
            assert_eq!(
                names,
                [
                    "library.backup.json",
                    "library.json",
                    "packages",
                    "vault.json"
                ]
            );
            assert_eq!(
                fs::read(root.join("Vault/library.backup.json")).unwrap(),
                before
            );
            assert_eq!(
                Library::lock(root).unwrap().catalog.selected.as_deref(),
                Some(old.as_str())
            );
            import_from(root, &file, Some((&new, "add"))).unwrap();
            let mut library = Library::lock(root).unwrap();
            assert!(library.state(&new).unwrap().is_dir());
            library.activate(&new).unwrap();
            library.activate(&old).unwrap();
        });
    }
}

#[test]
fn repair_is_bound_to_the_missing_copy_not_its_title() {
    isolated(|root| {
        let file = root.join("original.lectio");
        let target = write_book(&file, "1", "同名");
        import_from(root, &file, Some((&target, "add"))).unwrap();
        let other = root.join("other.lectio");
        let other_book = fs::read_to_string(&file)
            .unwrap()
            .replace("test.book", "other.book");
        let other_key = key(other_book.as_bytes());
        fs::write(&other, other_book).unwrap();
        import_from(root, &other, Some((&other_key, "add"))).unwrap();
        let dest = Library::lock(root).unwrap().package(&target).unwrap();
        fs::remove_file(&dest).unwrap();
        let index = root.join("Vault/library.json");
        let before = fs::read(&index).unwrap();
        let error = Library::lock(root).unwrap().activate(&target).unwrap_err();
        assert!(error.starts_with("书库副本已损坏或缺失"), "{error}");
        assert!(import_from(root, &other, Some((&target, "repair"))).is_err());
        assert!(import_from(root, &other, Some((&other_key, "repair"))).is_err());
        assert!(!dest.exists());
        assert_eq!(fs::read(index).unwrap(), before);
        import_from(root, &file, Some((&target, "repair"))).unwrap();
        assert_eq!(fs::read(&dest).unwrap(), fs::read(file).unwrap());
    });
}

#[cfg(unix)]
#[test]
fn preference_write_denied_keeps_revision_and_retry_after_cancel() {
    use std::os::unix::fs::PermissionsExt;
    isolated(|root| {
        let file = root.join("test.lectio");
        let k = write_book(&file, "1", "偏好");
        import_from(root, &file, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        lib.activate(&k).unwrap();
        let state = r#"{"active":"test.book","expanded":true,"progress":{"test.book":{}}}"#;
        lib.save(&k, 0, state, "[]").unwrap();
        let state_file = lib.state(&k).unwrap().join("state.json");
        let before = fs::read(&state_file).unwrap();
        let vault = root.join("Vault");
        let original = fs::metadata(&vault).unwrap().permissions();
        fs::set_permissions(&vault, fs::Permissions::from_mode(0o500)).unwrap();
        if fs::write(vault.join("test-write"), b"").is_ok() {
            fs::set_permissions(vault, original).unwrap();
            return;
        }
        let hidden = state.replace("true", "false");
        let failure = lib.save(&k, 1, &hidden, "[]").unwrap_err();
        fs::set_permissions(&vault, original).unwrap();
        assert!(failure.starts_with("书库索引"), "{failure}");
        assert_eq!(fs::read(state_file).unwrap(), before);
        let next = state.replace("{}", r#"{"tab":"read"}"#);
        assert_eq!(lib.save(&k, 1, &next, "[]").unwrap(), "2");
        assert_eq!(lib.save(&k, 2, &hidden, "[]").unwrap(), "3");
    });
}

#[test]
fn index_rename_failure_preserves_a_prior_unregistered_copy_and_existing_data() {
    for preexisting in [false, true] {
        isolated(|root| {
            let file = root.join("source.lectio");
            let k = write_book(&file, "1", "保留");
            let bytes = fs::read(&file).unwrap();
            let mut lib = Library::lock(root).unwrap();
            let dest = lib.package(&k).unwrap();
            let state = lib.state(&k).unwrap();
            if preexisting {
                fs::copy(&file, &dest).unwrap();
                fs::create_dir(&state).unwrap();
                fs::write(state.join("notes.md"), b"private").unwrap();
            }
            // Simulate a late failure, after preparing both temporary files.
            fs::create_dir(root.join("Vault/library.json")).unwrap();
            let entry = Entry::from(&parse_package(&bytes).unwrap(), k);
            assert!(
                lib.install(entry, &bytes, "add")
                    .unwrap_err()
                    .starts_with("书库索引")
            );
            assert!(lib.catalog.books.is_empty());
            assert_eq!(dest.exists(), preexisting);
            assert_eq!(state.exists(), preexisting);
            assert_eq!(
                fs::read_dir(root.join("Library")).unwrap().count(),
                usize::from(preexisting)
            );
            if preexisting {
                assert_eq!(fs::read(dest).unwrap(), bytes);
                assert_eq!(fs::read(state.join("notes.md")).unwrap(), b"private");
            }
        });
    }
}

#[cfg(unix)]
#[test]
fn interrupted_copy_cleanup_checks_both_the_catalog_and_inode() {
    for scenario in ["before", "after", "unrelated"] {
        isolated(|root| {
            let file = root.join("source.lectio");
            let k = write_book(&file, "1", "备份");
            if scenario == "after" {
                import_from(root, &file, Some((&k, "add"))).unwrap();
            }
            let lib = Library::lock(root).unwrap();
            let marker = root.join(format!("Library/.adding-{k}"));
            let dest = lib.package(&k).unwrap();
            if scenario != "after" {
                fs::copy(&file, &dest).unwrap();
            }
            if scenario == "unrelated" {
                fs::copy(&file, &marker).unwrap();
            } else {
                fs::hard_link(&dest, &marker).unwrap();
            }
            lib.recover_imports().unwrap();
            assert!(!marker.exists());
            assert_eq!(dest.exists(), scenario != "before");
            if dest.exists() {
                assert_eq!(fs::read(dest).unwrap(), fs::read(file).unwrap());
            }
        });
    }
}

fn exam_fixture(root: &Path) -> (String, Value, Value) {
    let file = root.join("exam.lectio");
    write_book(&file, "1", "试卷");
    let mut package: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    let questions = json!([
        {"id":"one","lecture":"start","anchor":"here","scope":"standalone",
         "prompt":"1 + 1","explanation":"2","hint":"数一数","targets":["unit"],
         "options":["2","3"],"feedback":["对","再试"],"correct":0},
        {"id":"two","lecture":"start","anchor":"here","scope":"standalone",
         "prompt":"两题","explanation":"2 和 4","hint":"数一数","targets":["unit"],
         "parts":[
             {"kind":"number","answer":"2","reason":"二","target":"unit","label":"1 + 1"},
             {"kind":"number","answer":"4","reason":"四","target":"unit","label":"2 + 2"}
         ]}
    ]);
    let plan = json!({"mode":"exam","questions":["one","two"],"title":"考试","id":"exam1"});
    package["book"]["questions"] = questions.clone();
    package["book"]["plans"] = json!([plan]);
    let bytes = serde_json::to_vec(&package).unwrap();
    let k = key(&bytes);
    fs::write(&file, &bytes).unwrap();
    import_from(root, &file, Some((&k, "add"))).unwrap();
    let session = "12345678-1234-1234-1234-123456789abc";
    let answers = json!([
        {"id":format!("{session}-0"),"at":5,"hint":false,"peek":false,"choice":0,"correct":true},
        {"id":format!("{session}-1"),"at":5,"hint":false,"peek":false,"choice":null,"correct":false,
         "work":{"values":["2","5"],"locks":[]},
         "results":[
             {"part":0,"source":"standard","target":"unit","correct":true,"possible":1,"earned":1},
             {"part":1,"source":"standard","target":"unit","correct":false,"possible":1,"earned":0}
         ]}
    ]);
    let mut rows = answers.clone();
    for (i, row) in rows.as_array_mut().unwrap().iter_mut().enumerate() {
        row["index"] = json!(i);
        row["question"] = questions[i].clone();
        row["session"] = json!(session);
        row["book"] = json!("test.book");
        row["version"] = json!("1");
        row["plan"] = json!("exam1");
        row["mode"] = json!("exam");
        row["grading"] = json!(if i == 0 {
            "single-choice-v1"
        } else {
            "parts-v1"
        });
    }
    let drill = json!({"id":session,"book":"test.book","version":"1","plan":plan,"mode":"exam",
    "summary":true,"index":0,"answers":answers,"questions":questions,"exam":{"stage":"finished","sheets":[
        {"choice":0}, {"choice":null,"work":answers[1]["work"]}
    ]}});
    let progress = json!({"main":{"lecture":"start","section":"here","offset":321},"tab":"practice",
        "drafts":[{"drill":drill,"origin":"practice"}],
        "footprints":[{"kind":"read","at":3,"source":"start","teaches":["unit"]}]});
    (
        k,
        json!({"active":"test.book","progress":{"test.book":progress}}),
        rows,
    )
}

#[test]
fn only_complete_exams_are_committed_and_replays_do_not_count_twice() {
    isolated(|root| {
        let (k, state, events) = exam_fixture(root);
        let mut lib = Library::lock(root).unwrap();
        let mut draft = state.clone();
        let drill = &mut draft["progress"]["test.book"]["drafts"][0]["drill"];
        drill["answers"] = json!([]);
        drill["summary"] = json!(false);
        drill["exam"]["stage"] = json!("confirm");
        lib.save(&k, 0, &draft.to_string(), "[]").unwrap();
        let dir = lib.state(&k).unwrap();
        let before = fs::read(dir.join("state.json")).unwrap();
        let mut failed = vec![json!([]), json!([events[0]]), json!([events[1], events[0]])];
        for (path, wrong) in [
            ("/1/at", json!(6)),
            ("/1/plan", json!("not-exam")),
            ("/1/results/1/target", json!("other")),
            ("/1/results/1/earned", json!(2)),
            ("/1/work/values/0", Value::Null),
            ("/1/results/1/source", json!("self")),
        ] {
            let mut bad = events.clone();
            *bad.pointer_mut(path).unwrap() = wrong;
            failed.push(bad);
        }
        for partial in failed {
            assert!(
                lib.save(&k, 1, &state.to_string(), &partial.to_string())
                    .is_err()
            );
            assert!(!dir.join("evidence.jsonl").exists());
            assert_eq!(fs::read(dir.join("state.json")).unwrap(), before);
        }
        for _ in 0..2 {
            assert_eq!(
                lib.save(&k, 1, &state.to_string(), &events.to_string())
                    .unwrap(),
                "2"
            );
        }
        assert_eq!(
            fs::read_to_string(dir.join("evidence.jsonl"))
                .unwrap()
                .lines()
                .count(),
            2
        );
        let mut conflict = events.clone();
        conflict[0]["choice"] = json!(1);
        conflict[0]["correct"] = json!(false);
        let mut changed = state.clone();
        let answer = &mut changed["progress"]["test.book"]["drafts"][0]["drill"]["answers"][0];
        answer["choice"] = json!(1);
        answer["correct"] = json!(false);
        changed["progress"]["test.book"]["drafts"][0]["drill"]["exam"]["sheets"][0]["choice"] =
            json!(1);
        assert!(
            lib.save(&k, 2, &changed.to_string(), &conflict.to_string())
                .is_err()
        );
        assert!(
            dir.read_dir()
                .unwrap()
                .flatten()
                .any(|e| e.file_name().to_string_lossy().starts_with("conflict-"))
        );
        let result: Value = serde_json::from_str(&lib.activate(&k).unwrap()).unwrap();
        assert_eq!(result["session"]["evidence"], events);
        assert_eq!(result["revision"], 2);
    });
}

#[test]
fn restore_only_book_and_vault_in_a_fresh_process() {
    if let Some(root) = std::env::var_os("LECTIO_TEST_RESTORE") {
        let root = Path::new(&root);
        let mut lib = Library::lock(root).unwrap();
        let k = lib.catalog.selected.clone().unwrap();
        let result: Value = serde_json::from_str(&lib.activate(&k).unwrap()).unwrap();
        let session = &result["session"];
        assert_eq!(session["state"]["editionKey"], k);
        let progress = &session["state"]["progress"]["test.book"];
        assert_eq!(progress["main"]["offset"], 321);
        assert_eq!(progress["footprints"][0]["teaches"][0], "unit");
        assert_eq!(progress["drafts"][0]["drill"]["exam"]["stage"], "finished");
        assert_eq!(session["evidence"].as_array().unwrap().len(), 2);
        assert_eq!(session["evidence"][1]["work"]["values"], json!(["2", "5"]));
        assert_eq!(session["evidence"][1]["results"][1]["earned"], 0);
        return;
    }
    isolated(|root| {
        let (k, state, events) = exam_fixture(root);
        let mut lib = Library::lock(root).unwrap();
        lib.activate(&k).unwrap();
        lib.save(&k, 0, &state.to_string(), &events.to_string())
            .unwrap();
        drop(lib);
        let dest = root.join("copied");
        let records = format!("Vault/packages/{k}");
        fs::create_dir_all(dest.join(&records)).unwrap();
        fs::create_dir(dest.join("Library")).unwrap();
        for file in [
            "Vault/vault.json".to_string(),
            "Vault/library.json".to_string(),
            format!("Library/{k}.lectio"),
            format!("{records}/state.json"),
            format!("{records}/evidence.jsonl"),
        ] {
            fs::copy(root.join(&file), dest.join(&file)).unwrap();
        }
        assert!(!dest.join("Vault/.cache").exists());
        let result = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "desktop::tests::restore_only_book_and_vault_in_a_fresh_process",
            ])
            .env("LECTIO_TEST_RESTORE", &dest)
            .output()
            .unwrap();
        assert!(
            result.status.success(),
            "{}",
            String::from_utf8_lossy(&result.stdout)
        );
    });
}

#[test]
fn state_from_a_different_edition_is_refused_without_a_write() {
    isolated(|root| {
        let file = root.join("sample.lectio");
        let a = write_book(&file, "1", "同名");
        import_from(root, &file, Some((&a, "add"))).unwrap();
        let b = write_book(&file, "2", "同名");
        import_from(root, &file, Some((&b, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        let state = r#"{"active":"test.book","progress":{"test.book":{"tab":"map"}}}"#;
        lib.save(&a, 0, state, "[]").unwrap();
        let before = fs::read(lib.state(&a).unwrap().join("state.json")).unwrap();
        let file = lib.state(&b).unwrap().join("state.json");
        fs::write(&file, &before).unwrap();
        assert!(lib.activate(&b).is_err());
        assert!(lib.save(&b, 1, state, "[]").is_err());
        assert_eq!(fs::read(&file).unwrap(), before);
        assert!(lib.activate(&a).is_ok());
    });
}

#[test]
fn late_preference_rename_failure_keeps_the_previous_revision() {
    isolated(|root| {
        let file = root.join("source.lectio");
        let k = write_book(&file, "1", "偏好");
        import_from(root, &file, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        let state = r#"{"active":"test.book","expanded":true,"progress":{"test.book":{}}}"#;
        lib.save(&k, 0, state, "[]").unwrap();
        let path = lib.state(&k).unwrap().join("state.json");
        let before = fs::read(&path).unwrap();
        let index = root.join("Vault/library.json");
        let old = root.join("Vault/old.json");
        fs::rename(&index, &old).unwrap();
        fs::create_dir(&index).unwrap();
        let hidden = state.replace("true", "false");
        let message = lib.save(&k, 1, &hidden, "[]").unwrap_err();
        assert!(message.starts_with("书库索引"), "{message}");
        assert_eq!(fs::read(&path).unwrap(), before);
        fs::remove_dir(&index).unwrap();
        fs::rename(old, index).unwrap();
        assert_eq!(lib.save(&k, 1, &hidden, "[]").unwrap(), "2");
    });
}

#[test]
fn rebuild_retains_primary_bytes_preferences_and_archives() {
    isolated(|root| {
        let path = root.join("original.lectio");
        let a = write_book(&path, "1", "甲");
        import_from(root, &path, Some((&a, "add"))).unwrap();
        let b = write_book(&path, "2", "乙");
        import_from(root, &path, Some((&b, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        lib.archive(&a, true).unwrap();
        lib.activate(&b).unwrap();
        let state =
            r#"{"active":"test.book","scale":1.35,"progress":{"test.book":{"read":["start"]}}}"#;
        lib.save(&b, 0, state, "[]").unwrap();
        let records = lib.state(&b).unwrap().join("state.json");
        let saved = fs::read(&records).unwrap();
        let vault = root.join("Vault");
        let main = vault.join("library.json");
        let old = fs::read(&main).unwrap();
        fs::write(&main, b"{truncated").unwrap();
        assert!(Library::restore_catalog(root).is_err()); // active lock
        drop(lib);
        assert!(Library::lock(root).is_err());
        Library::restore_catalog(root).unwrap();
        assert_eq!(old, fs::read(&main).unwrap());
        let lib = Library::lock(root).unwrap();
        assert_eq!(lib.catalog.selected.as_ref(), Some(&b));
        assert!(lib.find(&a).unwrap().archived);
        assert_eq!(lib.catalog.preferences["scale"], 1.35);
        assert_eq!(saved, fs::read(&records).unwrap());
        assert!(
            fs::read_dir(&vault).unwrap().flatten().any(|e| e
                .file_name()
                .to_string_lossy()
                .ends_with(".bak")
                && fs::read(e.path()).unwrap() == b"{truncated")
        );
        drop(lib);
        // A manual repair that happened before the click always wins.
        Library::restore_catalog(root).unwrap();
        assert_eq!(fs::read(main).unwrap(), old);
    });
}

#[test]
fn missing_index_scans_only_complete_previously_imported_packages() {
    isolated(|root| {
        let file = root.join("book.lectio");
        let mut keys = vec![];
        for i in 0..4 {
            let k = write_book(&file, &i.to_string(), "练习册");
            import_from(root, &file, Some((&k, "add"))).unwrap();
            keys.push(k);
        }
        let vault = root.join("Vault");
        fs::remove_file(vault.join("library.json")).unwrap();
        fs::write(vault.join("library.backup.json"), b"bad").unwrap();
        let dir = root.join("Library");
        let book = |i: usize| dir.join(format!("{}.lectio", keys[i]));
        fs::hard_link(book(1), dir.join(format!(".adding-{}", keys[1]))).unwrap();
        fs::write(book(2), b"bad").unwrap();
        fs::remove_file(book(3)).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(&file, book(3)).unwrap();
        assert!(Library::lock(root).is_err());
        assert!(Library::restore_catalog(root).unwrap().contains("重建"));
        let mut lib = Library::lock(root).unwrap();
        assert_eq!(lib.catalog.books.len(), 1);
        assert!(lib.activate(&keys[0]).is_ok());
        assert!(book(1).exists());
        assert_eq!(fs::read(book(2)).unwrap(), b"bad");
        assert!(file.exists());
    });
}

#[test]
fn missing_vault_directory_or_snapshot_is_not_a_new_book() {
    isolated(|root| {
        let src = root.join("new.lectio");
        let k = write_book(&src, "1", "中断的书");
        import_from(root, &src, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        let value = r#"{"active":"test.book","expanded":true,"progress":{"test.book":{}}}"#;
        lib.save(&k, 0, value, "[]").unwrap();
        let dir = lib.state(&k).unwrap();
        let other = root.join("moved");
        fs::rename(&dir, &other).unwrap();
        let error = lib.activate(&k).unwrap_err();
        assert!(
            error.contains("学习目录") && error.contains(&k) && error.contains("中断的书"),
            "{error}"
        );
        assert!(lib.save(&k, 1, value, "[]").is_err());
        drop(lib);
        assert!(import_from(root, &src, Some((&k, "open"))).is_err());
        assert!(!dir.exists());
        fs::rename(&other, &dir).unwrap();
        let mut lib = Library::lock(root).unwrap();
        lib.activate(&k).unwrap();
        let snap = dir.join("state.json");
        fs::rename(&snap, &other).unwrap();
        assert!(lib.activate(&k).unwrap_err().contains("state.json"));
        assert!(lib.save(&k, 1, value, "[]").is_err());
        assert!(!snap.exists());
        fs::rename(&other, &snap).unwrap();
        assert_eq!(lib.save(&k, 1, value, "[]").unwrap(), "1");
        let updated = value.replace("true", "false");
        assert_eq!(lib.save(&k, 1, &updated, "[]").unwrap(), "2");
    });
}

#[test]
fn same_edition_with_changed_serialization_cannot_replace_the_original() {
    isolated(|root| {
        let src = root.join("source.lectio");
        let k = write_book(&src, "1", "同名");
        import_from(root, &src, Some((&k, "add"))).unwrap();
        let original = fs::read(&src).unwrap();
        let mut changed = original.clone();
        changed.push(b' ');
        fs::write(&src, &changed).unwrap();
        let error = import_from(root, &src, None).unwrap_err();
        assert!(
            error.starts_with(&format!("EDITION_CONFLICT {k}\n")) && error.contains("test.book")
        );
        assert!(import_from(root, &src, Some((&key(&changed), "add"))).is_err());
        assert_eq!(
            fs::read(root.join("Library").join(format!("{k}.lectio"))).unwrap(),
            original
        );
    });
}

#[test]
fn rebuild_never_forgets_the_first_save_when_mirror_is_stale_or_lost() {
    for stale in [true, false] {
        isolated(|root| {
            let source = root.join("book.lectio");
            let k = write_book(&source, "1", "单独阅读");
            import_from(root, &source, Some((&k, "add"))).unwrap();
            let vault = root.join("Vault");
            let mirror = vault.join("library.backup.json");
            let early = fs::read(&mirror).unwrap();
            let mut library = Library::lock(root).unwrap();
            let raw = r#"{"active":"test.book","expanded":true,"progress":{"test.book":{}}}"#;
            library.save(&k, 0, raw, "[]").unwrap();
            let state = library.state(&k).unwrap().join("state.json");
            let saved = fs::read(&state).unwrap();
            drop(library);
            fs::write(vault.join("library.json"), b"bad").unwrap();
            fs::write(&mirror, if stale { early } else { b"broken".to_vec() }).unwrap();
            Library::restore_catalog(root).unwrap();
            assert_eq!(fs::read(&state).unwrap(), saved);
            for file in [vault.join("library.json"), mirror] {
                let json: Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
                assert_eq!(json["books"][0]["recorded"], true);
            }
            fs::rename(&state, root.join("restore-source")).unwrap();
            let mut restored = Library::lock(root).unwrap();
            assert!(
                restored
                    .activate(&k)
                    .unwrap_err()
                    .contains("缺少 state.json")
            );
            assert!(!state.exists());
        });
    }
}

#[test]
fn pending_book_must_pass_validation_and_an_unchanged_second_read() {
    isolated(|root| {
        let (k, state, events) = exam_fixture(root);
        let mut library = Library::lock(root).unwrap();
        let dir = library.state(&k).unwrap();
        let path = dir.join("state.json");
        let log = dir.join("evidence.jsonl");
        let candidate = json!({"format":1,"revision":1,"state":state,
            "pending":events,"evidence_ids":[events[0]["id"],events[1]["id"]]});
        let write = |v: &Value| fs::write(&path, v.to_string()).unwrap();
        for (field, value) in [
            ("book", json!("another.book")),
            ("version", json!("2")),
            ("choice", json!(1)),
        ] {
            let mut bad = candidate.clone();
            bad["pending"][0][field] = value;
            write(&bad);
            assert!(library.activate(&k).is_err(), "{field}");
            assert!(!log.exists());
            assert_eq!(fs::read_to_string(&path).unwrap(), bad.to_string());
        }
        write(&candidate);
        let raw = library.activate(&k).unwrap();
        let loaded: Value = serde_json::from_str(&raw).unwrap();
        let id = loaded["recovery"].as_str().unwrap();
        assert_eq!(loaded["session"]["evidence"], events);
        assert!(!log.exists());
        let mut changed = candidate.clone();
        changed["pending"][0]["version"] = json!("2");
        write(&changed);
        assert!(library.finish_recovery(&k, id).is_err());
        assert!(library.save(&k, 1, &state.to_string(), "[]").is_err());
        assert!(!log.exists());
        assert_eq!(fs::read_to_string(&path).unwrap(), changed.to_string());
        write(&candidate);
        library.finish_recovery(&k, id).unwrap();
        assert!(library.finish_recovery(&k, id).is_err());
        assert_eq!(fs::read_to_string(&log).unwrap().lines().count(), 2);
        let clean: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(clean["pending"], json!([]));
    });
}

#[test]
fn concurrent_exam_help_is_bound_to_the_same_item() {
    isolated(|root| {
        let (k, mut state, mut events) = exam_fixture(root);
        let mut lib = Library::lock(root).unwrap();
        let drill = &mut state["progress"]["test.book"]["drafts"][0]["drill"];
        let first = drill["questions"][0]["id"].clone();
        let second = drill["questions"][1]["id"].clone();
        drill["hinted"] = json!([first]);
        drill["revealed"] = json!([second]);
        assert!(
            lib.save(&k, 0, &state.to_string(), &events.to_string())
                .is_err()
        );
        let drill = &mut state["progress"]["test.book"]["drafts"][0]["drill"];
        drill["answers"][0]["hint"] = json!(true);
        events[0]["hint"] = json!(true);
        drill["answers"][1]["seenAnswer"] = json!(true);
        events[1]["seenAnswer"] = json!(true);
        lib.save(&k, 0, &state.to_string(), &events.to_string())
            .unwrap();
    });
}

#[test]
fn stale_catalog_only_recovers_verified_missing_copies_on_request() {
    isolated(|root| {
        let source = root.join("source.lectio");
        let a = write_book(&source, "1.0", "甲");
        import_from(root, &source, Some((&a, "add"))).unwrap();
        Library::lock(root).unwrap().activate(&a).unwrap();
        let path = root.join("Vault/library.json");
        let older = fs::read(&path).unwrap();
        let b = write_book(&source, "1.1", "乙");
        import_from(root, &source, Some((&b, "add"))).unwrap();
        fs::write(&path, &older).unwrap();
        let library = Library::lock(root).unwrap();
        assert_eq!(library.catalog.books.len(), 1);
        assert!(recovery::extra_copies(root, &library.catalog));
        drop(library);
        assert_eq!(fs::read(&path).unwrap(), older);
        assert!(Library::restore_catalog(root).unwrap().contains("1 本"));
        let next = Library::lock(root).unwrap();
        assert_eq!(next.catalog.books.len(), 2);
        assert_eq!(next.catalog.selected.as_deref(), Some(a.as_str()));
        assert!(!recovery::extra_copies(root, &next.catalog));
        drop(next);
        let before = fs::read(&path).unwrap();
        Library::restore_catalog(root).unwrap();
        assert_eq!(before, fs::read(&path).unwrap());
    });
}

#[test]
fn a_rolled_back_index_cannot_clear_the_only_snapshot_marker() {
    for omitted in [true, false] {
        isolated(|root| {
            let src = root.join("source.lectio");
            let other = write_book(&src, "1", "第一册");
            import_from(root, &src, Some((&other, "add"))).unwrap();
            let index = root.join("Vault/library.json");
            let previous = fs::read(&index).unwrap();
            let k = write_book(&src, "2", "草稿");
            import_from(root, &src, Some((&k, "add"))).unwrap();
            let old = fs::read(&index).unwrap();
            let mut library = Library::lock(root).unwrap();
            let raw = r#"{"active":"test.book","expanded":true,"progress":{"test.book":{}}}"#;
            library.save(&k, 0, raw, "[]").unwrap();
            let state = library.state(&k).unwrap().join("state.json");
            drop(library);
            fs::rename(&state, root.join("external")).unwrap();
            fs::write(&index, if omitted { previous } else { old }).unwrap();
            let mut library = Library::lock(root).unwrap();
            assert_eq!(library.catalog.books.len(), if omitted { 1 } else { 2 });
            library.archive(&other, true).unwrap();
            drop(library);
            if omitted {
                assert!(
                    import_from(root, &src, Some((&k, "add")))
                        .unwrap_err()
                        .contains("缺少 state.json")
                );
                Library::restore_catalog(root).unwrap();
            }
            for path in [index, root.join("Vault/library.backup.json")] {
                let json: Value = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
                assert!(
                    json["books"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .any(|b| b["key"] == k && b["recorded"] == true)
                );
            }
            let mut library = Library::lock(root).unwrap();
            assert!(
                library
                    .activate(&k)
                    .unwrap_err()
                    .contains("缺少 state.json")
            );
            assert!(!state.exists());
            fs::rename(root.join("external"), &state).unwrap();
            assert!(library.activate(&k).is_ok());
        });
    }
}

#[test]
fn offer_backup_restore_before_adopting_a_copy_without_its_vault() {
    isolated(|root| {
        let file = root.join("copy.lectio");
        let digest = write_book(&file, "1", "读本");
        let preview =
            || serde_json::from_str::<Value>(&import_from(root, &file, None).unwrap()).unwrap();
        assert_eq!(preview()["copyOnly"], false);
        import_from(root, &file, Some((&digest, "add"))).unwrap();
        assert_eq!(preview()["copyOnly"], false);
        fs::rename(root.join("Vault"), root.join("preserved")).unwrap();
        assert_eq!(preview()["copyOnly"], true);
        assert!(root.join("preserved").is_dir());
    });
}

#[test]
fn lost_index_and_a_damaged_copy_can_be_repaired_from_the_exact_original() {
    for others in [false, true] {
        isolated(|root| {
            let file = root.join("primary.lectio");
            let k = write_book(&file, "1", "书");
            import_from(root, &file, Some((&k, "add"))).unwrap();
            if others {
                let other = root.join("second.lectio");
                let id = write_book(&other, "2", "书");
                import_from(root, &other, Some((&id, "add"))).unwrap();
            }
            let copy = root.join("Library").join(format!("{k}.lectio"));
            fs::write(&copy, b"damaged").unwrap();
            for name in ["library.json", "library.backup.json"] {
                fs::rename(root.join("Vault").join(name), root.join(name)).unwrap();
            }
            assert!(Library::lock(root).is_err());
            Library::restore_catalog(root).unwrap();
            let result = import_from(root, &file, None).unwrap();
            assert_eq!(
                serde_json::from_str::<Value>(&result).unwrap()["action"],
                "repair"
            );
            assert!(import_from(root, &file, Some((&k, "add"))).is_err());
            assert_eq!(fs::read(&copy).unwrap(), b"damaged");
            import_from(root, &file, Some((&k, "repair"))).unwrap();
            assert_eq!(fs::read(&copy).unwrap(), fs::read(file).unwrap());
            assert!(
                fs::read_dir(root.join("Library"))
                    .unwrap()
                    .any(|e| fs::read(e.unwrap().path()).unwrap() == b"damaged")
            );
            assert_eq!(
                Library::lock(root).unwrap().catalog.books.len(),
                1 + usize::from(others)
            );
        });
    }
}

#[test]
fn temporary_edition_is_verified_even_when_a_record_is_unreadable() {
    isolated(|root| {
        let file = root.join("book.lectio");
        let k = write_book(&file, "1", "册");
        import_from(root, &file, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        let path = lib.state(&k).unwrap().join("state.json");
        fs::write(&path, b"{").unwrap();
        assert!(lib.activate(&k).is_err());
        assert_eq!(lib.verified_book(&k).unwrap()["book"]["title"], "册");
        assert!(lib.catalog.selected.is_none());
        assert_eq!(fs::read(path).unwrap(), b"{");
        fs::write(lib.package(&k).unwrap(), b"invalid").unwrap();
        assert!(lib.verified_book(&k).is_err());
    });
}

#[test]
fn recovery_names_the_copies_without_trusting_the_state() {
    isolated(|root| {
        let file = root.join("sample.lectio");
        let mut hashes = vec![];
        for (id, active) in [
            ("abc", "lab.algebra"),
            ("bcd", "not a hint!"),
            ("cde", "wrong.hash"),
        ] {
            let k = write_book(&file, id, "样书");
            import_from(root, &file, Some((&k, "add"))).unwrap();
            let vault = root.join("Vault/packages").join(&k);
            let code = if id == "cde" { "missing" } else { k.as_str() };
            let bytes = serde_json::to_vec(
                &serde_json::json!({"format":1,"state":{"editionKey":code,"active":active}}),
            )
            .unwrap();
            fs::write(vault.join("state.json"), bytes).unwrap();
            fs::write(root.join("Library").join(format!("{k}.lectio")), b"err").unwrap();
            hashes.push(k);
        }
        for name in ["library.json", "library.backup.json"] {
            fs::write(root.join("Vault").join(name), b"?").unwrap();
        }
        let note = Library::restore_catalog(root).unwrap();
        assert!(note.contains("lab.algebra"));
        assert!(!note.contains("not a hint") && !note.contains("wrong.hash"));
        for k in hashes {
            assert!(note.contains(&k[..12]));
        }
    });
}
