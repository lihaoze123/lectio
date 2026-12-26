//! A private, inherited socket connects exactly one author process and one
//! reader. No server, staged package or project-owned executable is needed.
use crate::{
    Args, Project, Report,
    diagnostic::{Issue, Location, Result},
    verify,
};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    env,
    io::{Read, Write},
    os::{
        fd::OwnedFd,
        unix::{
            fs::{MetadataExt, PermissionsExt},
            net::UnixStream,
        },
    },
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

pub const HELP: &str = "lectio dev [工程目录] [--reader 可执行文件] [--theme system|light|dark]
             [--device desktop|phone|landscape] [--json]
打开 Lectio 原生窗口，保存后重查工程和 tests.json。失败时保留上次通过的内容。
默认以桌面窗口跟随系统外观。预览中的作答只留在内存，关闭窗口结束预览。
将阅读器 Lectio 目录放在本工具或其发行目录旁，或用 --reader 指定可信阅读器。
例如 lectio dev notes --device phone --theme dark。--json 每次更新输出一行 JSON。";

#[derive(Default)]
pub struct Options {
    reader: Option<PathBuf>,
    device: Option<String>,
    theme: Option<String>,
}

impl Options {
    pub fn set(&mut self, flag: &str, value: String) -> std::result::Result<(), String> {
        match flag {
            "--reader" if self.reader.is_none() => self.reader = Some(value.into()),
            "--theme" if self.theme.is_none() => {
                if !matches!(value.as_str(), "system" | "light" | "dark") {
                    return Err("--theme 请选择 system、light 或 dark".into());
                }
                self.theme = Some(value);
            }
            "--device" if self.device.is_none() => {
                if !matches!(value.as_str(), "desktop" | "phone" | "landscape") {
                    return Err("--device 请选择 desktop、phone 或 landscape".into());
                }
                self.device = Some(value);
            }
            _ => return Err(format!("请只指定一次 {flag}")),
        }
        Ok(())
    }

    // Never resolve a bare program via PATH or discover one in the source tree.
    fn executable(&self, root: &Path) -> Result<PathBuf> {
        let at = Location::start(root);
        let here = env::current_exe().map_err(|e| at.error("PREVIEW_READER", e))?;
        let candidates = if let Some(reader) = &self.reader {
            vec![reader.clone()]
        } else {
            here.ancestors()
                .skip(1)
                .take(2)
                .map(|dir| dir.join("Lectio/Lectio"))
                .collect()
        };
        let owner = here
            .metadata()
            .map_err(|e| at.error("PREVIEW_READER", e))?
            .uid();
        for candidate in &candidates {
            if let Ok(path) = candidate.canonicalize()
                && (self.reader.is_some() || bundled(candidate, &path, owner))
                && path.is_file()
                && !path.starts_with(root)
                && path != here
            {
                return Ok(path);
            }
        }
        Err(Location::start(&candidates[0]).error(
            "PREVIEW_READER",
            "找不到可信阅读器。请解压配套的 Linux 阅读器，用 --reader 指定工程以外的 Lectio 可执行文件",
        ))
    }
}

// An implicitly discovered sibling may live in a shared location, e.g.
// /tmp/Lectio next to /tmp/author. Require a private installation path;
// users can always opt in to a different trusted installation explicitly.
fn bundled(candidate: &Path, resolved: &Path, owner: u32) -> bool {
    candidate == resolved
        && resolved.ancestors().take(3).all(|component| {
            component.metadata().is_ok_and(|meta| {
                (meta.uid() == 0 || meta.uid() == owner) && meta.mode() & 0o022 == 0
            })
        })
}

pub fn run(args: &Args) -> Result<()> {
    let at = Location::start(&args.path);
    let root = args
        .path
        .canonicalize()
        .ok()
        .filter(|dir| dir.is_dir())
        .ok_or_else(|| at.error("EXPECTED_PROJECT", "dev 需要工程目录。请检查目录路径和权限"))?;
    let reader = args.dev.executable(&root)?;
    let start = |e| {
        Location::start(&reader).error(
            "PREVIEW_START",
            format!("无法启动预览。请核对阅读器路径、执行权限和桌面环境。{e}"),
        )
    };
    let folder = tempfile::Builder::new()
        .prefix("lectio-dev-")
        .permissions(std::fs::Permissions::from_mode(0o700))
        .tempdir()
        .map_err(start)?;
    let dir = folder.path().canonicalize().map_err(start)?;
    let (mut host, peer) = UnixStream::pair().map_err(start)?;
    host.set_read_timeout(Some(Duration::from_secs(15)))
        .map_err(start)?;
    host.set_write_timeout(Some(Duration::from_secs(15)))
        .map_err(start)?;
    let mut command = Command::new(&reader);
    // X11 falls back to $HOME/.Xauthority when XAUTHORITY is unset.
    // Keep the display connection usable with a disposable app profile.
    if env::var_os("DISPLAY").is_some()
        && env::var_os("XAUTHORITY").is_none()
        && let Some(home) = env::home_dir()
    {
        command.env("XAUTHORITY", home.join(".Xauthority"));
    }
    let mut child = command
        .current_dir(&dir)
        .stdin(Stdio::from(OwnedFd::from(peer)))
        .stdout(Stdio::null())
        .env("LECTIO_PREVIEW", "1")
        .env(
            "LECTIO_PREVIEW_THEME",
            args.dev.theme.as_deref().unwrap_or("system"),
        )
        .env(
            "LECTIO_PREVIEW_DEVICE",
            args.dev.device.as_deref().unwrap_or("desktop"),
        )
        .env("HOME", &dir)
        .env("LECTIO_HOME", dir.join("reader"))
        .env("XDG_DATA_HOME", dir.join("data"))
        .env("XDG_CONFIG_HOME", dir.join("config"))
        .env("XDG_CACHE_HOME", dir.join("cache"))
        .env("XDG_STATE_HOME", dir.join("state"))
        .spawn()
        .map_err(start)?;
    const HELLO: &[u8] = b"lectio-preview/1\n";
    let mut response = [0u8; HELLO.len()];
    let result = if host.read_exact(&mut response).is_ok() && response == HELLO {
        watch(args, &root, &mut child, &mut host)
    } else {
        Err(Location::start(&reader).error(
            "PREVIEW_HANDSHAKE",
            "无法连接预览窗口。请确认桌面可用，并使用支持 dev 的配套阅读器",
        ))
    };
    if result.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    }
    result
}

