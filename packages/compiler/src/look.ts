#!/usr/bin/env node
// Pictures of a lesson for whoever wrote it and cannot open a window: a model.
//   npx lectio-look clock.mdx [--board belady]
// The screen is the exported page in Chrome, the paper comes from crates/press.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { contents, madeParts, partsOf, walk, type Node } from "../sdk/parts.ts";
import { browser, wait } from "./chrome.ts";
import { buildLesson, buildSdk, SDK_VERSION, type Built, type Question } from "./lesson.ts";
import { hasShell, held, pageOf } from "./page.ts";
import { languageOf } from "./pack.ts";
import { missing, press } from "./tools.ts";
import { tryOut } from "./trial.ts";

const SCREENS = [
  { name: "desktop", say: "桌面", width: 1120, dark: false },
  { name: "phone", say: "手机", width: 390, dark: false },
  { name: "narrow", say: "窄手机，深色", width: 320, dark: true },
] as const;
type Screen = (typeof SCREENS)[number];
// What a model still reads without shrinking the picture.
const WIDE = 1560;
const TALL = 1200;
const GAP = 16;
// What a phone shows between the bars of its browser.
const PHONE = 700;
// What the paper is set in. The package does not bring it along: it is large.
const fonts = process.env.LECTIO_PRINT_FONTS;

type Tab = Awaited<ReturnType<Awaited<ReturnType<typeof browser>>["open"]>>;
type Box = { x: number; y: number; width: number; height: number };
type Tile = { say: string; width: number; height: number; png: string };
/** Something measured on a page. `board` and `label` lead to the line it was written in. */
type Odd = { board: string; label?: string; message: string };

// ------------------------------------------------------------ answers

/** What a reader would hand in who is right. Nothing when no one can judge it. */
function right(q: Question): string[] | undefined {
  if (q.use === "write" || q.use === "reveal") return undefined;
  if (q.path) {
    const out: string[] = [];
    for (let at = q.path[0]; at.right.length; at = q.path[at.to[0]]) out.push(at.right[0]);
    return out;
  }
  return q.blanks ? q.blanks.map((b) => b.answer) : [...(q.answer ?? [])];
}
/** One mistake, the one the author has words for if there is any. */
function wrong(q: Question, parts: string[]): string[] | undefined {
  const good = right(q);
  if (!good) return undefined;
  const noted = Object.keys(q.notes ?? {});
  if (q.path) {
    const at: number[] = [0];
    good.forEach((_, i) => at.push(q.path![at[i]].to[0]));
    const slip = good.findIndex((_, i) => q.path![at[i]].notes);
    if (slip >= 0) return [...good.slice(0, slip), Object.keys(q.path[at[slip]].notes!)[0], ...good.slice(slip + 1)];
    const other = parts.find((x) => !q.path![0].right.includes(x));
    return other ? [other, ...good.slice(1)] : undefined;
  }
  if (q.blanks) {
    const slip = noted[0] ?? (/^\d+$/.test(good[0]) ? String(Number(good[0]) + 1) : "？");
    // The words do not say which blank they are for. The nearest answer is a good guess.
    const far = good.map((x) => Math.abs(Number(x) - Number(slip)));
    const at = Math.max(0, far.indexOf(Math.min(...far)));
    return good.map((x, i) => (i === at ? slip : x));
  }
  if (q.use === "order" || q.use === "assemble") return good.length > 1 ? [...good.slice(1), good[0]] : undefined;
  if (q.pieces) {
    const other = good.findIndex((x) => x !== good[0]);
    return other < 0 ? undefined : good.map((x, i) => (i === 0 ? good[other] : i === other ? good[0] : x));
  }
  const other = noted[0] ?? (q.options?.map((o) => o.id) ?? q.among ?? parts).find((x) => !good.includes(x));
  return other ? (q.use === "mark" ? [...good.slice(1), other] : [other]) : good.length > 1 ? good.slice(1) : undefined;
}

