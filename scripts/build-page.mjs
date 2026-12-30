// Turns what `nsh package --target web` wrote into one html that needs no server.
// Four comments in it stand for the language, the title, the lessons and the package; see
// crates/press/src/page.rs. Usage: node build-page.mjs <package folder> <html>
import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, posix } from "node:path";

const [dir, to] = process.argv.slice(2);
const base = "https://lectio.invalid/";
const files = [];
const walk = (d) => readdirSync(join(dir, d)).forEach((f) => (statSync(join(dir, d, f)).isDirectory() ? walk(posix.join(d, f)) : files.push(posix.join(d, f))));
walk("");
const types = { js: "text/javascript", wasm: "application/wasm", svg: "image/svg+xml", woff2: "font/woff2" };
const swap = (text, from, into, where) => {
  if (!text.includes(from)) throw Error(where + " 和预期的不一样，换过 NSH 版本后要重新核对：" + from);
  return text.replace(from, () => into);
};
const pack = {};
for (const f of files) {
  if (/\.(br|gz|html|webmanifest|css|txt)$/.test(f) || /^nsh-(start|prefetch)/.test(f)) continue;
  const ext = f.split(".").pop();
  const from = base + f;
  let body = readFileSync(join(dir, f));
  if (ext === "js") {
    let text = body.toString();
    if (f.endsWith("/runtime.js")) {
      for (const name of ["bootstrap", "realm"]) text = swap(text, "new URL(`./" + name + ".js`,import.meta.url).href", `window.__imports[${JSON.stringify(new URL(name + ".js", from).href)}]`, f);
      // The app runs in a frame of its own where the browser allows that.
      text = swap(text, "u||a(h,{imports:j})", "x&&a(h,{imports:{...window.__imports,...j}})", f);
    }
    // A script has no address of its own once it is in this file.
    const whole = (m, a, q, s) => (files.includes(posix.join(posix.dirname(f), s)) ? a + q + new URL(s, from).href + q : m);
    text = text.replace(/(\bfrom ?|\bimport ?|\bimport\()(["'`])(\.\.?\/[^"'`]+)(?=\2)["'`]/g, whole).replaceAll("import.meta.url", JSON.stringify(from));
    body = Buffer.from(text);
  }
  pack[f] = [types[ext] ?? "application/octet-stream", (ext === "woff2" ? body : gzipSync(body, { level: 9 })).toString("base64")];
}
const read = (re) => readFileSync(join(dir, files.find((f) => re.test(f))), "utf8");
const app = JSON.parse(/id="nsh-app">(.*?)<\/script>/s.exec(read(/^index\.html$/))[1]);
let start = swap(read(/^nsh-start.*\.js$/), "new URL(path, document.baseURI).href", `new URL(path, "${base}").href`, "nsh-start");
start = swap(start, "const status = ", `for (const key in app.assets) app.assets[key] = window.__pictures[app.assets[key]] ?? app.assets[key];\nconst status = `, "nsh-start");
start = swap(start, '"Reload"', '(document.documentElement.lang.startsWith("zh") ? "重新打开" : "Reload")', "nsh-start");

const boot = `
(async () => {
  const chinese = document.documentElement.lang.startsWith("zh");
  const say = (text) => { document.getElementById("status").textContent = text; };
  try {
    if (!window.DecompressionStream || !HTMLScriptElement.supports?.("importmap")) return say(chinese ? "这个浏览器太旧了，请换新版的 Chrome、Edge、Safari 或 Firefox 打开。" : "This browser is too old. Open the page in a current Chrome, Edge, Safari or Firefox.");
    const pack = JSON.parse(document.getElementById("pack").textContent);
    const made = new Map();
    await Promise.all(Object.entries(pack).map(async ([name, [type, text]]) => {
      const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      const body = type === "font/woff2" ? bytes : await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      made.set("${base}" + name, new Blob([body], { type }));
    }));
    document.getElementById("pack").remove();
    // Only what is in this file can be fetched.
    window.fetch = async (input) => {
      const at = typeof input === "string" ? input : (input.url ?? String(input));
      const blob = made.get(at);
      if (!blob) throw new TypeError("not in this page: " + at);
      return new Response(blob, { headers: { "content-type": blob.type } });
    };
    const imports = {};
    for (const [at, blob] of made) if (blob.type === "text/javascript") imports[at] = URL.createObjectURL(blob);
    window.__imports = imports;
    // Pictures are shown by address, so they need one a browser can open.
    window.__pictures = Object.fromEntries([...made].filter(([, b]) => b.type === "image/svg+xml").map(([at, b]) => [at, URL.createObjectURL(b)]));
    const add = (type, text) => { const s = document.createElement("script"); s.type = type; s.textContent = text; document.head.append(s); };
    add("importmap", JSON.stringify({ imports }));
    add("module", document.getElementById("start").textContent);
  } catch (error) { say((chinese ? "打不开：" : "Couldn’t open this page: ") + error); }
})();`;
const policy = [
  "default-src 'none'",
  "script-src 'unsafe-inline' blob: 'wasm-unsafe-eval'",
  "style-src 'unsafe-inline'",
  "img-src blob: data:",
  "font-src blob: data:",
  "media-src blob: data:",
  "connect-src blob: data:",
  "worker-src blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
const safe = (s) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const html = `<!doctype html>
<html lang="<!--lectio:language-->">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title><!--lectio:title--></title>
<meta name="color-scheme" content="light dark">
<style>${read(/^nsh-page.*\.css$/)}
/* Nothing at first: most pages are there at once. */
.late{animation:late 0s .3s both}.late::after{content:"Opening"}:lang(zh) .late::after{content:"正在打开"}@keyframes late{from{visibility:hidden}}</style>
</head>
<body>
<div id="app"></div>
<div id="status" role="status" aria-live="polite"><p class="late"></p></div>
<noscript>需要打开 JavaScript 才能阅读。 JavaScript is needed to read this.</noscript>
<script type="application/json" id="nsh-params"><!--lectio:params--></script>
<script type="text/plain" id="lectio-package"><!--lectio:package--></script>
<script type="application/json" id="nsh-app">${safe(JSON.stringify(app))}</script>
<script type="text/plain" id="start">${safe(start)}</script>
<script type="text/plain" id="licenses">Lectio, Apache-2.0, https://github.com/lihaoze123/lectio

${safe(read(/LICENSES\.txt$/))}</script>
<script type="application/json" id="pack">${JSON.stringify(pack)}</script>
<script>${boot}</script>
</body>
</html>
`;
writeFileSync(to, html);
console.log(to + "，" + (html.length / 1e6).toFixed(1) + " MB");
