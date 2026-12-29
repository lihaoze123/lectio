use lectio_press::{Book, pack, page, paper, sheets};
use serde::Deserialize;
use std::{
    collections::BTreeMap,
    env, fs, io,
    path::{Path, PathBuf},
    process::{Command, ExitCode, Stdio},
};

const HELP: &str = "新格式的打包和导出。lectio 命令仍用旧格式。
  lectio-press build <讲义文件夹> -o <教材.lectio>
  lectio-press export <教材.lectio> --to html|pdf [--only 1.2] [-o 文件]
讲义文件夹里要有 book.json，写法见 examples/lessons/book.json。
--only 只导出一节，用目录里的编号。这样的网页里没有整本教材可下载。";

/// The repository, from target/debug. Elsewhere LECTIO_PACK and LECTIO_PAGE say what lies where.
fn root() -> PathBuf {
    let own = env::current_exe().unwrap_or_default();
    own.ancestors().nth(3).unwrap_or(Path::new(".")).into()
}
fn read(path: &Path) -> Result<Vec<u8>, String> {
    fs::read(path).map_err(|e| format!("读不了 {}：{e}", path.display()))
}
// Written beside it first, so that a failure leaves the old file whole.
fn write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut part = path.as_os_str().to_owned();
    part.push(".part");
    fs::write(&part, bytes)
        .and_then(|()| fs::rename(&part, path))
        .map_err(|e| format!("写不了 {}：{e}", path.display()))?;
    println!("{}，{:.1} MB", path.display(), bytes.len() as f64 / 1e6);
    Ok(())
}

struct Args {
    input: PathBuf,
    out: Option<PathBuf>,
    to: Option<String>,
    only: Option<String>,
}
fn args(mut given: impl Iterator<Item = String>) -> Result<Args, String> {
    let (mut input, mut out, mut to, mut only) = (None, None, None, None);
    while let Some(arg) = given.next() {
        let mut next = || given.next().ok_or(format!("{arg} 后面少了内容"));
        match arg.as_str() {
            "-o" => out = Some(next()?.into()),
            "--to" => to = Some(next()?),
            "--only" => only = Some(next()?),
            _ if arg.starts_with('-') => return Err(format!("不认识 {arg}\n{HELP}")),
            _ if input.is_none() => input = Some(arg.into()),
            _ => return Err(format!("多了一个 {arg}\n{HELP}")),
        }
    }
    let input = input.ok_or(HELP)?;
    Ok(Args {
        input,
        out,
        to,
        only,
    })
}

/// What packages/compiler makes of the lessons.
#[derive(Deserialize)]
struct Made {
    files: BTreeMap<String, String>,
    notices: Vec<String>,
    cover: Option<String>,
    pictures: BTreeMap<String, PathBuf>,
}
fn fonts() -> Vec<PathBuf> {
    env::split_paths(&env::var_os("LECTIO_PRINT_FONTS").unwrap_or_default()).collect()
}

/// For packages/compiler/src/look.ts: one lesson on stdin, its pages into a folder.
fn sheet(a: Args) -> Result<(), String> {
    let made: Made = serde_json::from_reader(io::stdin()).map_err(|e| e.to_string())?;
    let pictures = made
        .pictures
        .into_iter()
        .map(|(name, path)| Ok((name, read(&path)?)))
        .collect::<Result<_, String>>()?;
    let book = Book::read(pack(&made.files, &pictures)?)?.only("1.1")?;
    for (i, png) in sheets(&book, fonts().iter().map(PathBuf::as_path))?
        .iter()
        .enumerate()
    {
        let path = a.input.join(format!("print-{}.png", i + 1));
        fs::write(&path, png).map_err(|e| format!("写不了 {}：{e}", path.display()))?;
        println!("{}", path.display());
    }
    Ok(())
}

fn build(a: Args) -> Result<(), String> {
    if a.to.is_some() || a.only.is_some() {
        return Err("build 总是打包整本，--to 和 --only 用在 export 上".into());
    }
    let out = a.out.ok_or("用 -o 写明要存成哪个文件")?;
    let run = Command::new("node")
        .arg(env::var_os("LECTIO_PACK").map_or_else(
            || root().join("packages/compiler/src/pack.ts"),
            PathBuf::from,
        ))
        .arg(&a.input)
        .stderr(Stdio::inherit())
        .output()
        .map_err(|e| format!("运行不了 node：{e}"))?;
    if !run.status.success() {
        return Err("没有打包，请先改好上面的问题".into());
    }
    let made: Made = serde_json::from_slice(&run.stdout).map_err(|e| e.to_string())?;
    for notice in &made.notices {
        eprintln!("提示：{notice}");
    }
    let cover = made.cover.map(|name| (name.clone(), a.input.join(name)));
    let pictures = made.pictures.into_iter().chain(cover);
    let pictures = pictures
        .map(|(name, path)| Ok((name, read(&path)?)))
        .collect::<Result<_, String>>()?;
    let bytes = pack(&made.files, &pictures)?;
    // The file about to be replaced is the version readers may have.
    if let Ok(before) = fs::read(&out)
        .map_err(drop)
        .and_then(|b| Book::read(b).map_err(drop))
    {
        warn_of_lost(&before, &Book::read(bytes.clone())?);
    }
    write(&out, &bytes)?;
    eprintln!("提示：正文和答案解压就能看到，不要放隐私和密钥。");
    Ok(())
}

/// Readers go on in a new version by these names.
fn warn_of_lost(before: &Book, now: &Book) {
    let (old, new) = (&before.manifest.id, &now.manifest.id);
    if old != new {
        eprintln!("提示：书的 id 从 {old} 改成了 {new}，读者那里会成为另一本书，进度接不上。");
        return;
    }
    let names = now.names();
    let lost: Vec<_> = before
        .names()
        .into_iter()
        .filter(|n| !names.contains(n))
        .collect();
    if !lost.is_empty() {
        eprintln!(
            "提示：上次打包有、这次没有：{}。读者在上面的进度会接不上，如果只是改了名字，请改回去。",
            lost.join("、")
        );
    }
}

fn export(a: Args) -> Result<(), String> {
    let mut book = Book::read(read(&a.input)?)?;
    if let Some(number) = &a.only {
        book = book.only(number)?;
    }
    let to = a.to.as_deref().unwrap_or_default();
    let bytes = match to {
        "html" => {
            let shell = env::var_os("LECTIO_PAGE")
                .map_or_else(|| root().join("target/press/page.html"), PathBuf::from);
            let shell = fs::read_to_string(&shell)
                .map_err(|_| "还没有网页壳，请先运行 scripts/build-page.sh")?;
            page(&book, &shell)?.into_bytes()
        }
        "pdf" => paper(&book, fonts().iter().map(PathBuf::as_path))?,
        _ => return Err("用 --to 写明导出成 html 还是 pdf".into()),
    };
    let out = a.out.unwrap_or_else(|| {
        let name = a.input.file_stem().unwrap_or_default().to_string_lossy();
        let part = a.only.map(|n| format!("-{n}")).unwrap_or_default();
        a.input.with_file_name(format!("{name}{part}.{to}"))
    });
    write(&out, &bytes)
}

fn main() -> ExitCode {
    let mut given = env::args().skip(1);
    let done = match given.next().as_deref() {
        Some("build") => args(given).and_then(build),
        Some("export") => args(given).and_then(export),
        Some("sheets") => args(given).and_then(sheet),
        _ => Err(HELP.into()),
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}
