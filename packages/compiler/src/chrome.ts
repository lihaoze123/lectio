// A real Chrome (CHROME names another one) for the checks and for pictures of a lesson, driven over its own protocol.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type Size = { width?: number; height?: number; dark?: boolean; still?: boolean; within?: string };
// Windows behind others are slowed down otherwise, and several are open at once.
const awake = ["--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"];
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** `pictures`: the folder for screenshots, if any are wanted. */
export async function browser(pictures?: string) {
  const home = mkdtempSync(join(tmpdir(), "lectio-chrome-"));
  const chrome = spawn(process.env.CHROME ?? "google-chrome-stable", ["--headless=new", "--user-data-dir=" + home, "--remote-debugging-port=0", "--no-first-run", ...awake, "about:blank"], { stdio: "ignore" });
  let missing = false;
  chrome.on("error", () => (missing = true));
  // It picks a free port itself and writes down which.
  let port = "";
  let list: unknown[] | undefined;
  for (let i = 0; i < 150 && !list?.length && !missing; i++) {
    await wait(200);
    const chosen = join(home, "DevToolsActivePort");
    port ||= existsSync(chosen) ? readFileSync(chosen, "utf8").split("\n")[0] : "";
    if (!port) continue;
    list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined);
  }
  if (!list) {
    chrome.kill();
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    throw Error("截图要用 Chrome，没有找到或没有启动。装好 google-chrome-stable，或用环境变量 CHROME 写明在哪里");
  }

  const { webSocketDebuggerUrl } = (await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json())) as { webSocketDebuggerUrl: string };
  const desk = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r) => (desk.onopen = r));
  let asks = 0;
  const asking = new Map<number, (id: string) => void>();
  desk.onmessage = (m) => {
    const d = JSON.parse(m.data);
    asking.get(d.id)?.(d.result?.targetId);
  };

  // `within`: part of the address of the frame to work in, when it is not the page itself.
  async function open(address: string, { width = 1280, height = 860, dark = false, still = false, within }: Size = {}) {
    // In a window of its own: a page behind another one draws nothing.
    const id = await new Promise<string>((r) => {
      const n = ++asks;
      asking.set(n, r);
      desk.send(JSON.stringify({ id: n, method: "Target.createTarget", params: { url: "about:blank", newWindow: true } }));
    });
    const ws = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${id}`);
    await new Promise((r) => (ws.onopen = r));
    let n = 0;
    const calls = new Map<number, (result: any) => void>();
    const asked: string[] = [];
    const errors: string[] = [];
    let contexts: any[] = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) calls.get(d.id)!(d.result ?? d.error);
      else if (d.method === "Runtime.executionContextCreated") contexts.push(d.params.context);
      else if (d.method === "Runtime.executionContextDestroyed") contexts = contexts.filter((c) => c.id !== d.params.executionContextId);
      else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
      else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(d.params.entry.text);
      else if (d.method === "Network.requestWillBeSent" && !/^(file|blob|data|about):/.test(d.params.request.url)) asked.push(d.params.request.url);
    };
    const send = (method: string, params: object = {}) => new Promise<any>((r) => (calls.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
    const inside = async () => {
      const find = (tree: any): any => (tree.frame.url.includes(within) ? tree.frame.id : (tree.childFrames ?? []).map(find).find(Boolean));
      const frame = find((await send("Page.getFrameTree")).frameTree);
      return contexts.findLast((c) => c.auxData?.frameId === frame && c.auxData.isDefault)?.id;
    };
    const js = async (expression: string): Promise<any> => {
      const contextId = within && (await inside());
      if (within && !contextId) return undefined;
      return (await send("Runtime.evaluate", { expression, contextId, awaitPromise: true, returnByValue: true })).result?.value;
    };
    for (const d of ["Page", "Runtime", "Network", "Log"]) await send(d + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, ...(still ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [])] });
    await send("Page.navigate", { url: address });
    const until = async (words: string, ms = 10_000) => {
      for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (await js(`document.body?.innerText.replace(/\\s/g, "").includes(${JSON.stringify(words.replace(/\s/g, ""))})`)) return true;
      return false;
    };
    const press = async (label: string) => {
      // Where it is once it has held still for a moment. On a busy machine what lies above is still being laid out.
      const at = await js(`(async () => {
        const find = () => [...document.querySelectorAll("#app *")].filter((e) => (e.getAttribute("aria-label") ?? "") === ${JSON.stringify(label)} || (!e.childElementCount && e.textContent.trim() === ${JSON.stringify(label)})).filter((e) => e.getClientRects().length).at(-1);
        let last = "", held = 0, at;
        for (let i = 0; i < 100 && held < 3; i++) {
          const e = find();
          if (!e) return;
          if (!held) e.scrollIntoView({ block: "center" });
          const r = e.getBoundingClientRect();
          at = [r.x + r.width / 2, r.y + r.height / 2];
          held = at.join() === last ? held + 1 : 0;
          last = at.join();
          await new Promise((r) => setTimeout(r, 50));
        }
        return at;
      })()`);
      if (!at) return false;
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
      await wait(350);
      return true;
    };
    const shot = async (name: string) => pictures && writeFileSync(join(pictures, name + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    const key = async (name: string) => {
      for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: name, code: name, ...(name === "Enter" && { windowsVirtualKeyCode: 13, ...(type === "keyDown" && { text: "\r" }) }) });
    };
    return { send, js, until, press, key, shot, asked, errors, close: () => fetch(`http://127.0.0.1:${port}/json/close/${id}`) };
  }
  return {
    open,
    async close() {
      if (chrome.exitCode === null && chrome.signalCode === null) {
        const gone = new Promise((r) => chrome.once("exit", r));
        chrome.kill();
        await gone;
      }
      // Its helpers may still be putting things away.
      rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}
