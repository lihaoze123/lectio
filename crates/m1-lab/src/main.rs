//! Development experiment. Only exact audited fixtures may run. No UI or file APIs in the guest.
use rquickjs::{Context, Function, Runtime, Value, context::intrinsic};
use serde::Deserialize;
use serde_json::{Value as Json, json};
use std::{
    cell::Cell,
    rc::Rc,
    time::{Duration, Instant},
};

const FIFO: &str = include_str!("../../../examples/virtual-memory/widgets/fifo.js");
const OFFSET: &str = include_str!("../../../examples/virtual-memory/generators/offset.js");
const BUDGET: Duration = Duration::from_millis(100);
const MAX_BYTES: usize = 16 * 1024;

#[derive(Debug, PartialEq)]
enum Failure {
    Timeout,
    Exception,
    Limit,
    Invalid,
}

struct Guest {
    context: Context,
    deadline: Rc<Cell<Instant>>,
    interrupted: Rc<Cell<bool>>,
}

impl Guest {
    fn load(source: &str) -> Result<Self, Failure> {
        if source.len() > MAX_BYTES {
            return Err(Failure::Limit);
        }
        let runtime = Runtime::new().map_err(|_| Failure::Limit)?;
        runtime.set_memory_limit(4 * 1024 * 1024);
        runtime.set_max_stack_size(256 * 1024);
        let deadline = Rc::new(Cell::new(Instant::now() + BUDGET));
        let interrupted = Rc::new(Cell::new(false));
        let (timer, flag) = (deadline.clone(), interrupted.clone());
        runtime.set_interrupt_handler(Some(Box::new(move || {
            if Instant::now() >= timer.get() {
                flag.set(true)
            }
            flag.get()
        })));
        let context = Context::custom::<(intrinsic::Eval, intrinsic::Json)>(&runtime)
            .map_err(|_| Failure::Limit)?;
        let guest = Self {
            context,
            deadline,
            interrupted,
        };
        let result = guest.context.with(|ctx| -> rquickjs::Result<()> {
            ctx.eval::<(), _>("delete Math.random; delete globalThis.eval;")?;
            let entry: Function = ctx.eval(source)?;
            ctx.globals().set("__entry", entry)
        });
        guest.finish(result)?;
        Ok(guest)
    }

    fn finish<T>(&self, r: rquickjs::Result<T>) -> Result<T, Failure> {
        if self.interrupted.get() || Instant::now() >= self.deadline.get() {
            self.interrupted.set(true);
            return Err(Failure::Timeout);
        }
        r.map_err(|_| Failure::Exception)
    }

    fn call(&self, input: &Json) -> Result<Json, Failure> {
        if self.interrupted.get() {
            return Err(Failure::Timeout);
        }
        let bytes = serde_json::to_vec(input).map_err(|_| Failure::Invalid)?;
        if bytes.len() > MAX_BYTES {
            return Err(Failure::Limit);
        }
        self.deadline.set(Instant::now() + BUDGET);
        let result = self.context.with(|ctx| -> rquickjs::Result<_> {
            let entry: Function = ctx.globals().get("__entry")?;
            let output: Value = entry.call((ctx.json_parse(bytes)?,))?;
            ctx.json_stringify(output)?
                .map(|s| s.to_string())
                .transpose()
        });
        let text = self.finish(result)?.ok_or(Failure::Invalid)?;
        if text.len() > MAX_BYTES {
            return Err(Failure::Limit);
        }
        serde_json::from_str(&text).map_err(|_| Failure::Invalid)
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Question {
    prompt: String,
    #[serde(rename = "pageKiB")]
    page: u32,
    answer: u32,
}

fn generate(seed: u32, source: &str) -> Result<Json, Failure> {
    let input = json!({"seed":seed,"powers":[0,1,2,3,4]});
    // New VM for every generation, independent of the order of calls.
    let output = Guest::load(source)?.call(&input)?;
    let q: Question = serde_json::from_value(output.clone()).map_err(|_| Failure::Invalid)?;
    if ![1, 2, 4, 8, 16].contains(&q.page)
        || q.answer != q.page.ilog2() + 10
        || q.prompt != format!("按字节编址，{} KiB 页需要几位页内偏移？", q.page)
    {
        return Err(Failure::Invalid);
    }
    Ok(json!({"version":"offset-v1","input":input,"question":output}))
}

fn trace(vm: &Guest, pages: &[u8], capacity: usize) -> Result<Vec<Json>, Failure> {
    if pages.is_empty() || pages.len() > 32 || !matches!(capacity, 3 | 4) {
        return Err(Failure::Invalid);
    }
    let mut queue = std::collections::VecDeque::new();
    let mut misses = 0;
    let mut frames = Vec::new();
    for step in 0..=pages.len() {
        let outcome = if step == 0 {
            "ready"
        } else {
            let page = pages[step - 1];
            if queue.contains(&page) {
                "hit"
            } else {
                if queue.len() == capacity {
                    queue.pop_front();
                }
                queue.push_back(page);
                misses += 1;
                "fault"
            }
        };
        let frame = vm.call(&json!({"step":step,"capacity":capacity,"sequence":pages}))?;
        if frame != json!({"step":step,"queue":queue,"misses":misses,"outcome":outcome}) {
            return Err(Failure::Invalid);
        }
        frames.push(frame)
    }
    Ok(frames)
}

// An in-memory envelope for M1, not the distribution protocol.
// The allowlist is checked before either source is loaded. These data-only
// instances never link to the trusted NSH module registry.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Probe {
    sequence: Vec<u8>,
    widget: String,
    generator: String,
}

fn render(input: &[u8]) -> Result<Json, Failure> {
    if input.len() > MAX_BYTES {
        return Err(Failure::Limit);
    }
    let package: Probe = serde_json::from_slice(input).map_err(|_| Failure::Invalid)?;
    if package.widget != FIFO || package.generator != OFFSET {
        return Err(Failure::Invalid);
    }
    let small = Guest::load(&package.widget)?;
    let large = Guest::load(&package.widget)?;
    let three = trace(&small, &package.sequence, 3)?;
    drop(small);
    let four = trace(&large, &package.sequence, 4)?;
    let sample = generate(42, &package.generator)?;
    Ok(json!({ "three": three, "four": four, "sample": sample }))
}

fn main() -> Result<(), Failure> {
    use std::io::{self, Read};
    let mut input = Vec::new();
    io::stdin()
        .take(MAX_BYTES as u64 + 1)
        .read_to_end(&mut input)
        .map_err(|_| Failure::Invalid)?;
    println!("{}", render(&input)?);
    Ok(())
}

#[cfg(test)]
mod tests;
