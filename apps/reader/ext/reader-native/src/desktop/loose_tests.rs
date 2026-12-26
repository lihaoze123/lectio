use super::*;

fn list(root: &Path) -> Value {
    let library = Library::lock(root).unwrap();
    library.recover_imports().unwrap();
    serde_json::from_str(&library.list().unwrap()).unwrap()
}

fn copy(root: &Path, version: &str) -> (String, PathBuf) {
    let source = root.join("external.lectio");
    let hash = write_book(&source, version, "本机教材");
    let file = root.join("Library").join(format!("{hash}.lectio"));
    fs::rename(source, &file).unwrap();
    (hash, file)
}

#[test]
fn only_library_survives_discovery_and_preview_do_not_install_either_book() {
    isolated(|root| {
        fs::create_dir(root.join("Library")).unwrap();
        let (a, first) = copy(root, "1");
        let (b, second) = copy(root, "2");
        let saved = (fs::read(&first).unwrap(), fs::read(&second).unwrap());
        let info = list(root);
        assert_eq!(info["books"], json!([]));
        assert_eq!(info["extraCopies"], false);
        let loose = info["looseCopies"].as_array().unwrap();
        assert_eq!(loose.len(), 2);
        for (item, hash, path) in [(&loose[0], &a, &first), (&loose[1], &b, &second)] {
            assert_eq!(item["file"], json!(path));
            assert!(Path::new(item["file"].as_str().unwrap()).is_absolute());
            let preview: Value =
                serde_json::from_str(&import_from(root, path, None).unwrap()).unwrap();
            assert_eq!(preview["entry"], item["entry"]);
            assert_eq!(preview["entry"]["key"], hash.as_str());
            assert_eq!(preview["copyOnly"], true);
            assert_eq!(preview["action"], "add");
            assert!(!root.join("Vault/packages").join(hash).exists());
        }
        assert!(!root.join("Vault/library.json").exists());
        assert!(recovery::candidates(root).unwrap().is_empty());
        let added: Value =
            serde_json::from_str(&import_from(root, &first, Some((&a, "add"))).unwrap()).unwrap();
        assert_eq!(added["books"], json!([loose[0]["entry"]]));
        assert_eq!(added["looseCopies"], json!([loose[1]]));
        assert_eq!(list(root)["looseCopies"], added["looseCopies"]);
        assert!(root.join("Vault/packages").join(&a).is_dir());
        assert!(!root.join("Vault/packages").join(&b).exists());
        let mut lib = Library::lock(root).unwrap();
        assert!(lib.activate(&a).unwrap().contains("\"state\":null"));
        assert!(lib.activate(&b).is_err());
        let archived: Value = serde_json::from_str(&lib.archive(&a, true).unwrap()).unwrap();
        assert_eq!(archived["looseCopies"], added["looseCopies"]);
        drop(lib);
        import_from(root, &second, Some((&b, "add"))).unwrap();
        assert!(list(root).get("looseCopies").is_none());
        assert_eq!(fs::read(first).unwrap(), saved.0);
        assert_eq!(fs::read(second).unwrap(), saved.1);
        for name in ["library.json", "library.backup.json"] {
            let index = fs::read_to_string(root.join("Vault").join(name)).unwrap();
            assert!(!index.contains("looseCopies"));
        }
    });
}

