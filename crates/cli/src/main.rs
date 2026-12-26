// Downstream tools such as head can close stdout or stderr early.
// Write explicitly so a closed pipe is a normal end of output, not a panic.
fn emit(mut stream: impl std::io::Write, line: std::fmt::Arguments<'_>) {
    if let Err(err) = writeln!(stream, "{line}") {
        if err.kind() == std::io::ErrorKind::BrokenPipe {
            return;
        }
        let _ =
            std::io::Write::write_fmt(&mut std::io::stderr(), format_args!("输出失败。{err}\n"));
        std::process::exit(1);
    }
}
macro_rules! say {
    ($($msg:tt)*)=>{crate::emit(std::io::stdout().lock(), format_args!($($msg)*))}
}
macro_rules! warn_line {
    ($($msg:tt)*)=>{crate::emit(std::io::stderr().lock(), format_args!($($msg)*))}
}

mod composition;
mod dev;
mod diagnostic;
mod lesson;
mod project;
mod recipe;
mod report;
mod verify;

use crate::{
    diagnostic::{Location, Result, Sources},
    project::Project,
    report::Report,
};
use lectio_protocol::{
    parse_json_detailed, parse_manifest, parse_package_detailed, read_bytes_detailed, read_package,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    env, fs,
    io::Write,
    path::{Path, PathBuf},
    process::ExitCode,
    time::{SystemTime, UNIX_EPOCH},
};

const HELP: &str = "Lectio 离线教材创作
  lectio init [目录] [--id 包ID] [--title 书名] [--minimal]
  lectio dev [目录]                           原生试读，保存后自动更新
  lectio check [目录]                         检查讲义、资源、关系和覆盖
  lectio test [目录]                          重复构建并核对 tests.json 中的断言
  lectio build [目录] [-o 文件.lectio]        默认写入工程目录下的 <包ID>.lectio
  lectio inspect [--package] [目录 | 文件.lectio | manifest.json]   查看路径、活动、覆盖

目录省略时使用当前目录。各命令可加 --json 供工具读取。--version 查看版本。
先试读一节课，用 lectio init my-book 创建带练习的示例。
纯阅读课可用 lectio init my-book --minimal。每本书至少要讲解一个概念。
编辑后运行 lectio check my-book。用 lectio <命令> --help 查看用法。";

fn help(command: Option<&str>) -> &'static str {
    match command {
        Some("init") => {
            "lectio init [空目录] [--id 包ID] [--title 书名] [--minimal] [--json]
默认创建带习题的 MDX 示例，--minimal 创建无习题的 Markdown 观察课。
每本书至少讲解一个概念。在 book.json 的 concepts 中定义它，用 teaches 关联讲义段落。
例如 lectio init notes --minimal --title 观察笔记。已有文件不会被覆盖。"
        }
        Some("dev") => dev::HELP,
        Some("check") => {
            "lectio check [工程目录] [--json]
检查讲义文件、概念、锚点、先修关系、测评覆盖和资源。提示不阻止构建。
每本教材至少讲解一个概念。要核对 tests.json 的独立断言，请运行 lectio test。"
        }
        Some("test") => {
            "lectio test [工程目录] [--json]
比较两次编译结果并核对可选的 tests.json，不写入发行文件。
answers 检查单选题，可加 targets 核对目标列表。parts 检查分项答案，可加 target 和 label 核对目标与标签，或用 object、entryOrder、rows 和 columns 核对对象和位置。
按题型还可核对 base、tolerance、unit、foldCase、min、max 和 step。用 lectio inspect --json 的 questionBindings 查看生效值。
generators 复核种子与地址拆分，traces 检查指定步的队列和缺页数。
captures 核对冻结条件、队列和换出页，可加 target 和 label 核对目标与输入标签。"
        }
        Some("build") => {
            "lectio build [工程目录] [-o 文件.lectio] [--json]
校验工程，核对 tests.json 中的断言，通过后写入工程目录下的 <包ID>.lectio。
重建会替换同路径的同 ID 教材。若要保留旧版本，请用 -o 指定新文件名。
例如 lectio build notes -o notes-2.lectio。"
        }
        Some("inspect") => {
            "lectio inspect [--package] [工程目录 | 文件.lectio | manifest.json] [--json]
核对生效路径、讲义目录、活动、分项目标与展示对象、概念关系、日常可抽题和考试专用题。自动区分完整教材和独立 JSON 清单。\n--package 强制按完整教材校验，单独清单不会通过。
例如 lectio inspect notes.lectio。"
        }
        _ => HELP,
    }
}

