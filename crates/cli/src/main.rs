use serde_json::json;
use std::{env, fs, process::ExitCode};

fn main() -> ExitCode {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let usage = "lectio inspect <manifest.json>";
    if args.len() == 1 && (args[0] == "--help" || args[0] == "-h") {
        println!("{usage}");
        return ExitCode::SUCCESS;
    }
    if args.len() != 2 || args[0] != "inspect" {
        eprintln!("{usage}");
        return ExitCode::from(2);
    }
    let result = fs::read_to_string(&args[1])
        .map_err(|e| ("READ_FAILED", e.to_string()))
        .and_then(|s| lectio_protocol::parse_manifest(&s).map_err(|e| ("INVALID_MANIFEST", e)));
    match result {
        Ok(m) => {
            println!("{}", json!(m));
            ExitCode::SUCCESS
        }
        Err((code, message)) => {
            eprintln!(
                "{}",
                json!({"code":code,"file":args[1].to_string_lossy(),"message":message})
            );
            ExitCode::FAILURE
        }
    }
}
