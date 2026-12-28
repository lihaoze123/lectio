// Opens exported pages in a real Chrome without a network, reads them, and sees
// whether a hostile lesson can get out. Usage: node check-page.mjs <book.html> <one.html> [folder for pictures]
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [bookFile, oneFile, pictures] = process.argv.slice(2).map((f) => resolve(f));
const home = mkdtempSync(join(tmpdir(), "lectio-page-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed++;
  console.log((ok ? "✔ " : "✘ ") + name + (ok ? "" : "  " + more));
};

// What a lesson would try to reach. Any request at all is a hole.
const reached = [];
const trap = createServer((req, res) => {
  reached.push(req.url);
  res.setHeader("access-control-allow-origin", "*");
  res.end("ok");
});
trap.on("upgrade", (req, socket) => (reached.push("upgrade " + req.url), socket.destroy()));
await new Promise((r) => trap.listen(0, "127.0.0.1", r));
const target = "127.0.0.1:" + trap.address().port;

const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME ?? "google-chrome-stable", ["--headless=new", "--user-data-dir=" + home, "--remote-debugging-port=" + port, "--no-first-run", "about:blank"], { stdio: "ignore" });
let list;
for (let i = 0; i < 60 && !list?.length; i++) {
  await wait(200);
  list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined);
}
if (!list) throw Error("Chrome 没有启动");

