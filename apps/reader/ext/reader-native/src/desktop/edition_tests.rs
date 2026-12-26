//! Same-version packages can have different bytes. Never identify a journal
//! by the edition alone, even while rebuilding an out-of-date library.
use super::*;

fn inspect(root: &Path, file: &Path) -> Value {
    serde_json::from_str(&import_from(root, file, None).unwrap()).unwrap()
}

fn forget(root: &Path) {
    for name in ["library.json", "library.backup.json"] {
        let file = root.join("Vault").join(name);
        let mut index: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
        index["books"] = json!([]);
        index["selected"] = Value::Null;
        fs::write(file, serde_json::to_vec(&index).unwrap()).unwrap();
    }
}

fn saved(root: &Path) -> (String, String) {
    let (k, state, events) = exam_fixture(root);
    let mut lib = Library::lock(root).unwrap();
    lib.save(&k, 0, &state.to_string(), &events.to_string())
        .unwrap();
    let mut data = fs::read(root.join("exam.lectio")).unwrap();
    data.push(b'\n');
    fs::write(root.join("repacked.lectio"), &data).unwrap();
    (k, key(&data))
}

#[test]
fn unlisted_copy_blocks_repackaging_on_preview_and_confirmation() {
    isolated(|root| {
        let (a, b) = saved(root);
        let changed = root.join("repacked.lectio");
        let prior = root.join("Vault/packages").join(&a);
        let copy = root.join(format!("Library/{a}.lectio"));
        let state = fs::read(prior.join("state.json")).unwrap();
        let rows = fs::read(prior.join("evidence.jsonl")).unwrap();
        assert!(
            import_from(root, &changed, None)
                .unwrap_err()
                .starts_with("EDITION_CONFLICT ")
        );
        forget(root);
        let index = root.join("Vault/library.json");
        let original = fs::read(&index).unwrap();
        // The old copy becomes discoverable only after a valid add preview.
        fs::rename(&prior, root.join("held")).unwrap();
        assert_eq!(inspect(root, &changed)["action"], "add");
        fs::rename(root.join("held"), &prior).unwrap();
        for choice in [None, Some((b.as_str(), "add"))] {
            let rejection = import_from(root, &changed, choice).unwrap_err();
            assert!(
                rejection.starts_with(&format!("UNREGISTERED_CONFLICT {a}\n")),
                "{rejection}"
            );
            assert_eq!(fs::read(&index).unwrap(), original);
            assert!(!root.join(format!("Library/{b}.lectio")).exists());
            assert!(!root.join("Vault/packages").join(&b).exists());
            assert_eq!(fs::read(prior.join("state.json")).unwrap(), state);
            assert_eq!(fs::read(prior.join("evidence.jsonl")).unwrap(), rows);
            assert_eq!(key(&fs::read(&copy).unwrap()), a);
        }
        let newer = root.join("newer.lectio");
        let other = write_book(&newer, "2", "第二版");
        import_from(root, &newer, Some((&other, "add"))).unwrap();
        assert!(Library::restore_catalog(root).unwrap().contains("1 本"));
        assert_eq!(inspect(root, &root.join("exam.lectio"))["action"], "open");
    });
}

// Reproduce a prior release's blocked library by restoring the original
// edition's private files after importing a differently serialized file.
fn blocked(root: &Path) -> (String, String) {
    let (a, b) = saved(root);
    forget(root);
    let dir = root.join("Vault/packages").join(&a);
    fs::rename(&dir, root.join("held")).unwrap();
    let repacked = root.join("repacked.lectio");
    import_from(root, &repacked, Some((&b, "add"))).unwrap();
    let mut lib = Library::lock(root).unwrap();
    lib.activate(&b).unwrap();
    let state = json!({"active":"test.book","progress":{"test.book":{"tab":"practice"}}});
    lib.save(&b, 0, &state.to_string(), "[]").unwrap();
    fs::rename(root.join("held"), &dir).unwrap();
    (a, b)
}

fn snapshot(root: &Path, k: &str) -> (Vec<u8>, Vec<u8>, Option<Vec<u8>>) {
    let dir = root.join("Vault/packages").join(k);
    (
        fs::read(root.join(format!("Library/{k}.lectio"))).unwrap(),
        fs::read(dir.join("state.json")).unwrap(),
        read_optional(&dir.join("evidence.jsonl")).unwrap(),
    )
}

