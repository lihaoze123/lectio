// Reads the tree back into what the app knows how to draw.
import type { El } from "./dom.ts";
import { arrowsOf, contents, madeParts, partsOf, type Node } from "./parts.ts";
import { picture, type Tag } from "./svg.ts";

export type Problem = { message: string; at?: string };
export type Light = { at?: string; highlight: string[] | Record<string, string[]> };
export const calls = new Map<string, (...args: never[]) => void>();
export const problems: Problem[] = [];
export const say = (at: unknown, message: string) => {
  const from = typeof at === "string" ? at : undefined;
  if (!problems.some((p) => p.message === message && p.at === from)) problems.push({ message, ...(from && { at: from }) });
};
const list = (names: Iterable<string>) => [...names].join("、") || "（无）";

const own = (el: El) => (el.localName === "x-lectio" ? (el.attrs.p as { kind: string; at?: string; [name: string]: unknown }) : undefined);
const at = (el: El) => own(el)?.at ?? (el.attrs.__at as string | undefined);
const inline = ["strong", "em", "code", "a", "del", "br"];
const isInline = (el: El) => el.nodeType === 3 || inline.includes(el.localName) || own(el)?.kind === "Link";
const blank = (el: El) => el.nodeType === 3 && !el.data.trim();
// A line broken in the source is a space between words, and nothing between Chinese ones.
const joined = (text: string) => text.replace(/([^\x00-\u02ff]?)\s*\n\s*(?=([^\x00-\u02ff]?))/g, (_, a, b) => a + (a && b ? "" : " "));
export const words = (el: El): string => joined(el.nodeType === 3 ? el.data : el.childNodes.map(words).join(""));