#[derive(Default)]
struct Args {
    command: String,
    path: PathBuf,
    output: Option<PathBuf>,
    title: Option<String>,
    id: Option<String>,
    minimal: bool,
    package: bool,
    json: bool,
    dev: dev::Options,
}

impl Args {
    fn parse(raw: Vec<String>) -> std::result::Result<Self, String> {
        let json = raw.iter().any(|v| v == "--json");
        let mut it = raw.into_iter().filter(|v| v != "--json");
        let command = it.next().ok_or("请指定命令")?;
        if !matches!(
            command.as_str(),
            "init" | "dev" | "check" | "build" | "test" | "inspect"
        ) {
            return Err(format!("未知命令 {command}"));
        }
        let mut a = Self {
            command,
            json,
            ..Self::default()
        };
        while let Some(arg) = it.next() {
            let value = |it: &mut dyn Iterator<Item = String>| {
                it.next()
                    .filter(|v| !v.starts_with('-') && !v.trim().is_empty())
                    .ok_or_else(|| format!("{arg} 后需要参数"))
            };
            match arg.as_str() {
                "--reader" | "--theme" | "--device" if a.command == "dev" => {
                    a.dev.set(&arg, value(&mut it)?)?;
                }
                "--package" if a.command == "inspect" && !a.package => a.package = true,
                "-o" | "--output" if a.command == "build" && a.output.is_none() => {
                    a.output = Some(value(&mut it)?.into())
                }
                "--id" if a.command == "init" && a.id.is_none() => a.id = Some(value(&mut it)?),
                "--title" if a.command == "init" && a.title.is_none() => {
                    a.title = Some(value(&mut it)?)
                }
                "--minimal" if a.command == "init" && !a.minimal => a.minimal = true,
                s if !s.starts_with('-') && !s.is_empty() && a.path.as_os_str().is_empty() => {
                    a.path = s.into()
                }
                _ => return Err(format!("多余或不支持的参数 {arg}")),
            }
        }
        if a.package && (a.path.as_os_str().is_empty() || a.path.is_dir()) {
            return Err(
                "--package 需要一个教材文件路径，例如 lectio inspect --package course.lectio"
                    .into(),
            );
        }
        if a.path.as_os_str().is_empty() {
            a.path = ".".into();
        }
        Ok(a)
    }
}

fn write_error(e: std::io::Error) -> String {
    use std::io::ErrorKind::*;
    let help = match e.kind() {
        PermissionDenied | ReadOnlyFilesystem => "无法写入，请检查目录权限或另选可写位置",
        NotFound => "请确认输出目录存在",
        StorageFull | QuotaExceeded | FileTooLarge => {
            "写入超限，请检查可用空间、配额和文件大小限制"
        }
        AlreadyExists => "文件已存在，请另选路径",
        _ => "写入失败，请检查目标目录与可用空间",
    };
    match e.raw_os_error() {
        Some(n) => format!("{help}（系统错误 {n}）"),
        None => format!("{help}（{:?}）", e.kind()),
    }
}