#[test]
fn switching_exact_files_is_explicit_reversible_and_keeps_both_histories() {
    isolated(|root| {
        let (a, b) = blocked(root);
        let books = (snapshot(root, &a), snapshot(root, &b));
        for (incoming, active, path, count) in [
            (&a, &b, "exam.lectio", 2),
            (&b, &a, "repacked.lectio", 0),
            (&a, &b, "exam.lectio", 2),
        ] {
            let file = root.join(path);
            let index = root.join("Vault/library.json");
            let unchanged = fs::read(&index).unwrap();
            let preview = inspect(root, &file);
            assert_eq!(preview["action"], "recover");
            assert_eq!(preview["previous"]["key"], active.as_str());
            assert_eq!(preview["previous"]["version"], "1");
            assert_eq!(preview["entry"]["key"], incoming.as_str());
            assert_eq!(fs::read(&index).unwrap(), unchanged);
            for action in ["add", "open", "repair", "recover", "recoverRepair"] {
                assert!(import_from(root, &file, Some((incoming, action))).is_err());
                assert_eq!(fs::read(&index).unwrap(), unchanged);
            }
            let consent = preview["confirmation"].as_str().unwrap();
            import_from(root, &file, Some((incoming, consent))).unwrap();
            assert!(import_from(root, &file, Some((incoming, consent))).is_err());
            let mut lib = Library::lock(root).unwrap();
            assert_eq!(lib.catalog.books.len(), 1);
            assert!(lib.find(incoming).unwrap().recorded);
            assert!(lib.activate(active).is_err());
            assert!(lib.save(active, 1, "{}", "[]").is_err());
            let opened: Value = serde_json::from_str(&lib.activate(incoming).unwrap()).unwrap();
            assert_eq!(opened["session"]["state"]["editionKey"], incoming.as_str());
            assert_eq!(
                opened["session"]["evidence"].as_array().unwrap().len(),
                count
            );
            assert_eq!(snapshot(root, &a), books.0);
            assert_eq!(snapshot(root, &b), books.1);
            for name in ["library.json", "library.backup.json"] {
                let stored: Value =
                    serde_json::from_slice(&fs::read(root.join("Vault").join(name)).unwrap())
                        .unwrap();
                assert_eq!(stored["books"].as_array().unwrap().len(), 1);
                assert_eq!(stored["books"][0]["key"], incoming.as_str());
            }
        }
    });
}

fn damage_indexes(root: &Path) {
    for name in ["library.json", "library.backup.json"] {
        fs::write(root.join("Vault").join(name), b"{").unwrap();
    }
    assert!(Library::lock(root).is_err());
    Library::restore_catalog(root).unwrap();
}

#[test]
fn a_versioned_journal_guards_an_unlisted_broken_or_missing_copy() {
    for missing in [false, true] {
        isolated(|root| {
            let (a, b) = saved(root);
            let files = snapshot(root, &a);
            let copy = root.join(format!("Library/{a}.lectio"));
            if missing {
                fs::remove_file(&copy).unwrap();
            } else {
                fs::write(&copy, b"damaged").unwrap();
            }
            damage_indexes(root);
            let repacked = root.join("repacked.lectio");
            for expected in [None, Some((b.as_str(), "add"))] {
                let e = import_from(root, &repacked, expected).unwrap_err();
                assert!(
                    e.starts_with(&format!("UNREGISTERED_CONFLICT {a}\n")),
                    "{e}"
                );
            }
            let newer = root.join("next.lectio");
            let k = write_book(&newer, "2", "下一版");
            import_from(root, &newer, Some((&k, "add"))).unwrap();
            let exact = root.join("exam.lectio");
            assert_eq!(inspect(root, &exact)["action"], "repair");
            import_from(root, &exact, Some((&a, "repair"))).unwrap();
            assert_eq!(snapshot(root, &a), files);
            assert!(!root.join(format!("Library/{b}.lectio")).exists());
        });
    }
}

