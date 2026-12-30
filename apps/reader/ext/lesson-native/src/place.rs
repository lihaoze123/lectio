//! Files the reader puts somewhere of their own choice. On a computer the window of the system
//! gives a path. Android gives an address instead, which NSH has no way to ask for.
use nsh_core::prelude::{blocking, module};
use std::{
    fs,
    io::{self, Read, Write},
    path::Path,
};

/// Whole before it takes the place of what is there.
fn put(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut part = path.as_os_str().to_owned();
    part.push(format!(".{}.part", std::process::id()));
    let part = Path::new(&part);
    let done = fs::File::create_new(part).and_then(|mut file| {
        file.write_all(bytes)?;
        file.sync_all()?;
        fs::rename(part, path)
    });
    if done.is_err() {
        let _ = fs::remove_file(part);
    }
    done
}

pub(crate) fn write(place: &str, bytes: &[u8]) -> Result<(), String> {
    #[cfg(target_os = "android")]
    if place.starts_with("content:") {
        return android::write(place, bytes);
    }
    put(Path::new(place), bytes).map_err(|e| e.to_string())
}

/// Files outside the app, where the reader says.
#[module]
pub struct Place;

#[module]
impl Place {
    /// Android's window for a new file. It gives nothing when the reader went back.
    pub async fn ask(name: String) -> Result<Option<String>, String> {
        #[cfg(target_os = "android")]
        return android::ask(name).await;
        #[cfg(not(target_os = "android"))]
        Err(format!("这里不能这样存 {name}"))
    }
    /// A file the reader opened or dropped here. It gives nothing when it is over `most` bytes.
    pub async fn read(path: String, most: u32) -> Result<Option<Vec<u8>>, String> {
        blocking(move || {
            let mut bytes = Vec::new();
            let file = fs::File::open(path)?;
            file.take(u64::from(most) + 1).read_to_end(&mut bytes)?;
            Ok((bytes.len() <= most as usize).then_some(bytes))
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e: io::Error| e.to_string())
    }
    /// Writes a text there, in place of what it held.
    pub async fn write(place: String, text: String) -> Result<(), String> {
        blocking(move || write(&place, text.as_bytes()))
            .await
            .map_err(|e| e.to_string())?
    }
}

#[cfg(target_os = "android")]
mod android {
    use nsh::{
        activity::{ActivityError, ActivityResult, RESULT_OK, start_for_result},
        jni::{
            JNIEnv,
            errors::Result as Java,
            objects::{JObject, JString},
        },
        with_env,
    };
    use std::pin::Pin;

    type Answer = Pin<Box<dyn Future<Output = Result<ActivityResult, ActivityError>> + Send>>;
    const URI: &str = "()Landroid/net/Uri;";

    fn intent<'a>(env: &mut JNIEnv<'a>, name: &str) -> Java<JObject<'a>> {
        const TEXT: &str = "(Ljava/lang/String;)Landroid/content/Intent;";
        let action = env.new_string("android.intent.action.CREATE_DOCUMENT")?;
        let intent = env.new_object(
            "android/content/Intent",
            "(Ljava/lang/String;)V",
            &[(&action).into()],
        )?;
        let category = env.new_string("android.intent.category.OPENABLE")?;
        env.call_method(&intent, "addCategory", TEXT, &[(&category).into()])?;
        // No kind Android knows, so it leaves the ending of the name alone.
        let kind = env.new_string("application/octet-stream")?;
        env.call_method(&intent, "setType", TEXT, &[(&kind).into()])?;
        let (key, name) = (
            env.new_string("android.intent.extra.TITLE")?,
            env.new_string(name)?,
        );
        env.call_method(
            &intent,
            "putExtra",
            "(Ljava/lang/String;Ljava/lang/String;)Landroid/content/Intent;",
            &[(&key).into(), (&name).into()],
        )?;
        Ok(intent)
    }

    pub async fn ask(name: String) -> Result<Option<String>, String> {
        let asked = with_env(|env| {
            let intent = intent(env, &name)?;
            // It holds neither of the two, which its type does not say.
            let answer: Answer = Box::pin(start_for_result(env, &intent));
            Ok(answer)
        });
        let answer = asked
            .map_err(|e| e.to_string())?
            .await
            .map_err(|e| e.to_string())?;
        let Some(data) = answer.data.filter(|_| answer.code == RESULT_OK) else {
            return Ok(None);
        };
        with_env(|env| {
            let uri = env.call_method(&data, "getData", URI, &[])?.l()?;
            if uri.is_null() {
                return Ok(None);
            }
            let text = env
                .call_method(&uri, "toString", "()Ljava/lang/String;", &[])?
                .l()?;
            Ok(Some(env.get_string(&JString::from(text))?.into()))
        })
        .map_err(|e| e.to_string())
    }

    pub fn write(place: &str, bytes: &[u8]) -> Result<(), String> {
        with_env(|env| {
            // SAFETY: NSH sets it to the application, which is there as long as the process.
            let context =
                unsafe { JObject::from_raw(ndk_context::android_context().context().cast()) };
            let place = env.new_string(place)?;
            let uri = env
                .call_static_method(
                    "android/net/Uri",
                    "parse",
                    "(Ljava/lang/String;)Landroid/net/Uri;",
                    &[(&place).into()],
                )?
                .l()?;
            let resolver = env
                .call_method(
                    &context,
                    "getContentResolver",
                    "()Landroid/content/ContentResolver;",
                    &[],
                )?
                .l()?;
            // Also cut short, where a longer file stood.
            let mode = env.new_string("wt")?;
            let out = env
                .call_method(
                    &resolver,
                    "openOutputStream",
                    "(Landroid/net/Uri;Ljava/lang/String;)Ljava/io/OutputStream;",
                    &[(&uri).into(), (&mode).into()],
                )?
                .l()?;
            let bytes = env.byte_array_from_slice(bytes)?;
            let written = env.call_method(&out, "write", "([B)V", &[(&bytes).into()]);
            // Nothing more can be called while one of its errors stands.
            if written.is_err() {
                let _ = env.exception_clear();
            }
            env.call_method(&out, "close", "()V", &[])?;
            written.map(drop)
        })
        .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_replaced_whole_or_not_at_all() {
        let dir = std::env::temp_dir().join(format!("lectio-place-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("记录.lectio-backup");
        write(file.to_str().unwrap(), b"long one").unwrap();
        write(file.to_str().unwrap(), b"two").unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"two");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        // A folder of that name cannot be replaced, and nothing is left beside it.
        fs::create_dir(dir.join("held")).unwrap();
        fs::write(dir.join("held/x"), "").unwrap();
        assert!(write(dir.join("held").to_str().unwrap(), b"no").is_err());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
        assert!(write(dir.join("none/x").to_str().unwrap(), b"no").is_err());
        fs::remove_dir_all(&dir).unwrap();
    }
}
