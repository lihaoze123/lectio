use std::{fs, process::Command};
const EXE: &str = env!("CARGO_BIN_EXE_lectio");

#[test]
fn first_publication_cannot_clobber_another_book() {
    let d = tempfile::tempdir().unwrap();
    for id in ["week1", "week2"] {
        assert!(
            Command::new(EXE)
                .current_dir(d.path())
                .args(["init", id, "--minimal", "--id", id])
                .output()
                .unwrap()
                .status
                .success()
        );
    }
    for round in 0..12 {
        let path = format!("{round}.lectio");
        let write = |id: &str| {
            Command::new(EXE)
                .current_dir(d.path())
                .args(["build", id, "-o", &path, "--json"])
                .stdout(std::process::Stdio::piped())
                .spawn()
                .unwrap()
        };
        let workers = [write("week1"), write("week2")];
        let [a, b] = workers.map(|p| p.wait_with_output().unwrap());
        assert_ne!(a.status.success(), b.status.success());
        let id = if a.status.success() { "week1" } else { "week2" };
        let package = lectio_protocol::read_package(&d.path().join(path)).unwrap();
        assert_eq!(package["manifest"]["id"], id);
    }
}
#[test]
fn failed_template_write_can_be_retried_without_removing_user_files() {
    let d = tempfile::tempdir().unwrap();
    let fail = Command::new("bash")
        .args([
            "-c",
            r#"trap '' XFSZ; ulimit -f 1; exec "$1" init ."#,
            "init",
            EXE,
        ])
        .current_dir(d.path())
        .output()
        .unwrap();
    assert!(!fail.status.success());
    assert_eq!(fs::read_dir(d.path()).unwrap().count(), 0);
    assert!(
        Command::new(EXE)
            .args(["init", "."])
            .current_dir(d.path())
            .output()
            .unwrap()
            .status
            .success()
    );
}

#[test]
fn folded_paragraphs_never_swallow_lists_or_quotes() {
    let d = tempfile::tempdir().unwrap();
    let run = |verb: &str| {
        Command::new(EXE)
            .args([verb, ".", "--json"])
            .current_dir(d.path())
            .output()
            .unwrap()
    };
    assert!(run("init").status.success());
    let source = d.path().join("lectures/queue.mdx");
    let draft = fs::read_to_string(&source).unwrap();
    for line in ["- 第一步", "1. 第一步", "> 讲义引用"] {
        fs::write(&source, format!("{draft}\n\n说明\n{line}\n")).unwrap();
        let output = run("build");
        assert!(!output.status.success());
        let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
        assert_eq!(report["diagnostics"][0]["code"], "BLOCK");
    }
    fs::write(
        &source,
        format!("{draft}\n\n```text\n- 第一步\n> 引用\n```\n"),
    )
    .unwrap();
    assert!(run("build").status.success());
}
