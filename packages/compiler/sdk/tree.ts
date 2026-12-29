// Reads the tree back into what the app knows how to draw.
import type { El } from "./dom.ts";
import { arrowsOf, contents, madeParts, partsOf, type Node } from "./parts.ts";
import { film, type Scene, type Stage } from "./film.ts";
import { plot, type Data, type Kept } from "./chart.ts";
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
const isInline = (el: El) => el.nodeType === 3 || inline.includes(el.localName) || ["Link", "Tex", "Cite"].includes(own(el)?.kind ?? "");
const blank = (el: El) => el.nodeType === 3 && !el.data.trim();
// A line broken in the source is a space between words, and nothing between Chinese ones.
const joined = (text: string) => text.replace(/([^\x00-\u02ff]?)\s*\n\s*(?=([^\x00-\u02ff]?))/g, (_, a, b) => a + (a && b ? "" : " "));
export const words = (el: El): string => joined(el.nodeType === 3 ? el.data : el.childNodes.map(words).join(""));

const call = (id: string, run: unknown) => {
  calls.set(id, run as never);
  return { call: id };
};
type Links = { call: string }[] & { note?: boolean };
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
  if (p?.kind === "Tex") return "$" + p.tex + "$";
  if (p?.kind === "Cite") return "[" + p.n + "](#note=" + p.n + ")";
  if (el.localName === "strong") return "**" + inside() + "**";
  if (el.localName === "em") return "*" + inside() + "*";
  if (el.localName === "del") return "~~" + inside() + "~~";
  if (el.localName === "code") return "`" + words(el) + "`";
  if (el.localName === "br") return "  \n";
  if (el.localName === "a" && links.note) return "[" + inside() + "](<" + String(el.attrs.href).replace(/[<>\s]/g, encodeURIComponent) + ">)";
  if (el.localName === "a") say(at(el), "正文里不放外部链接。要注明出处，写成脚注 [^名字]。要跳到讲义的某一步，写 <Link onPress={…}>");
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
  if (!it) return void say(p.at, "<" + (p.kind ?? "Table") + "> 里要放一张表格" + (p.kind ? "，或者写 data" : ""));
  const columns = seek(it, "th").map((c, i) => ({ id: String(i + 1), name: words(c).trim(), ...(c.style.textAlign === "right" && { number: true }) }));
  const rows = seek(it, "tr")
    .map((r) => seek(r, "td").map((c) => words(c).trim()))
    .filter((cells) => cells.length)
    .map((cells, i) => ({ id: String(i + 1), cells }));
  for (const r of rows) if (r.cells.length !== columns.length) return void say(p.at, "第 " + r.id + " 行有 " + r.cells.length + " 格，表头有 " + columns.length + " 格");
  return { label: (p.label as string) ?? columns.map((c) => c.name).join("、"), use: p.use ?? "compare", columns, rows };
}
function chart(el: El, p: Record<string, unknown>) {
  const given = p.data as Record<string, unknown>[] | undefined;
  if (given && !(Array.isArray(given) && given.length && given.every((r) => r && typeof r === "object"))) return void say(p.at, "<Chart> 的 data 要写成一组对象，每个对象是一行，例如 [{ 页框数: 1, 缺页次数: 12 }]");
  const heads = given && Object.keys(given[0]);
  const made = given ? { columns: heads!.map((name) => ({ name })), rows: given.map((r) => ({ cells: heads!.map((name) => String(r[name] ?? "")) })) } : table(el, { ...p, use: "compare", kind: "Chart" });
  if (!made) return;
  const [x, ...columns] = made.columns.map((c) => c.name);
  const wrong = (message: string) => void say(p.at, message);
  if (!columns.length || columns.length > 4) return wrong("图里可以画 1 到 4 列数，第一列是横轴，现在有 " + columns.length + " 列");
  if (made.rows.length < 2) return wrong("图里至少要有两行");
  const names = made.rows.map((r) => r.cells[0]);
  if (names.some((n) => !n) || new Set(names).size < names.length) return wrong("第一列是横轴，每行都要写，也不能重复");
  if (columns.some((n) => !n) || new Set(columns).size < columns.length) return wrong("每列数都要有名字，也不能重复");
  const values = made.rows.map((r) => r.cells.slice(1).map((c) => (/^-?\d[\d,]*(\.\d+)?\s*\D*$/.test(c) ? parseFloat(c.replaceAll(",", "")) : NaN)));
  for (const [i, row] of values.entries()) {
    const s = row.findIndex(Number.isNaN);
    if (s >= 0) return wrong("“" + names[i] + "” 那一行的 " + columns[s] + " 要写数字，现在是 “" + made.rows[i].cells[s + 1] + "”");
  }
  const bar = p.type === "bar";
  const y = (p.y as string | undefined) ?? (columns.length === 1 ? columns[0] : undefined);
  const data: Data = { bar, x, y, series: columns, rows: made.rows.map((r, i) => ({ id: names[i], cells: r.cells })), values };
  const label =
    (bar ? "柱形图" : "折线图") + "，横轴是" + x + (y ? "，纵轴是" + y : "") + "。" + data.rows.map((r) => x + " " + r.id + "：" + columns.map((c, s) => (columns.length > 1 ? c + " " : "") + r.cells[s + 1]).join("，")).join("；");
  return { label, x, ...(y && { y }), series: columns, rows: data.rows, wide: plot(data, 480, p.kept as Kept), narrow: plot(data, 300, p.kept as Kept) };
}
const tag = (el: El): Tag => ({
  key: el.id,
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

// Plain paragraphs and lists, as one piece of text.
function said(els: El[], from: string | undefined, name: string) {
  const all = blocks(els);
  if (all.some((n) => n.type !== "Prose" || (n.props.calls as unknown[]).length)) say(from, "<" + name + "> 里只能写文字、列表和行内公式");
  return all.map((n) => (n.props.markdown as string) ?? "").join("\n\n");
}
function example(el: El, from: string | undefined) {
  const inside = el.childNodes.filter((c) => !blank(c));
  const cut = inside.findIndex((c) => c.localName === "ol");
  const [asks, does, gives] = [inside.slice(0, cut), inside[cut], inside.slice(cut + 1)];
  if (cut < 1 || !gives.length) return void say(from, "<Example> 里依次写题目、1. 2. 3. 编号的步骤和一句结果，中间空行");
  return { question: said(asks, from, "Example"), steps: does.childNodes.filter((c) => c.localName === "li").map((li) => said(li.childNodes, from, "Example")), result: said(gives, from, "Example") };
}

const spotsOf = (id: string, spots: object) => ({ ...spots, onPart: call(id + ".onPart", (spots as { onPart: unknown }).onPart) });
// Its children are the picture that stands there once the step is over. What is lit is said there.
function filmed(el: El, p: { scenes: Scene[]; now: number; stage: Stage; spots: (id: string) => object | undefined }): Node {
  const { beats, frames } = film(el.id, p.scenes, p.stage, blocks);
  const stands = beats.slice(0, p.now + 1).flatMap((b) => b.frames).at(-1)!;
  const lit = (node: Node): Node => {
    const own = contents.includes(node.type) ? p.spots(node.props.id) : undefined;
    const part = node.type === "Part" ? (p.spots("") as { lit: string[]; leads: string[]; onPart: (id: string) => void } | undefined) : undefined;
    const id = node.props.part as string;
    const props = own
      ? { ...node.props, spots: spotsOf(node.id + "", own) }
      : part
        ? { ...node.props, lit: part.lit.includes(id), ...(!node.props.onPress && part.leads.includes(id) && { onPress: call(node.id + ".onPress", () => part.onPart(id)) }) }
        : node.props;
    return { ...node, props: props as never, children: node.children.map(lit) };
  };
  return { id: el.id, type: "Film", props: { beats, frames } as never, children: frames[stands].map(lit) };
}
function host(el: El): Node | undefined {
  const { kind, at: from, lights, spots, ...rest } = own(el)!;
  if (kind === "Film") return filmed(el, own(el) as never);
  let props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(rest)) props[name] = typeof value === "function" ? call(el.id + "." + name, value) : name === "prints" ? (value as unknown[]).map((run, i) => call(el.id + ".prints." + i, run)) : value;
  let children: Node[] = [];
  if (spots) props.spots = spotsOf(el.id + "", spots as object);
  if (kind === "Table" || kind === "Drawing" || kind === "Chart") {
    const made = kind === "Chart" ? chart(el, { ...props, at: from }) : kind === "Table" ? table(el, { ...props, at: from }) : drawing(el, { ...props, at: from });
    if (!made) return;
    props = { id: props.id, ...made, ...(props.caption ? { caption: props.caption } : {}), ...(props.spots ? { spots: props.spots } : {}) };
  } else if (kind === "Pitfall") props = { markdown: said(el.childNodes, from, kind) };
  else if (kind === "Example") {
    const made = example(el, from);
    if (!made) return;
    props = made;
  } else if (kind === "Notes") {
    const links: Links = Object.assign([], { note: true });
    props = { items: el.childNodes.map((n) => n.childNodes.map((c) => mark(c, links)).join("").trim()) };
  } else if (kind === "Text") props.text = words(el).trim();
  else if (kind === "Button") props.label = words(el).trim();
  else if (kind === "Board") {
    // The first paragraph says what the board is for.
    const inside = el.childNodes.filter((c) => !blank(c));
    const first = inside[0]?.localName === "p" && inside[0].childNodes.every(isInline) ? inside[0] : undefined;
    if (first) props.label = words(first).trim();
    else say(from, "<Board> 开头要有一句说明，直接写成一段，放在 <Screen> 或别的组件里的不算");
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
  const keep = node.props.keep as string | undefined;
  if (keep !== undefined && !mine[keep]) say(from, "keep 里没有 id 为 “" + keep + "” 的内容，可用的有：" + list(Object.keys(mine)));
  const made = madeParts(node).map((p) => p.id);
  if (new Set(made).size < made.length) say(from, "这里有两个 <Part> 的 id 相同，指不清是哪一个");
  const all = [...made, ...Object.values(mine).flat()];
  for (const { at, highlight } of lights) {
    const asks: [string, string[], string[]][] = Array.isArray(highlight) ? [["这里", highlight, all]] : Object.entries(highlight).map(([id, parts]) => [id, parts, mine[id]]);
    for (const [where, parts, have] of asks)
      if (!have) say(at, "highlight 里没有 id 为 “" + where + "” 的内容，可用的有：" + list(Object.keys(mine)));
      else for (const part of parts) if (!have.includes(part)) say(at, (where === "这里" ? where : "“" + where + "” 里") + "没有 “" + part + "”，可用的有：" + list(have.filter((x) => !/^\d+$/.test(x) || made.includes(x))));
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
    else if (el.localName === "img") say(at(el), '图片单独占一段，写成 ![说明](文件名 "图注")。要在图上画框，把 <image href="文件名"> 放进 <Drawing>');
    else say(at(el), "不支持 <" + el.localName + ">。排版用 <Box>，文字用 <Text>，画图用 <Drawing>");
  }
  return out;
}
