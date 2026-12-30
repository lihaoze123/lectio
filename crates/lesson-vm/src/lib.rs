//! One compiled lesson, one thread, one interpreter. The lesson sees no file,
//! network, clock or host object. It gets events and gives back a tree, and the
//! tree is checked before anybody draws it.
//!
//! This bounds mistakes and plain hostile scripts. It is not a second line of
//! defence against a bug in the interpreter itself, which shares our process.
use cpu_time::ThreadTime;
use rquickjs::{
    CatchResultExt, Context, Ctx, Function, Object, Runtime, Value,
    context::{EvalOptions, intrinsic},
};
use std::{
    cell::Cell,
    rc::Rc,
    sync::{
        Mutex,
        mpsc::{Receiver, RecvTimeoutError, Sender, channel},
    },
    thread,
    time::Duration,
};

mod tree;
pub use tree::{Node, Problem, Turn};

pub const MAX_PROGRAM: usize = 1024 * 1024;
pub const MAX_EVENT: usize = 64 * 1024;
pub const MAX_TURN: usize = 2 * 1024 * 1024;
const MEMORY: usize = 32 * 1024 * 1024;
const STACK: usize = 512 * 1024;
// Time the lesson itself computes. A busy computer keeps it waiting, and that is not its fault.
const START: Duration = Duration::from_millis(1000);
const CALL: Duration = Duration::from_millis(250);
// The interpreter stops itself. By the clock, whoever asked waits this much longer at most.
const GRACE: Duration = Duration::from_millis(2000);

pub struct Lesson {
    events: Sender<String>,
    turns: Receiver<Result<String, String>>,
    stopped: bool,
}

/// An interpreter that has read the SDK, and waits for its one lesson. To read it takes
/// longer than most lessons do, and it would keep the reader waiting at every question.
struct Ready {
    sdk: String,
    lesson: Lesson,
}
static NEXT: Mutex<Option<Ready>> = Mutex::new(None);

type Entry = (
    intrinsic::Eval,
    intrinsic::Json,
    intrinsic::MapSet,
    intrinsic::RegExpCompiler,
    intrinsic::RegExp,
    // Without it an async function leaks objects, and the interpreter aborts the
    // whole process over a leak when it is freed.
    intrinsic::Promise,
);

impl Lesson {
    /// Starts the lesson and gives back its first tree.
    pub fn open(sdk: String, program: String) -> Result<(Self, Turn), String> {
        if sdk.len() > MAX_PROGRAM || program.len() > MAX_PROGRAM {
            return Err("讲义程序太大".into());
        }
        let ready = NEXT
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take_if(|r| r.sdk == sdk);
        let mut lesson = match ready {
            Some(ready) => ready.lesson,
            None => Self::spawn(sdk)?,
        };
        lesson.events.send(program).map_err(|_| "无法启动讲义")?;
        // The SDK may still have to be read, and has as long for it.
        let first = lesson.wait(START * 2)?;
        Ok((lesson, first))
    }

    /// Makes an interpreter ready for the next lesson, unless there is one. It does not wait.
    /// No lesson ever gets one that another has run in.
    pub fn prepare(sdk: String) -> Result<(), String> {
        let mut next = NEXT.lock().unwrap_or_else(|e| e.into_inner());
        if next.as_ref().is_none_or(|r| r.sdk != sdk) {
            let lesson = Self::spawn(sdk.clone())?;
            *next = Some(Ready { sdk, lesson });
        }
        Ok(())
    }

    fn spawn(sdk: String) -> Result<Self, String> {
        let (events, inbox) = channel();
        let (outbox, turns) = channel();
        thread::Builder::new()
            .name("lesson".into())
            .stack_size(4 * STACK)
            .spawn(move || run(&sdk, &inbox, &outbox))
            .map_err(|e| e.to_string())?;
        Ok(Self {
            events,
            turns,
            stopped: false,
        })
    }

    /// An error ends the lesson. Whoever holds it has to open a new one.
    pub fn send(&mut self, event: String) -> Result<Turn, String> {
        if self.stopped {
            return Err("讲义已经停下".into());
        }
        if event.len() > MAX_EVENT {
            return Err("事件太大".into());
        }
        self.events.send(event).map_err(|_| "讲义已经停下")?;
        self.wait(CALL)
    }