// ------------------------------------------------------------ inside the page

// Runs in the page, so it can use nothing from out here.
function measure(root: string) {
  const all = <T extends Element = HTMLElement>(from: Element, what: string) => [...from.querySelectorAll<T>(what)];
  const by = (e: Element | null) => e?.closest("[data-testid]")?.getAttribute("data-testid") ?? "";
  const page = document.querySelector('[data-testid="' + root + '"]');
  if (!page) return [];
  const odd: { board: string; label?: string; message: string }[] = [];
  const say = (at: Element, message: string, label?: string) => {
    const board = by(at);
    if (!odd.some((o) => o.board === board && o.message === message)) odd.push({ board, ...(label && { label }), message });
  };
  // The letters themselves, not the line they stand on.
  const inks = (from: Element) => {
    const out: { text: string; at: Element; x: number; y: number; right: number; bottom: number }[] = [];
    const walker = document.createTreeWalker(from, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.parentElement!;
      const style = getComputedStyle(at);
      if (!n.textContent!.trim() || style.visibility === "hidden" || !at.checkVisibility({ opacityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        const half = (parseFloat(style.fontSize) * 0.72) / 2;
        const middle = r.y + r.height / 2;
        out.push({ text: n.textContent!.trim(), at, x: r.x, y: middle - half, right: r.right, bottom: middle + half });
      }
    }
    return out;
  };
  // A picture the author placed things in: each word has a place of its own there.
  for (const sheet of all(page, '[data-testid$="-sheet"]')) {
    const picture = sheet.parentElement!;
    const whole = picture.parentElement!;
    const label = whole.getAttribute("aria-label") ?? undefined;
    const room = picture.getBoundingClientRect();
    // One label may be made of several pieces.
    const words = [...picture.children].flatMap((at) => {
      const all = at === sheet ? [] : inks(at);
      if (!all.length) return [];
      return [{ text: at.textContent!.trim(), x: Math.min(...all.map((r) => r.x)), y: Math.min(...all.map((r) => r.y)), right: Math.max(...all.map((r) => r.right)), bottom: Math.max(...all.map((r) => r.bottom)) }];
    });
    words.forEach((a, i) => {
      if (a.x < room.x - 2 || a.right > room.right + 2 || a.y < room.y - 2 || a.bottom > room.bottom + 2) say(whole, "图里的 “" + a.text + "” 超出了图的边", label);
      for (const b of words.slice(i + 1)) {
        const [w, h] = [Math.min(a.right, b.right) - Math.max(a.x, b.x), Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y)];
        if (w > 1 && h > 1) say(whole, "图里的 “" + a.text + "” 和 “" + b.text + "” 压在一起", label);
      }
    });
  }
  // What sticks out cannot be reached, unless something around it scrolls.
  const slides = (e: Element | null): boolean => !!e && e !== page && (/auto|scroll/.test(getComputedStyle(e).overflowX) || slides(e.parentElement));
  for (const { at, text, x, right } of inks(page))
    if ((right > innerWidth + 1 || x < -1) && !slides(at)) say(at, "“" + text.slice(0, 20) + "” 伸出了屏幕");
  for (const e of all(page, '[data-testid$="-broken"]')) say(e, "讲义出错了：" + (e.querySelector('[data-testid$="-why"]') ?? e).textContent);
  return odd;
}
// A board that is worked with has to be seen whole. What it says on top may be scrolled away.
function high() {
  const by = (id: string) => document.querySelector('[data-testid="' + CSS.escape(id) + '"]');
  return [...document.querySelectorAll('[data-testid$="-task"]')].flatMap((task) => {
    const board = task.getAttribute("data-testid")!.slice(0, -5);
    const tray = by(board);
    if (!tray?.querySelector('[data-testid$="-next"], [role="radio"], [role="slider"], [data-testid*="-button-"]')) return [];
    const top = (by(board + "-lead") ?? task).getBoundingClientRect().bottom;
    const over = Math.round(tray.getBoundingClientRect().bottom - top - innerHeight);
    return over > 0 ? [{ board, over }] : [];
  });
}
// The tops and ends of what stands in one column, for cutting between two of them.
function blocks(root: string) {
  const page = document.querySelector('[data-testid="' + root + '"]')!;
  const scroll = document.querySelector('[data-testid="page-scroll"]')!;
  return { height: scroll.scrollHeight, ends: [...page.children].flatMap((e) => {
    const r = e.getBoundingClientRect();
    // A heading stays with what it is over.
    return r.height ? [[r.top, r.bottom, Number(!!e.querySelector('[role="heading"], h1, h2, h3'))]] : [];
  }) };
}
const run = <A extends unknown[], R>(tab: Tab, f: (...args: A) => R, ...args: A): Promise<Awaited<R>> => tab.js("(" + f + ")(" + args.map((a) => JSON.stringify(a)).join() + ")");
const seek = (id: string) => `document.querySelector('[data-testid=${JSON.stringify(id)}]')`;

// ------------------------------------------------------------ pictures

const SHUTTER = 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))';
async function clip(tab: Tab, box: Box) {
  await tab.js(SHUTTER);
  return (await tab.send("Page.captureScreenshot", { clip: { ...box, scale: 1 } })).data as string;
}
/** Puts tiles side by side and in rows, as many as one picture holds. */
async function sheets(tab: Tab, tiles: Tile[], save: (png: string) => void) {
  const head = 24;
  let rows: { tiles: Tile[]; width: number; height: number }[] = [];
  const flush = async () => {
    if (!rows.length) return;
    const width = Math.max(...rows.map((r) => r.width)) + GAP;
    const height = rows.reduce((sum, r) => sum + r.height + head + GAP, GAP);
    const text = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const body = rows.map((r) => `<div>${r.tiles.map((x) => `<figure style="width:${x.width}px"><figcaption>${text(x.say)}</figcaption><img src="data:image/png;base64,${x.png}" width="${x.width}" height="${x.height}"></figure>`).join("")}</div>`).join("");
    const html = `<style>body{margin:0;padding:${GAP}px 0 0 ${GAP}px;background:#999}div{display:flex;gap:${GAP}px;margin-bottom:${GAP}px}figure{margin:0}figcaption{font:14px/${head}px sans-serif;height:${head}px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#000}img{display:block}</style>${body}`;
    const { frameTree } = await tab.send("Page.getFrameTree");
    await tab.send("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
    await tab.send("Emulation.setDeviceMetricsOverride", { width: width + GAP, height, deviceScaleFactor: 1, mobile: false });
    await tab.js("Promise.all([...document.images].map((i) => i.decode())).then(() => true)");
    save(await clip(tab, { x: 0, y: 0, width: width, height }));
    rows = [];
  };
  for (const tile of tiles) {
    const row = rows.at(-1);
    if (row && row.width + GAP + tile.width <= WIDE) {
      row.tiles.push(tile);
      row.width += GAP + tile.width;
      row.height = Math.max(row.height, tile.height);
      continue;
    }
    if (row && rows.reduce((sum, r) => sum + r.height + head + GAP, 0) + tile.height > TALL * 1.25) await flush();
    rows.push({ tiles: [tile], width: tile.width + GAP, height: tile.height });
  }
  await flush();
}
/** Where to cut a long page: between two blocks, and through one only when it is too long itself. */
export function cuts(ends: number[][], from: number, to: number, most: number) {
  const out: number[][] = [];
  const good = ends.slice(1).flatMap(([top], i) => (ends[i][2] ? [] : [(top + ends[i][1]) / 2]));
  for (let at = from; at < to; ) {
    const end = to - at <= most ? to : (good.findLast((y) => y > at + most / 3 && y <= at + most) ?? at + most);
    out.push([at, end]);
    at = end;
  }
  return out;
}

// ------------------------------------------------------------ one screen

type Look = { made: Built; id: string; wrong: string[]; tabs: (at: string, screen: Screen) => Promise<Tab> };

async function ready(look: Look, tab: Tab) {
  for (let i = 0; i < 200; i++) {
    // The first tree is there, and the letters have their fonts.
    if (await tab.js(`!!${seek(look.id)}?.childElementCount && document.fonts.status === "loaded"`)) {
      await grow(tab);
      return;
    }
    await wait(50);
  }
  throw Error("网页没有打开。" + tab.errors.join("\n"));
}
// The window has the size asked for, and nothing on the page has moved for a few frames.
// A busy machine lays it out long after it is told to.
async function sized(tab: Tab, width: number, height: number) {
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await tab.js(`(async () => {
    let last = "", held = 0;
    for (const end = Date.now() + 5000; held < 3 && Date.now() < end; ) {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
      const now = innerWidth === ${width} && innerHeight === ${height} ? [...document.querySelectorAll("#app *")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }).join() : "";
      held = now && now === last ? held + 1 : 0;
      last = now;
    }
  })()`);
}
// The page scrolls inside itself. A window as tall as the page shows it whole.
async function grow(tab: Tab) {
  for (let i = 0, last = 0; i < 6; i++) {
    const height = Math.ceil(await tab.js(`${seek("page-scroll")}.scrollHeight`));
    if (height === last) return;
    last = height;
    const width = await tab.js("innerWidth");
    await sized(tab, width, height + (i ? 0 : 1));
  }
}
async function whole(look: Look, screen: Screen) {
  const tab = await look.tabs("plain", screen);
  await ready(look, tab);
  const odd = await run(tab, measure, look.id);
  const { height, ends } = await run(tab, blocks, look.id);
  // On a desk only the column with the text is worth looking at.
  const wide = Math.min(screen.width, 832);
  const tiles: Tile[] = [];
  for (const [top, end] of cuts(ends, 0, height, TALL)) {
    const box = { x: (screen.width - wide) / 2, y: top, width: wide, height: end - top };
    tiles.push({ say: "", width: wide, height: box.height, png: await clip(tab, box) });
  }
  tiles.forEach((x, i) => (x.say = screen.say + " " + (i + 1) + " / " + tiles.length));
  return { tab, tiles, odd };
}

/** The boards that are higher than a phone, after all that could be folded is folded. */
async function tooHigh(look: Look, boards: string[]): Promise<Odd[]> {
  const screen = SCREENS[1];
  // With everything answered nothing waits to be shown.
  const tab = await look.tabs("right", screen);
  await ready(look, tab);
  await sized(tab, screen.width, PHONE);
  const all = await run(tab, high);
  await tab.close();
  return all.filter((x) => boards.includes(x.board)).map(({ board, over }) => ({ board, message: "教具在手机上比一屏高 " + over + "，操作时看不全。拆成两个，或者少放一样" }));
}

/** Everything one board can show, or one question before and after it is answered. */
async function states(look: Look, screen: Screen, name: string) {
  const tiles: Tile[] = [];
  const odd: Odd[] = [];
  const gone = async (tab: Tab, say: string) => {
    await wait(80);
    await grow(tab);
    const box = await tab.js(`(() => { const e = ${seek(name)}; if (!e) return; const r = e.getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: r.y - 8, width: Math.min(innerWidth, r.width + 16), height: r.height + 16 }; })()`);
    if (!box) return false;
    for (const o of await run(tab, measure, look.id)) if (!odd.some((x) => x.message === o.message)) odd.push(o);
    tiles.push({ say, width: box.width, height: box.height, png: await clip(tab, box) });
    return true;
  };
  const question = look.made.manifest.questions.find((q) => q.name === name);
  const open = async (at: string) => {
    const tab = await look.tabs(at, screen);
    await ready(look, tab);
    return tab;
  };
  let tab = await open("plain");
  // Some come only once the questions before them are solved.
  if (!question && !(await tab.js(`!!${seek(name)}`))) {
    await tab.close();
    tab = await open("right");
  }
  const first = await tab.js(`document.querySelector('[data-testid^=${JSON.stringify(name + "-")}][data-testid$="-label"]')?.textContent`);
  if (!(await gone(tab, question ? "没做" : first ? "1. " + first : "一开始"))) {
    await tab.close();
    return { tiles, odd: [{ board: name, message: "“" + name + "” 打开时不在页面上，答对前面的题也没有出现，没有截到" }] };
  }
  if (question) {
    for (const [at, say] of [["wrong", "答错"], ["right", right(question) ? "答对" : "看答案"]] as const) {
      if (at === "wrong" && !look.wrong.includes(name)) continue;
      const tab = await open(at);
      await gone(tab, say);
      await tab.close();
    }
    await tab.close();
    return { tiles, odd };
  }
  const inside = (what: string) => tab.js(`[...${seek(name)}.querySelectorAll(${JSON.stringify(what)})].map((e) => ({ id: e.getAttribute("data-testid"), say: e.getAttribute("aria-label") ?? e.textContent, on: e.getAttribute("aria-checked") === "true", off: e.getAttribute("aria-disabled") === "true" || e.disabled === true }))`);
  const push = async (id: string) => {
    const [x, y] = await tab.js(`(() => { const r = ${seek(id)}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
  };
  const again = async () => {
    await tab.send("Page.reload");
    await wait(100);
    await ready(look, tab);
  };
  let fresh = true;
  const start = async () => {
    if (!fresh) await again();
    fresh = false;
  };
  const steps = (await inside('[data-testid$="-next"]')) as { id: string; off: boolean }[];
  for (const { id } of steps) {
    await start();
    for (let i = 2; i <= 60; i++) {
      if ((await inside('[data-testid$="-next"]')).find((s: { id: string }) => s.id === id)?.off !== false) break;
      await push(id);
      await wait(60);
      const text = await tab.js(`${seek(id.replace(/-next$/, "-label"))}?.textContent ?? ""`);
      await gone(tab, i + ". " + text);
    }
  }
  const options = (await inside('[role="radio"]')) as { id: string; say: string; on: boolean }[];
  if (options.length) await start();
  for (const { id, say, on } of options) {
    if (on) continue;
    await push(id);
    await gone(tab, "选“" + say + "”");
  }
  const sliders = await tab.js(`${seek(name)}.querySelectorAll('[role="slider"]').length`);
  for (let i = 0; i < sliders; i++) {
    await start();
    for (const key of ["Home", "End"]) {
      const thumb = `${seek(name)}.querySelectorAll('[role="slider"]')[${i}]`;
      await tab.js(`${thumb}.focus()`);
      await tab.key(key);
      await wait(60);
      const say = await tab.js(`${thumb}.getAttribute("aria-label")`);
      await tab.js("document.activeElement?.blur()");
      await gone(tab, "滑到" + (key === "Home" ? "最小" : "最大") + "：" + say);
    }
  }
  const buttons = (await inside(`[data-testid^="${name}-button-"]`)) as { id: string; say: string; off: boolean }[];
  for (const { id, say, off } of buttons) {
    if (off) continue;
    await start();
    await push(id);
    await gone(tab, "按一下“" + say + "”");
  }
  await tab.close();
  return { tiles, odd };
}

// ------------------------------------------------------------ paper

async function paper(made: Built, language: string, id: string, title: string, folder: string) {
  const { sdk: _, title: own, ...rest } = made.manifest;
  const text = (value: unknown) => JSON.stringify(value);
  const lesson = { number: "1.1", id, title: own ?? title, name: own ?? title, headed: own !== undefined, ...rest, drill: [] };
  const files = {
    "manifest.json": text({ format: "lectio-1", sdk: SDK_VERSION, id: "look", title: own ?? title, version: "0.0.0", authors: ["Lectio"], language, source: false }),
    "outline.json": text({ chapters: [{ title: own ?? title, lessons: [lesson] }], sets: [] }),
    ["lessons/" + id + ".js"]: made.program,
    ["handout/" + id + ".json"]: text(made.handout),
  };
  const pictures = Object.fromEntries(Object.entries(made.photos).map(([file, path]) => ["pictures/" + file, path]));
  return new Promise<string[]>((yes, no) => {
    const child = spawn(press, ["sheets", folder], { stdio: ["pipe", "pipe", "pipe"] });
    let [out, said] = ["", ""];
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (said += d));
    child.on("error", () => no(missing("打包程序", "lectio")));
    child.on("close", (code) => (code ? no(Error("打印版没有做出来：" + said.trim())) : yes(out.trim().split("\n"))));
    child.stdin.end(JSON.stringify({ files, notices: [], pictures }));
  });
}

// ------------------------------------------------------------ all of it

/** The line a picture or a board begins at. */
function lineOf(made: Built, { board, label }: Odd) {
  const seek = (words: string) => {
    for (const f of made.files) {
      const line = f.source.split("\n").findIndex((l) => l.includes(words));
      if (line >= 0) return { file: f.name, line: line + 1 };
    }
  };
  const own = board.replace(/-sheet$/, "");
  const parts = own.split("-");
  const names = parts.map((_, i) => parts.slice(0, parts.length - i).join("-"));
  const ids = parts.slice(1).map((_, i) => parts.slice(i + 1).join("-"));
  return (label && seek(label)) || ids.map((n) => seek('id="' + n + '"')).find(Boolean) || names.map((n) => seek('name="' + n + '"')).find(Boolean) || { file: made.files[0].name, line: 1 };
}

export async function look(path: string, only: string[] | undefined, say: (line: string) => void) {
  const file = resolve(path);
  const id = basename(file, ".mdx").replaceAll(".", "-");
  // A board may have the name of the lesson. No board can have this one.
  const page = "look:page";
  hasShell();
  const language = languageOf(file);
  const made = await buildLesson(file, language);
  const { questions } = made.manifest;
  // Which boards there are, and what can be touched in each question.
  const { trees } = await tryOut(await buildSdk(), made.trial.program, []);
  const boards: string[] = [];
  walk(trees[0], (n) => {
    if (n.type === "Board" || n.type === "Question") boards.push(n.props.name);
  });
  const wanted = only?.length ? only : only && boards;
  for (const name of wanted ?? []) if (!boards.includes(name) && !questions.some((q) => q.name === name)) throw Error("没有叫 “" + name + "” 的题板或题目。可用的有：" + boards.join("、"));

  const folder = mkdtempSync(join(tmpdir(), "lectio-look-"));
  const title = made.manifest.title ?? id;
  const pictures = Object.fromEntries(Object.entries(made.photos).map(([file, path]) => [file, held(file, path)]));
  const answers = {
    plain: {},
    right: Object.fromEntries(questions.map((q) => [q.name, right(q) ?? (q.use === "write" ? ["想到的写在这里"] : [])])),
    wrong: Object.fromEntries(questions.flatMap((q) => {
      const given = wrong(q, partsIn(trees[0], q.name));
      return given ? [[q.name, given]] : [];
    })),
  };
  const lesson = { program: made.program, questions, formulas: made.manifest.formulas, ...(made.manifest.pictures && { pictures: made.manifest.pictures }) };
  const at = (name: string) => join(folder, name + ".html");
  for (const [name, given] of Object.entries(answers))
    writeFileSync(at(name), pageOf({ title, authors: [], version: "", language, cut: true, chapters: [{ title, lessons: [{ number: "", id: page, title, headed: made.manifest.title !== undefined }] }], lessons: { [page]: lesson }, pictures, answers: given }));

  const chrome = await browser();
  const odd = new Map<string, { odd: Odd; on: Set<string> }>();
  const note = (all: Odd[], screen: Screen) => {
    for (const o of all) {
      const key = o.board + "\n" + o.message;
      if (!odd.has(key)) odd.set(key, { odd: o, on: new Set() });
      odd.get(key)!.on.add(String(screen.width));
    }
  };
  const save = (name: string) => {
    let n = 0;
    return (png: string) => {
      const to = join(folder, name + "-" + ++n + ".png");
      writeFileSync(to, Buffer.from(png, "base64"));
      return to;
    };
  };
  try {
    const it: Look = {
      made,
      id: page,
      wrong: Object.keys(answers.wrong),
      tabs: (name, screen) => chrome.open(pathToFileURL(at(name)).href, { width: screen.width, height: 900, dark: screen.dark, still: true }),
    };
    note(await tooHigh(it, wanted ?? boards), SCREENS[1]);
    if (wanted) {
      const seen: Awaited<ReturnType<typeof states>>[][] = [];
      const line = wanted.entries();
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          for (const [n, name] of line) seen[n] = await Promise.all(SCREENS.map((screen) => states(it, screen, name)));
        }),
      );
      for (const [n, name] of wanted.entries()) {
        seen[n].forEach((s, i) => note(s.odd, SCREENS[i]));
        const tab = await chrome.open("about:blank");
        for (const [i, screen] of SCREENS.entries()) {
          const keep = save(name + "-" + screen.name);
          await sheets(tab, seen[n][i].tiles, (png) => say(name + "，" + screen.say + "  " + keep(png)));
        }
        await tab.close();
      }
    } else {
      const [printed, ...seen] = await Promise.all([file.endsWith(".practice.mdx") || !fonts ? [] : paper(made, language, id, title, folder), ...SCREENS.map((screen) => whole(it, screen))]);
      for (const [i, screen] of SCREENS.entries()) {
        note(seen[i].odd, screen);
        const keep = save(screen.name);
        if (screen.name === "desktop") for (const tile of seen[i].tiles) say(screen.say + "  " + keep(tile.png));
        else await sheets(seen[i].tab, seen[i].tiles, (png) => say(screen.say + "  " + keep(png)));
      }
      for (const path of printed) say("打印  " + path);
      if (!fonts) say("打印  没有截。要看打印版，用 LECTIO_PRINT_FONTS 指明放着 Geist 和思源黑体的文件夹");
    }
  } finally {
    await chrome.close();
  }
  return [...odd.values()].map(({ odd, on }) => {
    const { file, line } = lineOf(made, odd);
    return file + ":" + line + ":1 " + odd.message + "（宽 " + [...on].join("、") + " 时）";
  });
}
/** What can be touched in a question. */
function partsIn(tree: Node[], name: string) {
  const out: string[] = [];
  walk(tree, (n) => {
    if (n.type !== "Question" || (n.props.name as string) !== name) return;
    const content = n.children.find((c) => contents.includes(c.type));
    out.push(...(content ? partsOf(content) : madeParts(n)).map((x) => x.id));
  });
  return out;
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { board: { type: "string", multiple: true }, boards: { type: "boolean" } } });
  const [file, ...more] = positionals;
  try {
    if (!file || more.length) throw Error("写明一份讲义：lectio-look clock.mdx\n  --board 名字  只看这块题板或这道题的每一种样子\n  --boards      每一块都看");
    const odd = await look(resolve(process.env.INIT_CWD ?? ".", file), values.boards ? [] : values.board, console.log);
    if (odd.length) {
      console.log("\n量出 " + odd.length + " 处要改：\n" + odd.join("\n"));
      process.exitCode = 1;
    }
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
