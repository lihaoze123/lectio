// A real Chrome (CHROME names another one) for the checks, driven over its own protocol.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** `pictures`: the folder for screenshots, if any are wanted. */
export async function browser(pictures) {
  const home = mkdtempSync(join(tmpdir(), "lectio-chrome-"));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(process.env.CHROME ?? "google-chrome-stable", ["--headless=new", "--user-data-dir=" + home, "--remote-debugging-port=" + port, "--no-first-run", "about:blank"], { stdio: "ignore" });
  let list;
  for (let i = 0; i < 60 && !list?.length; i++) {
    await wait(200);
    list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined);
  }
  if (!list) throw Error("Chrome 没有启动");

  // `within`: part of the address of the frame to work in, when it is not the page itself.
  async function open(address, { width = 1280, height = 860, dark = false, within } = {}) {
    const made = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json());
    const ws = new WebSocket(made.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let n = 0;
    const calls = new Map();
    const asked = [];
    const errors = [];
    let contexts = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) calls.get(d.id)(d.result ?? d.error);
      else if (d.method === "Runtime.executionContextCreated") contexts.push(d.params.context);
      else if (d.method === "Runtime.executionContextDestroyed") contexts = contexts.filter((c) => c.id !== d.params.executionContextId);
      else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
      else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(d.params.entry.text);
      else if (d.method === "Network.requestWillBeSent" && !/^(file|blob|data|about):/.test(d.params.request.url)) asked.push(d.params.request.url);
    };
    const send = (method, params = {}) => new Promise((r) => (calls.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
    const inside = async () => {
      const find = (tree) => (tree.frame.url.includes(within) ? tree.frame.id : (tree.childFrames ?? []).map(find).find(Boolean));
      const frame = find((await send("Page.getFrameTree")).frameTree);
      return contexts.findLast((c) => c.auxData?.frameId === frame && c.auxData.isDefault)?.id;
    };
    const js = async (expression) => {
      const contextId = within && (await inside());
      if (within && !contextId) return undefined;
      return (await send("Runtime.evaluate", { expression, contextId, awaitPromise: true, returnByValue: true })).result?.value;
    };
    for (const d of ["Page", "Runtime", "Network", "Log"]) await send(d + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: address });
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
    const key = async (name) => {
      for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: name, code: name, ...(name === "Enter" && { windowsVirtualKeyCode: 13, ...(type === "keyDown" && { text: "\r" }) }) });
    };
    return { send, js, until, press, key, shot, asked, errors, close: () => fetch(`http://127.0.0.1:${port}/json/close/${made.id}`) };
  }
  return {
    open,
    async close() {
      chrome.kill();
      await wait(500);
      rmSync(home, { recursive: true, force: true });
    },
  };
}