    fn wait(&mut self, budget: Duration) -> Result<Turn, String> {
        let result = match self.turns.recv_timeout(budget + GRACE) {
            Ok(result) => result.and_then(|text| tree::check(&text)),
            Err(RecvTimeoutError::Timeout) => Err("运行时间太长，已经停下".into()),
            Err(RecvTimeoutError::Disconnected) => Err("讲义已经停下".into()),
        };
        self.stopped = result.is_err();
        result
    }
}

// The first message is the program, all others are events.
fn run(sdk: &str, inbox: &Receiver<String>, outbox: &Sender<Result<String, String>>) {
    let spent = Rc::new(Cell::new((ThreadTime::now(), START)));
    let late = Rc::new(Cell::new(false));
    let made = Runtime::new().and_then(|runtime| {
        runtime.set_memory_limit(MEMORY);
        runtime.set_max_stack_size(STACK);
        let (spent, late) = (spent.clone(), late.clone());
        runtime.set_interrupt_handler(Some(Box::new(move || {
            // Once late, always late: no catch block can carry on.
            let (since, budget) = spent.get();
            if since.elapsed() >= budget {
                late.set(true);
            }
            late.get()
        })));
        Context::custom::<Entry>(&runtime)
    });
    let Ok(context) = made else {
        let _ = outbox.send(Err("无法启动讲义".into()));
        return;
    };
    context.with(|ctx| {
        let explain = |message: String| {
            if late.get() {
                "运行时间太长，已经停下".into()
            } else {
                message
            }
        };
        let kit = load(&ctx, sdk);
        let Ok(program) = inbox.recv() else { return };
        if !late.get() {
            spent.set((ThreadTime::now(), START));
        }
        let turn = match kit.and_then(|kit| start(&ctx, &kit, &program)) {
            Ok(turn) => turn,
            Err(message) => {
                let _ = outbox.send(Err(explain(message)));
                return;
            }
        };
        let mut event = "{}".to_owned();
        loop {
            let result = answer(&ctx, &turn, event).map_err(explain);
            let end = result.is_err();
            if outbox.send(result).is_err() || end {
                return;
            }
            let Ok(next) = inbox.recv() else { return };
            event = next;
            spent.set((ThreadTime::now(), CALL));
        }
    });
}

fn load<'js>(ctx: &Ctx<'js>, sdk: &str) -> Result<Object<'js>, String> {
    let made = || -> rquickjs::Result<Object<'js>> {
        let mut named = EvalOptions::default();
        named.filename = Some("lectio".into());
        ctx.eval_with_options::<(), _>(sdk, named)?;
        let kit: Object = ctx.globals().get("__lectio")?;
        ctx.eval::<(), _>(
            "delete globalThis.__lectio; delete globalThis.eval; delete Math.random; delete globalThis.performance;",
        )?;
        Ok(kit)
    };
    made().catch(ctx).map_err(|e| e.to_string())
}

fn start<'js>(ctx: &Ctx<'js>, kit: &Object<'js>, program: &str) -> Result<Function<'js>, String> {
    let made = || -> rquickjs::Result<Function<'js>> {
        let lesson: Function = ctx.eval(format!(
            "(function (require, module, exports) {{{program}\n}})"
        ))?;
        kit.get::<_, Function>("start")?.call((lesson,))
    };
    made().catch(ctx).map_err(|e| e.to_string())
}

fn answer<'js>(ctx: &Ctx<'js>, turn: &Function<'js>, event: String) -> Result<String, String> {
    let made = || -> rquickjs::Result<Option<String>> {
        let mut out: Value = turn.call((ctx.json_parse(event)?,))?;
        // What an async handler still had to do belongs to the same event.
        let mut more = false;
        while ctx.execute_pending_job() {
            more = true;
        }
        if more {
            out = turn.call((Object::new(ctx.clone())?,))?;
        }
        ctx.json_stringify(out)?.map(|s| s.to_string()).transpose()
    };
    match made().catch(ctx) {
        Ok(Some(text)) if text.len() <= MAX_TURN => Ok(text),
        Ok(Some(_)) => Err("讲义画的内容太多".into()),
        Ok(None) => Err("讲义没有画出内容".into()),
        Err(e) => Err(e.to_string()),
    }
}