#[test]
fn damaged_linked_and_interrupted_files_never_hide_a_good_sibling() {
    isolated(|root| {
        let lib = Library::lock(root).unwrap();
        let books = root.join("Library");
        let (ok, _) = copy(root, "ok");
        let (pending, file) = copy(root, "in-progress");
        let marker = books.join(format!(".adding-{pending}"));
        fs::hard_link(&file, &marker).unwrap();
        let (reserved, _) = copy(root, "invalid-record-location");
        fs::write(
            lib.state(&reserved).unwrap(),
            b"file, not a learning directory",
        )
        .unwrap();
        let (wrong, changed) = copy(root, "replaced");
        fs::write(&changed, b"{}").unwrap();
        let source = root.join("outside.lectio");
        let link = write_book(&source, "link", "外部教材");
        fs::copy(&source, books.join(format!("{link}.bak"))).unwrap();
        fs::copy(&source, books.join("book.lectio")).unwrap();
        fs::copy(
            &source,
            books.join(format!("{}.lectio", link.to_ascii_uppercase())),
        )
        .unwrap();
        fs::create_dir(books.join(format!("{}.lectio", "d".repeat(64)))).unwrap();
        let too_large = books.join(format!("{}.lectio", "e".repeat(64)));
        File::create(too_large)
            .unwrap()
            .set_len(lectio_protocol::MAX_PACKAGE_BYTES as u64 + 1)
            .unwrap();
        for bytes in [b"".as_slice(), b"not JSON", br#"{"format":"lectio"}"#] {
            fs::write(lib.package(&key(bytes)).unwrap(), bytes).unwrap();
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            symlink(&source, lib.package(&link).unwrap()).unwrap();
            let (alias, _) = copy(root, "linked-record");
            symlink(root.join("absent"), lib.state(&alias).unwrap()).unwrap();
            let (unfinished, _) = copy(root, "linked-marker");
            symlink(
                root.join("absent"),
                books.join(format!(".adding-{unfinished}")),
            )
            .unwrap();
        }
        let result: Value = serde_json::from_str(&lib.list().unwrap()).unwrap();
        assert_eq!(result["extraCopies"], false);
        assert_eq!(result["looseCopies"].as_array().unwrap().len(), 1);
        assert_eq!(result["looseCopies"][0]["entry"]["key"], ok);
        assert_eq!(fs::read(&changed).unwrap(), b"{}");
        assert!(!lib.state(&wrong).unwrap().exists());
        assert!(marker.is_file() && file.is_file());
    });
}

#[test]
fn registered_or_backed_books_do_not_become_start_over_offers() {
    isolated(|root| {
        let source = root.join("existing.lectio");
        let k = write_book(&source, "1", "已登记");
        import_from(root, &source, Some((&k, "add"))).unwrap();
        let mut lib = Library::lock(root).unwrap();
        lib.archive(&k, true).unwrap();
        let lost = lib.state(&k).unwrap();
        fs::rename(&lost, root.join("saved")).unwrap();
        let (recoverable, _) = copy(root, "2");
        fs::create_dir(lib.state(&recoverable).unwrap()).unwrap();
        let (only, _) = copy(root, "3");
        drop(lib);
        let info = list(root);
        assert_eq!(info["extraCopies"], true);
        assert_eq!(info["books"][0]["archived"], true);
        assert_eq!(info["looseCopies"].as_array().unwrap().len(), 1);
        assert_eq!(info["looseCopies"][0]["entry"]["key"], only);
        assert_eq!(
            recovery::candidates(root).unwrap(),
            std::slice::from_ref(&recoverable)
        );
        Library::restore_catalog(root).unwrap();
        let updated = list(root);
        assert_eq!(updated["looseCopies"], info["looseCopies"]);
        assert_eq!(updated["extraCopies"], false);
        assert_eq!(updated["books"][1]["key"], recoverable);
        assert!(!lost.exists());
        assert!(!root.join("Vault/packages").join(only).exists());
    });
}

#[test]
fn discovery_is_not_an_import_authorization_and_has_no_sidecar_limit() {
    isolated(|root| {
        fs::create_dir(root.join("Library")).unwrap();
        for i in (1..=132).rev() {
            copy(root, &format!("v{i:03}"));
        }
        let info = list(root);
        let copies = info["looseCopies"].as_array().unwrap();
        assert_eq!(copies.len(), 132);
        for (i, row) in copies.iter().enumerate() {
            assert_eq!(row["entry"]["version"], format!("v{:03}", i + 1));
        }
        let first = &copies[0];
        let file = Path::new(first["file"].as_str().unwrap());
        let k = first["entry"]["key"].as_str().unwrap();
        let p: Value = serde_json::from_str(&import_from(root, file, None).unwrap()).unwrap();
        assert_eq!(p["copyOnly"], true);
        let replacement = write_book(file, "different", "被替换");
        assert!(
            import_from(root, file, Some((k, "add")))
                .unwrap_err()
                .contains("预览后已更改")
        );
        let next = list(root);
        assert_eq!(next["looseCopies"].as_array().unwrap(), &copies[1..]);
        assert_eq!(next["books"], json!([]));
        assert_eq!(key(&fs::read(file).unwrap()), replacement);
        assert_eq!(
            fs::read_dir(root.join("Vault/packages")).unwrap().count(),
            0
        );
    });
}
