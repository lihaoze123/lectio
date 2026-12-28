// Runs the lessons of an exported page. A lesson gets a worker inside a frame of
// its own. The frame has no origin, so it can reach neither this page nor
// anything stored here, and its policy lets nothing be loaded or sent.
// What comes back is only text. The app checks it before drawing.
const POLICY = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:";
const START = 5000; // The worker itself has to be made first.
const CALL = 1000;
const MAX_EVENT = 64 * 1024;
const MAX_TURN = 2 * 1024 * 1024;

// In the worker, before the lesson. Taking names away keeps a lesson to what the
// app's own sandbox has. The boundary is the frame, not this list.
function prelude() {
  const post = self.postMessage.bind(self);
  const later = self.setTimeout.bind(self);
  const text = JSON.stringify;
  const listen = self.addEventListener.bind(self);
  const kept = new Set(
    "globalThis Object Function Array String Number Boolean Symbol BigInt Error AggregateError EvalError RangeError ReferenceError SyntaxError TypeError URIError Math JSON Map Set WeakMap WeakSet RegExp Promise Proxy Reflect Infinity NaN undefined parseInt parseFloat isNaN isFinite decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape Iterator".split(" "),
  );
  delete Math.random;
  for (let o = globalThis; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
    for (const name of Object.getOwnPropertyNames(o)) if (name !== "constructor" && !kept.has(name)) try { delete o[name]; } catch {}
  return (kit, lesson) => {
    const run = kit.start(lesson);
    const turn = (event) =>
      later(() => {
        try {
          run(event);
          // What an async handler still had to do belongs to the same event.
          later(() => {
            try { post({ turn: text(run({})) }); } catch (error) { fail(error); }
          });
        } catch (error) { fail(error); }
      });
    const fail = (error) => post({ error: String(error?.message ?? error) });
    listen("message", (e) => turn(JSON.parse(e.data)));
    turn({});
  };
}
// In the frame. It passes one event in and one answer out.
function relay() {
  let worker;
  let waiting = true;
  const stop = (error) => {
    worker?.terminate();
    parent.postMessage({ error }, "*");
  };
  addEventListener("message", (e) => {
    if (e.source !== parent) return;
    if (worker) {
      waiting = true;
      return worker.postMessage(e.data.event);
    }
    worker = new Worker(URL.createObjectURL(new Blob([e.data.source], { type: "text/javascript" })));
    worker.onerror = (err) => stop(err.message || "讲义出错了");
    worker.onmessage = (m) => {
      // Nobody asked: the lesson is not speaking through the SDK.
      if (!waiting) return stop("讲义已经停下");
      waiting = false;
      parent.postMessage(m.data, "*");
    };
  });
  parent.postMessage({ ready: true }, "*");
}

const open = new Map();
let last = 0;

function start({ sdk, program }) {
  const id = ++last;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.display = "none";
  frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>(${relay})()</script>`;
  const lesson = { frame, wait: undefined };
  open.set(id, lesson);
  lesson.hear = (e) => {
    if (e.source !== frame.contentWindow) return;
    const { data } = e;
    if (data?.ready === true && !lesson.sent) {
      lesson.sent = true;
      const source = `const __run = (${prelude})();\n${sdk}\n;{ const kit = globalThis.__lectio; delete globalThis.__lectio; __run(kit, function (require, module, exports) {${program}\n}); }`;
      return frame.contentWindow.postMessage({ source }, "*");
    }
    if (typeof data?.turn === "string") settle(id, data.turn.length > MAX_TURN ? Error("讲义画的内容太多") : data.turn);
    else settle(id, Error(typeof data?.error === "string" ? data.error.slice(0, 300) : "讲义已经停下"));
  };
  addEventListener("message", lesson.hear);
  const first = answer(id, START);
  document.body.append(frame);
  return first.then((turn) => ({ id, turn }));
}
function answer(id, budget) {
  return new Promise((yes, no) => {
    const lesson = open.get(id);
    lesson.wait = { yes, no, timer: setTimeout(() => settle(id, Error("运行时间太长，已经停下")), budget) };
  });
}
function settle(id, result) {
  const lesson = open.get(id);
  const wait = lesson?.wait;
  if (!lesson) return;
  lesson.wait = undefined;
  clearTimeout(wait?.timer);
  // An answer nobody waits for ends the lesson too.
  if (!wait || result instanceof Error) close({ id });
  if (result instanceof Error) wait?.no(result);
  else wait?.yes(result);
}
function send({ id, event }) {
  const lesson = open.get(id);
  if (!lesson) throw Error("讲义已经停下");
  if (event.length > MAX_EVENT) throw Error("事件太大");
  if (lesson.wait) throw Error("讲义还没有答完");
  const turn = answer(id, CALL);
  lesson.frame.contentWindow.postMessage({ event }, "*");
  return turn;
}
// Taking the frame away ends its worker.
function close({ id }) {
  const lesson = open.get(id);
  if (!lesson) return;
  open.delete(id);
  clearTimeout(lesson.wait?.timer);
  removeEventListener("message", lesson.hear);
  lesson.frame.remove();
}
function download({ file }) {
  const text = document.getElementById("lectio-package").textContent.trim();
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
const functions = new Map([
  ["lesson.open", start],
  ["lesson.send", send],
  ["lesson.close", close],
  ["lesson.download", download],
]);
export function createHost() {
  const host = {
    async call(name, args) {
      const run = functions.get(name);
      if (!run) throw Error("没有 " + name);
      return (await run(args)) ?? null;
    },
  };
  // Only the preview for authors puts something here. See packages/compiler/preview.
  return globalThis.lectioPreview?.(host) ?? host;
}