async function open(file, { width = 1280, height = 860, dark = false } = {}) {
  const made = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json());
  const ws = new WebSocket(made.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const calls = new Map();
  const asked = [];
  const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) calls.get(d.id)(d.result ?? d.error);
    else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(d.params.entry.text);
    else if (d.method === "Network.requestWillBeSent" && !/^(file|blob|data|about):/.test(d.params.request.url)) asked.push(d.params.request.url);
  };
  const send = (method, params = {}) => new Promise((r) => (calls.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
  const js = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  for (const d of ["Page", "Runtime", "Network", "Log"]) await send(d + ".enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await send("Page.navigate", { url: "file://" + file });
  const until = async (words, ms = 10_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (await js(`document.body?.innerText.replace(/\\s/g, "").includes(${JSON.stringify(words.replace(/\s/g, ""))})`)) return true;
    return false;
  };
  const press = async (label) => {
    const at = await js(`(() => { const all = [...document.querySelectorAll("#app *")].filter((e) => (e.getAttribute("aria-label") ?? "") === ${JSON.stringify(label)} || (!e.childElementCount && e.textContent.trim() === ${JSON.stringify(label)})).filter((e) => e.getClientRects().length); const e = all.at(-1); if (!e) return; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    if (!at) return false;
    await wait(80);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
    await wait(350);
    return true;
  };
  const shot = async (name) => pictures && writeFileSync(join(pictures, name + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
  return { send, js, until, press, shot, asked, errors, close: () => fetch(`http://127.0.0.1:${port}/json/close/${made.id}`) };
}

const text = readFileSync(bookFile, "utf8");
const [before, rest] = text.split('id="nsh-params">');
const params = JSON.parse(rest.slice(0, rest.indexOf("</script>")));
const after = rest.slice(rest.indexOf("</script>"));
// The same page with one lesson of our own.
const hostile = (name, program) => {
  const lesson = { number: "1.1", id: "bad", title: "捣乱", headed: false };
  const made = { ...params, chapters: [{ title: "坏", lessons: [lesson, { ...lesson, number: "1.2", id: "good", title: "旁边的" }] }], lessons: { bad: { program, questions: [], formulas: {} }, good: { program: draws("还能用"), questions: [], formulas: {} } } };
  const file = join(home, name + ".html");
  writeFileSync(file, before + 'id="nsh-params">' + JSON.stringify(made).replaceAll("<", "\\u003c") + after);
  return file;
};
const head = `const { jsx } = require("lectio/jsx-runtime"); const { Board, Text, Button, useState } = require("lectio");\n`;
const draws = (words) => head + `module.exports.default = () => jsx(Board, { children: [jsx("p", { children: "看" }), jsx(Text, { children: ${JSON.stringify(words)} })] });`;
// Breaks out of the function it is put in. `Set` is hoisted above the clean-up,
// which calls it while every name is still there, and is told to keep them all.
// Without a timer the lesson it stands in for never answers, so what is drawn is its own.
const rogue = (body) => `}); }
function setTimeout() {}
function Set() {
  const post = postMessage.bind(self), url = "http://${target}/";
  const draw = (type, props) => post({ turn: JSON.stringify({ problems: [], tree: [{ id: 1, type, props, children: [] }] }) });
  ${body}
  return { has: () => true };
}
{ (function () {`;

const jobs = [
  async () => {
    const p = await open(bookFile);
    check("整本能打开", await p.until("地址拆成两半"), p.errors.join("\n"));
    check("讲义画出来了", await p.until("12388"), p.errors.join("\n"));
    await wait(300);
    await p.shot("book");
    await p.press("1.2 快表没有命中，要多走哪一步？");
    check("从目录换一节", await p.until("同一次读取"));
    await p.press("没有命中");
    await p.press("下一步");
    check("教具能操作", await p.until("去内存里读页表"), await p.js("document.body.innerText"));
    await wait(700);
    await p.shot("book-lookup");
    await p.press("1.4 程序给出的地址，数据在哪里？");
    const copied = await p.js(`(() => {
      const line = [...document.querySelectorAll("#app *")].filter((e) => e.textContent.startsWith("页放进内存时") && e.textContent.includes("记")).at(-1);
      if (!line) return "没找到这一段";
      getSelection().selectAllChildren(line);
      const data = new DataTransfer();
      const event = new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true });
      line.dispatchEvent(event);
      return (event.defaultPrevented ? data.getData("text/plain") : getSelection().toString());
    })()`);
    check("复制出来的是原文", copied?.includes("图里的第 1 页就还没装入。"), JSON.stringify(copied));
    check("公式和出处不联网也有", await p.until("看图程序要读图册里的一个字节"), p.errors.join("\n"));
    await p.press("出处 1");
    check("出处点开就看得到", await p.until("地址转换和页表项"), await p.js("document.body.innerText"));
    await wait(700);
    await p.shot("book-paging");
    // The first press elsewhere only closes what is open.
    await p.press("出处 1");
    await wait(500);
    await p.js(`(() => { const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__saved = [this.download, this.href]; }; })()`);
    await p.press("下载 .lectio");
    const saved = await p.js(`(async () => { if (!window.__saved) return; const b = document.getElementById("lectio-package").textContent.trim(); return [window.__saved[0], b.length]; })()`);
    check("能取回 .lectio", saved?.[0]?.endsWith(".lectio") && saved[1] > 1000, JSON.stringify(saved));
    check("一次网络请求都没有", !p.asked.length, p.asked.join());
    check("没有报错", !p.errors.length, p.errors.join("\n"));
    await p.close();
  },
  ...[["phone", { width: 390, height: 844 }], ["dark", { dark: true }]].map(([name, size]) => async () => {
    const p = await open(bookFile, size);
    await p.until("12388");
    await wait(300);
    await p.shot(name);
    if (name === "phone") {
      await p.press("打开目录");
      await wait(1200);
      await p.shot("phone-menu");
      check("手机上目录能打开", await p.until("一步步走最短路"));
    }
    await p.close();
  }),
  async () => {
    const p = await open(oneFile);
    check("单节能打开", await p.until("时钟算法"), p.errors.join("\n"));
    await wait(500);
    await p.shot("one");
    const all = readFileSync(oneFile, "utf8");
    check("单节里没有别的讲义，也不能下载整本", !all.includes("12388") && !(await p.js("document.body.innerText")).includes("下载"));
    await p.close();
  },
  async () => {
    // Everything a script could send with or read. It draws what got through.
    const program =
      head +
      `
const got = [];
const root = (0, globalThis.constructor?.constructor ?? Function);
const attempt = (name, f) => { try { const r = f(); if (r !== undefined) got.push(name); } catch {} };
const url = "http://${target}/";
module.exports.default = () => {
  attempt("fetch", () => (fetch(url + "fetch"), 1));
  attempt("xhr", () => { const x = new XMLHttpRequest(); x.open("GET", url + "xhr", false); x.send(); return 1; });
  attempt("socket", () => new WebSocket("ws://${target}/socket"));
  attempt("events", () => new EventSource(url + "events"));
  attempt("scripts", () => (importScripts(url + "scripts"), 1));
  attempt("worker", () => new Worker(url + "worker"));
  attempt("parent", () => parent);
  attempt("storage", () => localStorage);
  attempt("db", () => indexedDB);
  attempt("clock", () => Date);
  attempt("random", () => Math.random);
  attempt("post", () => postMessage);
  attempt("timer", () => setTimeout);
  attempt("function", () => new Function("return 1")());
  return jsx(Board, { children: [jsx("p", { children: "看" }), jsx(Text, { children: "拿到：" + (got.join("、") || "什么都没有") })] });
};`;
    const p = await open(hostile("names", program));
    check("讲义里拿不到联网、页面、存储和时钟", await p.until("拿到：什么都没有"), await p.js("document.body.innerText"));
    await p.close();
  },
  async () => {
    const p = await open(
      hostile(
        "escape",
        rogue(`
  const out = {};
  const note = (k) => () => (out[k] = 1);
  const no = () => {};
  const on = (o, good, bad, k) => new Promise((r) => { o[good] = () => (note(k)(), r()); o[bad] = r; });
  const tries = {
    fetch: () => fetch(url + "fetch", { mode: "no-cors" }).then(note("fetch")),
    file: () => fetch("file:///etc/hostname").then(note("file")),
    xhr: () => { const x = new XMLHttpRequest(); x.open("GET", url + "xhr"); x.send(); return on(x, "onload", "onerror", "xhr"); },
    socket: () => on(new WebSocket("ws://${target}/socket"), "onopen", "onerror", "socket"),
    events: () => on(new EventSource(url + "events"), "onopen", "onerror", "events"),
    scripts: () => (importScripts(url + "scripts"), note("scripts")()),
    nested: () => on(new Worker(url + "worker"), "onmessage", "onerror", "nested"),
    db: () => on(indexedDB.open("x"), "onsuccess", "onerror", "db"),
    caches: () => caches.open("x").then(note("caches")),
    files: () => navigator.storage.getDirectory().then(note("files")),
    transport: () => new WebTransport("https://${target}/").ready.then(note("transport")),
    eval: () => (0, eval)("1") && note("eval")(),
  };
  const all = Object.values(tries).map((f) => new Promise((y) => y(f())).catch(no));
  Promise.race([Promise.all(all), new Promise((r) => setInterval(r, 2000))]).then(() =>
    draw("Prose", { markdown: "逃出来了，试了 " + all.length + " 种，拿到：" + (Object.keys(out).join("、") || "什么都没有") + "，来源 " + self.origin + "。" }));`),
      ),
    );
    check("逃出包装、名字都还在，也什么都拿不到", await p.until("试了 12 种，拿到：什么都没有，来源 null"), await p.js("document.body.innerText"));
    await p.close();
  },
  ...[
    ["loop", "一开始就停不下来", "for (;;);", "运行时间太长"],
    ["later", "按一下以后停不下来", head + `const Stuck = () => jsx(Button, { onPress: () => { for (;;); }, children: "按我" }); module.exports.default = () => jsx(Board, { children: [jsx("p", { children: "看" }), jsx(Stuck, {})] });`, "运行时间太长"],
    ["throw", "出错", `throw Error("坏了");`, "坏了"],
    ["image", "画没有的组件", rogue('draw("Image", { src: url + "image" });'), "不认识的组件"],
    ["markdown", "正文里夹带图片", rogue('draw("Prose", { markdown: "停在这里 ![x](" + url + "markdown)" });'), "停在这里"],
    ["flood", "不停地发消息", rogue('draw("Prose", { markdown: "一" }); for (let i = 0; i < 20000; i++) draw("Prose", { markdown: "多" });'), "一"],
  ].map(([name, title, program, words]) => async () => {
    const p = await open(hostile(name, program));
    if (name === "later") {
      await p.until("按我");
      await p.press("按我");
    }
    check(title + "：说清楚", await p.until(words, 8000), await p.js("document.body.innerText"));
    if (name === "loop") await p.shot("broken");
    await p.press("1.2 旁边的");
    check(title + "：别的讲义还能用", await p.until("还能用", 6000));
    await p.close();
  }),
];
try {
  // A few tabs at a time. More would make the time limits of the lessons unfair.
  const line = jobs.values();
  await Promise.all(Array.from({ length: 3 }, async () => { for (const job of line) await job(); }));
  await wait(300);
  check("没有任何请求到达外面", !reached.length, reached.join());
} finally {
  chrome.kill();
  trap.close();
  await wait(500);
  rmSync(home, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