#[test]
fn recover_repair_survives_two_bad_indexes_archive_and_failed_publication() {
    for missing in [false, true] {
        isolated(|root| {
            let (a, b) = blocked(root);
            let original = snapshot(root, &a);
            let other = snapshot(root, &b);
            let copy = root.join(format!("Library/{a}.lectio"));
            if missing {
                fs::remove_file(&copy).unwrap();
            } else {
                fs::write(&copy, b"damaged").unwrap();
            }
            damage_indexes(root);
            Library::lock(root).unwrap().archive(&b, true).unwrap();
            let file = root.join("exam.lectio");
            let preview = inspect(root, &file);
            assert_eq!(preview["action"], "recoverRepair");
            assert_eq!(preview["previous"]["key"], b);
            assert_eq!(preview["previous"]["archived"], true);
            let consent = preview["confirmation"].as_str().unwrap();
            let index = root.join("Vault/library.json");
            let old = root.join("unchanged");
            let mut lib = Library::lock(root).unwrap();
            fs::rename(&index, &old).unwrap();
            fs::create_dir(&index).unwrap();
            let entry = Entry::from(&parse_package(&original.0).unwrap(), a.clone());
            let e = lib.install(entry, &original.0, consent).unwrap_err();
            assert!(e.starts_with("书库索引"), "{e}");
            assert!(lib.find(&b).unwrap().archived);
            assert!(lib.find(&a).is_err());
            assert_eq!(snapshot(root, &b), other);
            if missing {
                assert!(!copy.exists());
            } else {
                assert_eq!(fs::read(&copy).unwrap(), b"damaged");
            }
            fs::remove_dir(&index).unwrap();
            fs::rename(&old, &index).unwrap();
            drop(lib);
            let retry = inspect(root, &file);
            import_from(
                root,
                &file,
                Some((&a, retry["confirmation"].as_str().unwrap())),
            )
            .unwrap();
            assert_eq!(snapshot(root, &a), original);
            assert_eq!(snapshot(root, &b), other);
            if !missing {
                assert!(
                    fs::read_dir(root.join("Library"))
                        .unwrap()
                        .flatten()
                        .any(|e| {
                            e.path().extension().is_some_and(|x| x == "bak")
                                && fs::read(e.path()).unwrap() == b"damaged"
                        })
                );
            }
            let mut lib = Library::lock(root).unwrap();
            assert_eq!(lib.catalog.books.len(), 1);
            assert!(!lib.find(&a).unwrap().archived);
            lib.activate(&a).unwrap();
            drop(lib);
            let reverse = root.join("repacked.lectio");
            let back = inspect(root, &reverse);
            assert_eq!(back["action"], "recover");
            import_from(
                root,
                &reverse,
                Some((&b, back["confirmation"].as_str().unwrap())),
            )
            .unwrap();
            assert_eq!(snapshot(root, &a), original);
            assert_eq!(snapshot(root, &b), other);
        });
    }
}

#[test]
fn a_switch_is_bound_to_both_editions_and_their_current_records() {
    isolated(|root| {
        let (a, b) = blocked(root);
        let file = root.join("exam.lectio");
        let index = root.join("Vault/library.json");
        let expired = |p: &Value| {
            let before = fs::read(&index).unwrap();
            let consent = p["confirmation"].as_str().unwrap();
            assert!(import_from(root, &file, Some((&a, consent))).is_err());
            assert_eq!(fs::read(&index).unwrap(), before);
            assert_eq!(Library::lock(root).unwrap().catalog.books[0].key, b);
        };
        let preview = inspect(root, &file);
        Library::lock(root).unwrap().archive(&b, true).unwrap();
        expired(&preview);
        Library::lock(root).unwrap().archive(&b, false).unwrap();
        let preview = inspect(root, &file);
        let state = json!({"active":"test.book","progress":{"test.book":{"tab":"read"}}});
        Library::lock(root)
            .unwrap()
            .save(&b, 1, &state.to_string(), "[]")
            .unwrap();
        expired(&preview);
        let preview = inspect(root, &file);
        let copy = root.join(format!("Library/{a}.lectio"));
        fs::write(&copy, b"damaged").unwrap();
        assert_eq!(inspect(root, &file)["action"], "recoverRepair");
        expired(&preview);
        let repair = inspect(root, &file);
        fs::write(&copy, b"different damage").unwrap();
        expired(&repair);
        let repair = inspect(root, &file);
        let dir = root.join("Vault/packages").join(&a);
        let path = dir.join("state.json");
        let mut wrong: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        wrong["state"]["editionKey"] = json!(b);
        fs::write(&path, serde_json::to_vec(&wrong).unwrap()).unwrap();
        expired(&repair);
        assert!(
            import_from(root, &file, None)
                .unwrap_err()
                .contains("学习记录与当前教材版本不符")
        );
        assert_eq!(fs::read(&copy).unwrap(), b"different damage");
    });
}

#[test]
fn only_a_prior_installation_can_offer_a_switch() {
    isolated(|root| {
        let (a, b) = saved(root);
        let file = root.join("repacked.lectio");
        let copy = root.join(format!("Library/{b}.lectio"));
        let temp = root.join(format!("Library/.adding-{b}"));
        let state = root.join("Vault/packages").join(&b);
        let refuse = || {
            assert!(
                import_from(root, &file, None)
                    .unwrap_err()
                    .starts_with(&format!("EDITION_CONFLICT {a}\n"))
            );
        };
        fs::copy(&file, &copy).unwrap();
        refuse();
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.join("Vault/packages").join(&a), &state).unwrap();
            refuse();
            fs::remove_file(&state).unwrap();
        }
        fs::create_dir(&state).unwrap();
        fs::hard_link(&copy, &temp).unwrap();
        refuse();
        assert!(copy.exists() && temp.exists());
        assert!(Library::lock(root).unwrap().find(&a).is_ok());
    });
}
