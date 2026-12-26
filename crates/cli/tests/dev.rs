//! Exercise a live author process over the same private descriptor as the
//! shipped reader. No display, shell, external programs or sample JS needed.
use serde_json::Value;
use std::{
    env, fs,
    io::{Read, Write},
    os::{
        fd::AsFd,
        unix::{fs::PermissionsExt, net::UnixStream},
    },
    path::Path,
    process::Command,
    time::Duration,
};

const EXE: &str = env!("CARGO_BIN_EXE_lectio");

fn read(socket: &mut UnixStream) -> Vec<u8> {
    let mut size = [0; 4];
    socket.read_exact(&mut size).unwrap();
    let mut bytes = vec![0; u32::from_be_bytes(size) as usize];
    socket.read_exact(&mut bytes).unwrap();
    bytes
}

fn update(socket: &mut UnixStream) -> (Value, Vec<u8>) {
    let report = serde_json::from_slice(&read(socket)).unwrap();
    (report, read(socket))
}

// The child test harness emulates only the wire peer. All compilation,
// diagnostics, packaging and watch behaviour comes from the real command.
fn reader(root: &Path) {
    let home = env::current_dir().unwrap();
    assert_eq!(env::var("LECTIO_PREVIEW_THEME").unwrap(), "dark");
    assert_eq!(env::var("LECTIO_PREVIEW_DEVICE").unwrap(), "phone");
    for key in [
        "HOME",
        "LECTIO_HOME",
        "XDG_CONFIG_HOME",
        "XDG_CACHE_HOME",
        "XDG_STATE_HOME",
        "XDG_DATA_HOME",
    ] {
        assert!(Path::new(&env::var_os(key).unwrap()).starts_with(&home));
    }
    assert!(!home.starts_with(root));
    assert_eq!(home.metadata().unwrap().permissions().mode() & 0o077, 0);
    fs::write(root.join("temp-dir"), home.to_str().unwrap()).unwrap();
    let mut socket = UnixStream::from(std::io::stdin().as_fd().try_clone_to_owned().unwrap());
    socket
        .set_read_timeout(Some(Duration::from_secs(8)))
        .unwrap();
    socket.write_all(b"lectio-preview/1\n").unwrap();
    let (report, bytes) = update(&mut socket);
    assert_eq!(report["count"], 0);
    let initial = lectio_protocol::parse_package(&bytes).unwrap();
    assert_eq!(initial["book"]["id"], "demo");
    assert!(!String::from_utf8(bytes).unwrap().contains("SOURCE-ONLY"));

    let source = root.join("lectures/queue.mdx");
    let original = fs::read_to_string(&source).unwrap();
    let save = |content: &str| {
        let tmp = root.join("lectures/queue.tmp");
        fs::write(&tmp, content).unwrap();
        fs::rename(tmp, &source).unwrap();
    };
    save(&format!("{original}\n\nimport secret from './forbidden'\n"));
    let (report, bytes) = update(&mut socket);
    assert!(bytes.is_empty());
    let error = &report["diagnostics"][0];
    assert!(
        error["file"]
            .as_str()
            .unwrap()
            .ends_with("lectures/queue.mdx")
    );
    assert!(error["line"].as_u64().unwrap() > 0);
    save(&original.replace("刚读过的页会马上被换出去吗？", "换标题之后"));
    let (_, bytes) = update(&mut socket);
    assert_eq!(
        lectio_protocol::parse_package(&bytes).unwrap()["book"]["lectures"][0]["headline"],
        "换标题之后"
    );

    let tests = root.join("tests.json");
    let original_tests = fs::read_to_string(&tests).unwrap();
    fs::write(&tests, original_tests.replace("页面 2", "页面 3")).unwrap();
    let (failure, bytes) = update(&mut socket);
    assert!(bytes.is_empty());
    assert_eq!(failure["diagnostics"][0]["code"], "TEST_FAILED");
    assert!(
        failure["diagnostics"][0]["file"]
            .as_str()
            .unwrap()
            .ends_with("tests.json")
    );
    fs::write(&tests, "{").unwrap();
    let (invalid, bytes) = update(&mut socket);
    assert!(bytes.is_empty());
    assert_eq!(invalid["diagnostics"][0]["code"], "INVALID_JSON");
    fs::remove_file(&tests).unwrap();
    let good = update(&mut socket).1;
    assert!(lectio_protocol::parse_package(&good).is_ok());
    // One rename emits a burst of warnings without changing the book.
    let replacement = root.join("next");
    fs::create_dir(&replacement).unwrap();
    fs::copy(&source, replacement.join("queue.mdx")).unwrap();
    for i in 0..9 {
        fs::write(replacement.join(format!("unused-{i}.md")), "DRAFT-ONLY").unwrap();
    }
    fs::rename(root.join("lectures"), root.join("before")).unwrap();
    fs::rename(&replacement, root.join("lectures")).unwrap();
    let (notice, bytes) = update(&mut socket);
    assert_eq!(bytes, good);
    assert_eq!(notice["count"], 9);
    assert_eq!(notice["diagnostics"].as_array().unwrap().len(), 8);
    assert_eq!(notice["diagnostics"][0]["code"], "UNLISTED_LECTURE");
    save(&original);
    assert_ne!(update(&mut socket).1, good);
    // The first edit in PREVIEW.md must show both files in the existing
    // reader message as well as a structured location for author tools.
    save(&original.replace("## order", "## ?"));
    let (broken, bytes) = update(&mut socket);
    assert!(bytes.is_empty());
    let issue = &broken["diagnostics"][0];
    assert_eq!(issue["code"], "MISSING_ANCHOR");
    assert!(issue["file"].as_str().unwrap().ends_with("book.json"));
    assert_eq!(issue["line"], 8);
    assert!(
        issue["message"]
            .as_str()
            .unwrap()
            .contains("lectures/queue.mdx:3:4")
    );
    assert!(
        issue["related"]["file"]
            .as_str()
            .unwrap()
            .ends_with("lectures/queue.mdx")
    );
    assert_eq!(issue["related"]["line"], 3);
    save(&original);
    let (_, restored) = update(&mut socket);
    assert_eq!(lectio_protocol::parse_package(&restored).unwrap(), initial);
}