fn init(args: &Args) -> Result<Value> {
    let root = &args.path;
    let at = Location::start(root);
    let write = |e: std::io::Error| at.error("INIT_FAILED", write_error(e));
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let default_title = if args.minimal {
        "观察笔记"
    } else {
        "谁先让出位置？"
    };
    let manifest = json!({"protocol":"0.1","version":"0.1.0",
        "id":args.id.clone().unwrap_or_else(||format!("book-{now:x}")),
        "title":args.title.as_deref().unwrap_or(default_title)});
    parse_manifest(&manifest.to_string()).map_err(|e| at.error("INVALID_MANIFEST", e))?;
    fs::create_dir_all(root).map_err(write)?;
    let directory = fs::File::open(root).map_err(write)?;
    directory.lock().map_err(write)?;
    if root.symlink_metadata().map_err(write)?.is_symlink()
        || root.read_dir().map_err(write)?.next().is_some()
    {
        return Err(at.error(
            "NONEMPTY_DIRECTORY",
            "请指定空目录或新目录。已有文件原样保留",
        ));
    }
    // Prepare a complete tree before exposing a single project file. An
    // interrupted write (including ENOSPC) leaves an empty target retryable.
    let stage = tempfile::tempdir_in(root).map_err(write)?;
    let mut files = Vec::new();
    let mut save = |name: &'static str, content: &str| -> Result<()> {
        let mut tmp = tempfile::NamedTempFile::new_in(stage.path()).map_err(write)?;
        tmp.write_all(content.as_bytes())
            .and_then(|_| tmp.as_file().sync_all())
            .map_err(|e| Location::start(root.join(name)).error("INIT_FAILED", write_error(e)))?;
        files.push((name, tmp));
        Ok(())
    };
    if args.minimal {
        save("book.json", include_str!("../template/minimal.json"))?;
        save("lectures/intro.md", include_str!("../template/intro.md"))?;
    } else {
        save("book.json", include_str!("../template/book.json"))?;
        save("lectures/queue.mdx", include_str!("../template/queue.mdx"))?;
        save("tests.json", include_str!("../template/tests.json"))?;
    }
    save(
        "manifest.json",
        &format!("{}\n", serde_json::to_string_pretty(&manifest).unwrap()),
    )?;

    let mut created_dirs = Vec::new();
    let mut created_files = Vec::new();
    let install = || -> std::io::Result<()> {
        for name in ["lectures", "assets", "sources"] {
            let dest = root.join(name);
            fs::create_dir(&dest)?;
            created_dirs.push(dest);
        }
        for (name, tmp) in files {
            let dest = root.join(name);
            let file = tmp.persist_noclobber(&dest).map_err(|e| e.error)?;
            created_files.push((dest, file));
        }
        directory.sync_all()
    };
    if let Err(error) = install() {
        use std::os::unix::fs::MetadataExt;
        // Never remove a foreign file that appeared during publication.
        for (path, file) in created_files {
            if let (Ok(here), Ok(ours)) = (path.symlink_metadata(), file.metadata())
                && here.dev() == ours.dev()
                && here.ino() == ours.ino()
            {
                let _ = fs::remove_file(path);
            }
        }
        for path in created_dirs {
            let _ = fs::remove_dir(path);
        }
        return Err(write(error));
    }
    Ok(manifest)
}

fn write_package(path: &Path, package: &Value, bytes: &[u8]) -> Result<()> {
    let at = Location::start(path);
    let err = |e: std::io::Error| at.error("WRITE_FAILED", write_error(e));
    if path.extension().and_then(|s| s.to_str()) != Some("lectio") {
        return Err(at.error("OUTPUT_PATH", "输出文件名须以 .lectio 结尾"));
    }
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(err)?;
    temp.write_all(bytes).map_err(err)?;
    temp.as_file().sync_all().map_err(err)?;
    // Lock the directory, not the old inode: atomic replace changes inodes.
    let directory = fs::File::open(parent).map_err(err)?;
    directory.lock().map_err(err)?;
    match path.symlink_metadata() {
        Ok(meta) => {
            if !meta.is_file()
                || !read_package(path)
                    .is_ok_and(|existing| existing["manifest"]["id"] == package["manifest"]["id"])
            {
                return Err(at.error("OUTPUT_EXISTS", "该路径已有其他文件。请用 -o 另选文件名"));
            }
            temp.persist(path).map_err(|e| err(e.error))?;
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            temp.persist_noclobber(path).map_err(|e| err(e.error))?;
        }
        Err(e) => return Err(err(e)),
    }
    directory.sync_all().map_err(err)?;
    Ok(())
}

