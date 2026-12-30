//! A course as a file of its own. A page and a PDF are made by `lectio`, which runs beside
//! the app: setting a PDF takes hundreds of megabytes, and all of it is given back at the end.
//! Phones do not have it, and only hand on the .lectio.
use crate::{keep, place};
use nsh_core::prelude::{blocking, module};
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Mutex, MutexGuard},
    thread,
    time::Duration,
};

/// The one under way.
static MAKING: Mutex<Option<Child>> = Mutex::new(None);
fn making() -> MutexGuard<'static, Option<Child>> {
    MAKING.lock().unwrap_or_else(|e| e.into_inner())
}

const LECTIO: &str = if cfg!(windows) {
    "lectio.exe"
} else {
    "lectio"
};

/// `lectio`, `page.html` and `fonts`, put together by scripts/build-print.sh.
fn kit() -> Option<PathBuf> {
    // A signed Mac app keeps nothing but programs beside its own.
    let beside = env::current_exe()
        .ok()?
        .parent()?
        .join(if cfg!(target_os = "macos") {
            "../Resources/print"
        } else {
            "print"
        });
    let own = cfg!(debug_assertions)
        .then(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../../target/print"));
    [Some(beside), own]
        .into_iter()
        .flatten()
        .find(|dir| dir.join(LECTIO).is_file() && dir.join("page.html").is_file())
}

/// Gone with whatever is in it when it is dropped.
struct Desk(PathBuf);
impl Desk {
    fn new() -> Result<Self, String> {
        let dir = env::temp_dir().join(format!("lectio-export-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir(&dir).map_err(|e| e.to_string())?;
        Ok(Self(dir))
    }
}
impl Drop for Desk {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Nothing when it was stopped.
fn make(kit: &Path, course: &[u8], to: &str) -> Result<Option<Vec<u8>>, String> {
    let desk = Desk::new()?;
    let (from, out) = (desk.0.join("course.lectio"), desk.0.join("out"));
    fs::write(&from, course).map_err(|e| e.to_string())?;
    let mut run = Command::new(kit.join(LECTIO));
    // Otherwise a black window comes up for as long as it runs.
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut run, 0x0800_0000);
    run.arg("export")
        .arg(&from)
        .args(["--to", to, "-o"])
        .arg(&out);
    run.env("LECTIO_PAGE", kit.join("page.html"));
    let fonts = kit.join("fonts");
    if fonts.is_dir() {
        run.env("LECTIO_PRINT_FONTS", fonts);
    }
    run.stdin(Stdio::null()).stdout(Stdio::null());
    {
        let mut now = making();
        if now.is_some() {
            return Err("already exporting".into());
        }
        *now = Some(run.spawn().map_err(|e| e.to_string())?);
    }
    loop {
        let mut now = making();
        // Taken away by `stop`.
        let Some(child) = now.as_mut() else {
            return Ok(None);
        };
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            *now = None;
            // Why, it has said itself, into the log.
            return match status.success() {
                true => fs::read(&out).map(Some).map_err(|e| e.to_string()),
                false => Err("lectio failed".into()),
            };
        }
        drop(now);
        thread::sleep(Duration::from_millis(20));
    }
}

fn export(from: &Path, id: &str, to: &str, place: &str) -> Result<&'static str, String> {
    let made = keep::file(from, id).and_then(|course| match to {
        "lectio" => Ok(Some(course)),
        _ => make(&kit().ok_or("no lectio")?, &course, to),
    });
    match made {
        Ok(Some(bytes)) => place::write(place, &bytes).map(|()| "done"),
        Ok(None) => Ok("stopped"),
        Err(e) => {
            eprintln!("导不出 {to}：{e}");
            Ok("unmade")
        }
    }
}

/// Courses that leave the app.
#[module]
pub struct Export;

#[module]
impl Export {
    /// Whether a page and a PDF can be made here.
    pub fn able() -> bool {
        kit().is_some()
    }
    /// Writes a course there as "lectio", "html" or "pdf", and says "done", "stopped", or
    /// "unmade" when the course itself is the trouble. It fails when the place is.
    pub async fn write(id: String, to: String, place: String) -> Result<String, String> {
        let from = keep::place(&id)?;
        blocking(move || export(&from, &id, &to, &place))
            .await
            .map_err(|e| e.to_string())?
            .map(Into::into)
    }
    /// Ends the one under way. Nothing is written then.
    pub fn stop() {
        if let Some(mut child) = making().take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    // One after another, as there is only one at a time.
    #[test]
    fn it_ends_well_or_badly_or_is_stopped() {
        let dir = env::temp_dir().join(format!("lectio-kit-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let play = |script: &str| {
            let path = dir.join("lectio");
            fs::write(&path, format!("#!/bin/sh\n{script}\n")).unwrap();
            fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        };
        play(r#"cp "$2" "$6"; printf "$4" >> "$6""#);
        assert_eq!(
            make(&dir, b"course ", "pdf").unwrap().unwrap(),
            b"course pdf"
        );
        play("exit 1");
        assert!(make(&dir, b"", "pdf").is_err());
        play("exec sleep 60");
        let waiting = thread::spawn({
            let dir = dir.clone();
            move || make(&dir, b"", "pdf")
        });
        while making().is_none() {
            thread::sleep(Duration::from_millis(5));
        }
        Export::stop();
        assert!(waiting.join().unwrap().unwrap().is_none());
        fs::remove_dir_all(&dir).unwrap();
    }
}