#[test]
fn live_edit_and_isolation() {
    if let Some(root) = env::var_os("LECTIO_TEST_EDIT_ROOT") {
        return reader(Path::new(&root));
    }
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().join("作者 甲");
    let init = Command::new(EXE)
        .arg("init")
        .arg(&root)
        .args(["--id", "demo"])
        .output()
        .unwrap();
    assert!(init.status.success());
    fs::write(root.join("sources/notes"), "SOURCE-ONLY").unwrap();
    let personal = temp.path().join("personal");
    let output = Command::new(EXE)
        .current_dir(&root)
        .env("LECTIO_TEST_EDIT_ROOT", &root)
        .env("LECTIO_HOME", &personal)
        .env("TMPDIR", temp.path())
        .args([
            "dev", "--json", "--theme", "dark", "--device", "phone", "--reader",
        ])
        .arg(env::current_exe().unwrap())
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    assert!(!personal.exists() && !root.join("demo.lectio").exists());
    assert!(!Path::new(&fs::read_to_string(root.join("temp-dir")).unwrap()).exists());
    let events: Vec<Value> = String::from_utf8(output.stdout)
        .unwrap()
        .lines()
        .map(|s| serde_json::from_str(s).unwrap())
        .collect();
    assert_eq!(
        events
            .iter()
            .map(|e| e["ok"].as_bool().unwrap())
            .collect::<Vec<_>>(),
        [
            true, false, true, false, false, true, true, true, false, true
        ]
    );

    assert_eq!(events[6]["diagnostics"].as_array().unwrap().len(), 9);
    assert_eq!(events[8]["diagnostics"][0]["related"]["line"], 3);

    let malicious = root.join("Lectio");
    fs::write(&malicious, b"#!/bin/sh\nexit 0\n").unwrap();
    fs::set_permissions(&malicious, fs::Permissions::from_mode(0o700)).unwrap();
    let side = temp.path().join("Lectio");
    fs::create_dir(&side).unwrap();
    let cli = temp.path().join("lectio");
    fs::copy(EXE, &cli).unwrap();
    std::os::unix::fs::symlink(&malicious, side.join("Lectio")).unwrap();
    let rejected = Command::new(cli)
        .current_dir(&root)
        .args(["dev", "--json"])
        .output()
        .unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(&rejected.stdout).unwrap()["diagnostics"][0]["code"],
        "PREVIEW_READER"
    );
    for (args, code) in [
        (vec!["--reader", "Lectio"], "PREVIEW_READER"),
        (vec!["--reader", "none"], "PREVIEW_READER"),
        (vec!["--theme", "unknown"], "USAGE"),
        (vec!["--device", "unknown"], "USAGE"),
        (vec!["--theme", "dark", "--theme", "light"], "USAGE"),
    ] {
        let output = Command::new(EXE)
            .current_dir(&root)
            .args(["dev", "--json"])
            .args(args)
            .output()
            .unwrap();
        assert!(!output.status.success());
        assert_eq!(
            serde_json::from_slice::<Value>(&output.stdout).unwrap()["diagnostics"][0]["code"],
            code
        );
    }
}