fn run(args: &Args) -> diagnostic::Checked<()> {
    let root = &args.path;
    let command = args.command.as_str();
    if command == "dev" {
        return dev::run(args).map_err(Into::into);
    }
    if command == "init" {
        let manifest = init(args)?;
        if args.json {
            say!(
                "{}",
                json!({"ok":true,"command":command,"project":root,"manifest":manifest,"diagnostics":[]})
            );
        } else {
            let lecture = if args.minimal {
                "lectures/intro.md"
            } else {
                "lectures/queue.mdx"
            };
            say!(
                "已创建工程 {}（{}）。",
                root.display(),
                manifest["id"].as_str().unwrap()
            );
            say!(
                "先想想读者读完能做什么。在 {lecture} 里提出问题，示范一种做法，再换个例子让读者自己试。"
            );
            say!(
                "每本书至少要讲解一个概念。在 book.json 的 concepts 中定义概念，用 teaches 关联讲义段落。"
            );
            say!("最后核对 book.json 的署名和 manifest.json 的书名、版本。");
            if !args.minimal {
                say!("更换示例后请同步修改 tests.json，或移除这个可选文件。");
            }
            say!("进入工程目录后运行 lectio check。用 lectio dev 打开原生预览，保存修改即可更新。");
            say!("试读结束后运行 lectio test，再用 lectio build 生成教材。");
            let dest = root.join(format!("{}.lectio", manifest["id"].as_str().unwrap()));
            say!("默认生成 {}。第一次可以直接试跑。", dest.display());
        }
        return Ok(());
    }
    if command == "check" && root.is_file() {
        return Err(Location::start(root).error("EXPECTED_PROJECT","check 需要工程目录。请运行 lectio inspect <文件> 检查单个教材或清单，或用 lectio inspect --package <文件> 强制校验完整教材").into());
    }
    let mut sources = Sources::default();
    let mut notices = Vec::new();
    let mut assertions = None;
    let reading_file = command == "inspect" && !root.is_dir();
    let (package, bytes) = if reading_file {
        let here = Location::start(root);
        let bytes = read_bytes_detailed(root).map_err(|e| here.error(e.code, e.message))?;
        sources.set("", here.clone());
        if !args.package && root.extension().is_some_and(|v| v == "json") {
            let raw = parse_json_detailed(&bytes)
                .map_err(|e| diagnostic::document_error(root, &bytes, e))?;
            // A distribution may be named *.json. A loose manifest must be recognizable
            // on its own and can never supply a successful full-package validation.
            if [
                "protocol",
                "id",
                "title",
                "version",
                "repository",
                "sourceRevision",
                "homepage",
                "license",
            ]
            .iter()
            .any(|k| raw.get(k).is_some())
                && ["format", "book", "assets", "manifest"]
                    .iter()
                    .all(|k| raw.get(k).is_none())
            {
                if bytes.len() > 64 * 1024 {
                    return Err(here.error("INPUT_LIMIT", "独立清单不能超过 64 KiB").into());
                }
                let text = std::str::from_utf8(&bytes)
                    .map_err(|_| here.error("ENCODING", "清单须为 UTF-8"))?;
                sources.index_json(root, "manifest", text);
                // An absent field has no token or line of its own.
                sources.set("manifest", here);
                let m = parse_manifest(text).map_err(|e| {
                    let mut issue = sources.protocol(e);
                    issue.code = "INVALID_MANIFEST";
                    issue
                })?;
                let out = if args.json {
                    json!({"ok":true,"command":command,"validatedAs":"manifest","manifest":m,"diagnostics":[]})
                } else {
                    json!(m)
                };
                say!("{out}");
                return Ok(());
            }
        }
        let package = parse_package_detailed(&bytes)
            .map_err(|e| diagnostic::document_error(root, &bytes, e))?;
        (package, bytes)
    } else {
        let mut project = Project::open(root)?;
        let package = project.compile()?;
        if command == "test" && Project::open(root)?.compile()? != package {
            return Err(Location::start(root)
                .error(
                    "NOT_REPRODUCIBLE",
                    "两次编译结果不同。请确认文件已保存且没有其他程序同时修改",
                )
                .into());
        }
        if matches!(command, "build" | "test") {
            assertions = Some(verify::assertions(&mut project, &package)?);
        } else {
            verify::inspect_mappings(&mut project, &package)?;
        }
        sources = project.sources;
        notices = project.notices;
        let bytes = serde_json::to_vec(&package).expect("validated package");
        (package, bytes)
    };
    let mut report = Report::from(&package, &sources);
    if command == "inspect" {
        report.data["objectBindings"] = composition::bindings(&package["book"]);
        report.data["questionBindings"] = report::question_bindings(&package["book"]);
    }
    report.data["validatedAs"] = json!(if reading_file { "package" } else { "project" });
    let mut hash = String::with_capacity(64);
    for byte in Sha256::digest(&bytes) {
        use std::fmt::Write as _;
        write!(&mut hash, "{byte:02x}").expect("writing to String");
    }
    report.data["sha256"] = json!(hash);
    report.data["command"] = json!(command);
    let (mut info, warnings): (Vec<_>, Vec<_>) =
        notices.into_iter().partition(|n| n.severity == "info");
    report.warnings.extend(warnings);
    if let Some(assertions) = assertions {
        report.data["assertions"] = json!(assertions.passed);
        report.data["assertionCoverage"] = assertions.coverage;
    }
    if command == "build" {
        let dest = args.output.clone().unwrap_or_else(|| {
            root.join(format!(
                "{}.lectio",
                package["manifest"]["id"].as_str().unwrap()
            ))
        });
        write_package(&dest, &package, &bytes)?;
        report.data["output"] = json!(dest);
    }
    if args.json {
        info.append(&mut report.info);
        report.data["diagnostics"] = json!(report.warnings);
        report.data["info"] = json!(info);
        say!("{}", report.data);
    } else {
        report.print(command, info.len());
        for notice in info {
            notice.print();
        }
    }
    Ok(())
}