const call = (id: string, run: unknown) => {
  calls.set(id, run as never);
  return { call: id };
};
type Links = { call: string }[];
const escape = (text: string) => text.replace(/[\\`*_[\]<>$#~|]/g, "\\$&");
function mark(el: El, links: Links): string {
  if (el.nodeType === 3) return escape(joined(el.data));
  const inside = () => el.childNodes.map((c) => mark(c, links)).join("");
  const p = own(el);
  if (p?.kind === "Link") {
    const link = call(el.id + ".onPress", p.onPress);
    links.push(link);
    return "[" + inside() + "](#call=" + link.call + ")";
  }
  if (el.localName === "strong") return "**" + inside() + "**";
  if (el.localName === "em") return "*" + inside() + "*";
  if (el.localName === "del") return "~~" + inside() + "~~";
  if (el.localName === "code") return "`" + words(el) + "`";
  if (el.localName === "br") return "  \n";
  if (el.localName === "a") say(at(el), "还不支持普通链接。要跳到讲义的某一步，写 <Link onPress={…}>");
  else say(at(el), "正文里不能放 <" + (p?.kind ?? el.localName) + ">");
  return inside();
}
function items(el: El, links: Links, indent: string): string {
  let n = Number(el.attrs.start ?? 1);
  return el.childNodes
    .filter((c) => c.localName === "li")
    .map((li) => {
      const text = (els: El[]) => els.map((c) => (c.localName === "p" ? c.childNodes.map((x) => mark(x, links)).join("") : ["ul", "ol"].includes(c.localName) ? "\n" + items(c, links, indent + "   ") : mark(c, links))).join("").trim();
      return indent + (el.localName === "ol" ? n++ + ". " : "- ") + text(li.childNodes);
    })
    .join("\n");
}

function table(el: El, p: Record<string, unknown>) {
  const find = (n: El): El | undefined => (n.localName === "table" ? n : n.childNodes.map(find).find(Boolean));
  const seek = (n: El, name: string): El[] => (n.localName === name ? [n] : n.childNodes.flatMap((c) => seek(c, name)));
  const it = find(el);
  if (!it) return void say(p.at, "<Table> 里要放一张表格");
  const columns = seek(it, "th").map((c, i) => ({ id: String(i + 1), name: words(c).trim(), ...(c.style.textAlign === "right" && { number: true }) }));
  const rows = seek(it, "tr")
    .map((r) => seek(r, "td").map((c) => words(c).trim()))
    .filter((cells) => cells.length)
    .map((cells, i) => ({ id: String(i + 1), cells }));
  for (const r of rows) if (r.cells.length !== columns.length) return void say(p.at, "第 " + r.id + " 行有 " + r.cells.length + " 格，表头有 " + columns.length + " 格");
  return { label: (p.label as string) ?? columns.map((c) => c.name).join("、"), use: p.use ?? "compare", columns, rows };
}
const tag = (el: El): Tag => ({
  name: el.localName,
  node: el,
  attrs: Object.fromEntries(
    [...Object.entries(el.attrs), ...Object.keys(el.style).map((k) => ["style", k])]
      .filter(([k]) => k !== "__at")
      .map(([k, v]) => [k === "viewBox" || k === "className" ? k : (k as string).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()), v]),
  ),
  children: el.childNodes.filter((c) => c.nodeType === 1).map(tag),
  text: el.childNodes.filter((c) => c.nodeType === 3).map((c) => c.data).join("").replace(/\s+/g, " ").trim(),
});
function drawing(el: El, p: Record<string, unknown>) {
  const inside = el.childNodes.filter((c) => !blank(c));
  if (inside.length !== 1 || inside[0].localName !== "svg") return void say(p.at, "<Drawing> 里要放一个 <svg>");
  return { label: p.label, ...picture(tag(inside[0]), (node, message) => say(at(node as El) ?? p.at, message)) };
}

function host(el: El): Node | undefined {
  const { kind, at: from, lights, spots, ...rest } = own(el)!;
  let props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(rest)) props[name] = typeof value === "function" ? call(el.id + "." + name, value) : name === "prints" ? (value as unknown[]).map((run, i) => call(el.id + ".prints." + i, run)) : value;
  let children: Node[] = [];
  if (spots) props.spots = { ...(spots as object), onPart: call(el.id + ".onPart", (spots as { onPart: unknown }).onPart) };
  if (kind === "Table" || kind === "Drawing") {
    const made = kind === "Table" ? table(el, { ...props, at: from }) : drawing(el, { ...props, at: from });
    if (!made) return;
    props = { id: props.id, ...made, ...(props.spots ? { spots: props.spots } : {}) };
  } else if (kind === "Text") props.text = words(el).trim();
  else if (kind === "Button") props.label = words(el).trim();
  else if (kind === "Board") {
    // The first paragraph says what the board is for.
    const inside = el.childNodes.filter((c) => !blank(c));
    const first = inside[0]?.localName === "p" && inside[0].childNodes.every(isInline) ? inside[0] : undefined;
    if (first) props.label = words(first).trim();
    else say(from, "<Board> 开头要有一句说明");
    children = blocks(inside.filter((c) => c !== first));
  } else children = blocks(el.childNodes);
  const node: Node = { id: el.id, type: kind, props: props as never, children };
  if (kind === "Board" || kind === "Question") board(node, from, (lights as Light[] | undefined) ?? []);
  return node;
}
// Names inside one board, once everything in it has been drawn.
function board(node: Node, from: string | undefined, lights: Light[]) {
  const mine: Record<string, string[]> = {};
  const see = (nodes: Node[]) => {
    for (const n of nodes) {
      if (contents.includes(n.type)) {
        const id = n.props.id as string;
        if (mine[id]) say(from, "这里有两份内容都叫 “" + id + "”，请各写一个 id");
        mine[id] = [...partsOf(n).map((p) => p.id), ...arrowsOf(n)];
      }
      see(n.children);
    }
  };
  see(node.children);
  const made = madeParts(node).map((p) => p.id);
  if (new Set(made).size < made.length) say(from, "这里有两个 <Part> 的 id 相同，指不清是哪一个");
  const all = [...made, ...Object.values(mine).flat()];
  for (const { at, highlight } of lights) {
    const asks: [string, string[], string[]][] = Array.isArray(highlight) ? [["这里", highlight, all]] : Object.entries(highlight).map(([id, parts]) => [id, parts, mine[id]]);
    for (const [where, parts, have] of asks)
      if (!have) say(at, "highlight 里没有 id 为 “" + where + "” 的内容，可用的有：" + list(Object.keys(mine)));
      else for (const part of parts) if (!have.includes(part)) say(at, where + "没有 “" + part + "”，可用的有：" + list(have.filter((x) => !/^\d+$/.test(x) || made.includes(x))));
  }
}

export function blocks(els: El[]): Node[] {
  const out: Node[] = [];
  const prose = (id: number, make: (links: Links) => string) => {
    const links: Links = [];
    const markdown = make(links).trim();
    if (markdown) out.push({ id, type: "Prose", props: { markdown, calls: links } as never, children: [] });
  };
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (blank(el)) continue;
    if (isInline(el)) {
      const run = [el];
      while (els[i + 1] && isInline(els[i + 1])) run.push(els[++i]);
      prose(el.id, (links) => run.map((x) => mark(x, links)).join(""));
    } else if (own(el)) {
      const node = host(el);
      if (node) out.push(node);
    } else if (el.localName === "p") {
      if (el.childNodes.every(isInline)) prose(el.id, (links) => el.childNodes.map((x) => mark(x, links)).join(""));
      else out.push(...blocks(el.childNodes));
    } else if (el.localName === "ul" || el.localName === "ol") prose(el.id, (links) => items(el, links, ""));
    else if (el.localName === "h1") out.push({ id: el.id, type: "Title", props: { text: words(el).trim() } as never, children: [] });
    else if (el.localName === "h2" || el.localName === "h3") out.push({ id: el.id, type: "Heading", props: { text: words(el).trim(), level: Number(el.localName[1]) } as never, children: [] });
    else say(at(el), "不支持 <" + el.localName + ">。排版用 <Box>，文字用 <Text>，画图用 <Drawing>");
  }
  return out;
}