// Observe directories so editors can save by rename. Rearm before each load
// to notice replacement directories and changes during a compile. If watches
// are unavailable, retry periodically, including while the root is missing.
#[cfg(target_os = "linux")]
fn observe(root: &Path) -> Option<OwnedFd> {
    use rustix::fs::inotify::{self, CreateFlags, WatchFlags as F};
    let fd = inotify::init(CreateFlags::NONBLOCK | CreateFlags::CLOEXEC).ok()?;
    let flags = F::ONLYDIR
        | F::DONT_FOLLOW
        | F::ATTRIB
        | F::MODIFY
        | F::CLOSE_WRITE
        | F::CREATE
        | F::DELETE
        | F::DELETE_SELF
        | F::MOVE
        | F::MOVE_SELF;
    inotify::add_watch(&fd, root, flags).ok()?;
    for name in ["lectures", "assets"] {
        match inotify::add_watch(&fd, root.join(name), flags) {
            Ok(_) | Err(rustix::io::Errno::NOENT) => (),
            Err(_) => return None,
        }
    }
    Some(fd)
}

#[cfg(not(target_os = "linux"))]
fn observe(_: &Path) -> Option<OwnedFd> {
    None
}

fn compile(path: &Path) -> crate::diagnostic::Checked<(Vec<u8>, Vec<Issue>)> {
    let mut project = Project::open(path)?;
    let package = project.compile()?;
    verify::assertions(&mut project, &package)?;
    let mut warnings = Report::from(&package, &project.sources).warnings;
    warnings.extend(project.notices);
    Ok((
        serde_json::to_vec(&package).expect("validated package"),
        warnings,
    ))
}

// The reader receives a bounded, plain-text excerpt. Full diagnostics remain
// available in the terminal, including fields and source line/column.
fn header(issues: &[Issue]) -> Vec<u8> {
    let mut records = json!(&issues[..issues.len().min(8)]);
    for record in records.as_array_mut().unwrap() {
        for field in record.as_object_mut().unwrap().values_mut() {
            if let Some(text) = field.as_str() {
                let mut clipped: String = text.chars().take(1024).collect();
                if clipped.len() < text.len() {
                    clipped.push('…');
                }
                *field = json!(clipped.replace(char::is_control, " "));
            }
        }
    }
    serde_json::to_vec(&json!({"count":issues.len(),"diagnostics":records})).unwrap()
}

fn watch(args: &Args, root: &Path, child: &mut Child, host: &mut UnixStream) -> Result<()> {
    let at = Location::start(root);
    let disconnected = |e| {
        at.error(
            "PREVIEW_LOST",
            format!("预览已中断，请重新运行 lectio dev。{e}"),
        )
    };
    let mut fingerprint = None;
    loop {
        let fd = observe(root);
        let (bytes, issues) = compile(&args.path).unwrap_or_else(|issues| (vec![], issues.0));
        let status = serde_json::to_vec(&issues).unwrap();
        let key = Sha256::new()
            .chain_update(&status)
            .chain_update(&bytes)
            .finalize();
        if fingerprint.as_ref() != Some(&key) {
            let meta = header(&issues);
            for frame in [&meta, &bytes] {
                host.write_all(&(frame.len() as u32).to_be_bytes())
                    .and_then(|()| host.write_all(frame))
                    .map_err(disconnected)?;
            }
            if args.json {
                say!(
                    "{}",
                    json!({"command":"dev","ok":!bytes.is_empty(),"diagnostics":issues})
                );
            } else {
                if bytes.is_empty() {
                    warn_line!("本次更改未通过检查。修正并保存后会自动重试。");
                } else {
                    say!("已更新预览。继续编辑并保存，关闭窗口结束试读。");
                }
                for issue in issues {
                    issue.print();
                }
            }
            fingerprint = Some(key);
        }
        let start = Instant::now();
        loop {
            thread::sleep(Duration::from_millis(100));
            if let Some(exit) = child.try_wait().map_err(disconnected)? {
                if exit.success() {
                    return Ok(());
                }
                return Err(at.error(
                    "PREVIEW_EXIT",
                    format!("阅读器异常退出，请检查桌面环境。{exit}"),
                ));
            }
            if let Some(fd) = &fd {
                if !matches!(
                    rustix::io::read(fd, &mut [0u8; 4096][..]),
                    Err(rustix::io::Errno::AGAIN)
                ) {
                    thread::sleep(Duration::from_millis(100));
                    break;
                }
            } else if start.elapsed() >= Duration::from_secs(1) {
                break;
            }
        }
    }
}