fn main() -> ExitCode {
    let raw: Vec<_> = env::args_os()
        .skip(1)
        .map(|s| s.to_string_lossy().into_owned())
        .collect();
    if raw.iter().any(|s| s == "--help" || s == "-h") {
        say!(
            "{}",
            help(raw.iter().find(|s| !s.starts_with('-')).map(String::as_str))
        );
        return ExitCode::SUCCESS;
    }
    if raw == ["--version"] {
        say!("lectio {}", env!("CARGO_PKG_VERSION"));
        return ExitCode::SUCCESS;
    }
    let json = raw.iter().any(|s| s == "--json");
    let args = match Args::parse(raw) {
        Ok(a) => a,
        Err(msg) => {
            if json {
                say!(
                    "{}",
                    json!({"ok":false,"diagnostics":[{"code":"USAGE","severity":"error","message":msg}]})
                );
            } else {
                warn_line!("{}\n\n{HELP}", msg.replace(char::is_control, " "));
            }
            return ExitCode::from(2);
        }
    };
    match run(&args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(diagnostic::Diagnostics(issues)) => {
            if args.json {
                say!(
                    "{}",
                    json!({"ok":false,"command":args.command,"diagnostics":issues})
                );
            } else if args.command == "inspect"
                && issues.len() == 1
                && issues[0].code == "INVALID_MANIFEST"
            {
                warn_line!("{}", json!(issues[0]));
            } else {
                for issue in issues {
                    issue.print();
                }
            }
            ExitCode::FAILURE
        }
    }
}
