// Compiles a lesson written in standard MDX into a program and a manifest.
// The program draws the lesson inside the sandbox. The manifest holds what has to
// be known without running it, and the answers, which the program never gets.
import { SourceMap } from "node:module";
import { SourceMapGenerator } from "source-map";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";
import { compile } from "@mdx-js/mdx";
import { build, type Message, type Plugin } from "esbuild";
import gfm from "remark-gfm";
import math from "remark-math";
import { z } from "zod";
import { arrowsOf, contents, madeParts, partsOf, walk, type Node as Drawn } from "../sdk/parts.ts";
import { flow } from "./flow.ts";
import { typeset, type Plan } from "./formula.ts";
import { print, type Paper } from "./handout.ts";
import { named, photo } from "./photo.ts";
import { own } from "./tools.ts";
import { goAlong, tryOut } from "./trial.ts";

export const SDK_VERSION = "0.1";
export type Problem = { file: string; line: number; column: number; message: string };
export class LessonError extends Error {
  problems: Problem[];
  constructor(problems: Problem[]) {
    super(problems.map((p) => p.file + ":" + p.line + ":" + p.column + " " + p.message).join("\n"));
    this.problems = problems;
  }
}
export type Question = {
  name: string;
  use: "mark" | "pick" | "fill" | "reveal" | "write" | "order" | "sort" | "match" | "connect" | "assemble" | "walk";
  label: string;
  // The second-level heading it stands under. It says what the question is about.
  under?: string;
  // Said in words, not pointed at in the content. The parts are these ids.
  options?: { id: string; text: string }[];
  // Things to move, as they first lie: the slips of <Order> and <Sort>, the left side
  // of <Match> and <Connect>, the words of <Assemble>. `answer` then has the place of
  // each by its number, or for <Order> and <Assemble> the numbers of the slips in a row.
  pieces?: string[];
  // Where they go: the boxes of <Sort>, or the right side.
  places?: string[];
  heads?: [string, string];
  // Only one slip in each box.
  one?: boolean;
  // What stands before the line of <Assemble>, and every line that is right.
  lead?: string;
  ways?: string[][];
  // One step after another, from the first of these: what is right there, which of them
  // comes next, how the first right one is called, and what to say about a wrong one.
  // At the end nothing is right. Nothing is judged behind the first wrong step.
  path?: { right: string[]; to: number[]; name: string; notes?: Record<string, string> }[];
  among?: string[];
  answer?: string[];
  blanks?: { part: string; answer: string; code?: boolean }[];
  right?: string;
  wrong?: string;
  hint?: string;
  // By part. For a blank, by what was filled in.
  notes?: Record<string, string>;
};
/** One thing to learn. What a reader has done is kept by its id, so the title may change. */
export type Point = {
  id: string;
  title: string;
  goal?: string;
  aliases?: string;
  // The heading it is written under.
  under: string;
};
/** One paragraph, heading, table row or line of code, as it is found by its words. */
export type Passage = {
  text: string;
  // The heading of the first or second level it stands under, itself if it is one.
  under?: string;
  // The board it is on.
  board?: string;
};
export type Manifest = {
  sdk: string;
  title?: string;
  headings: { level: number; text: string }[];
  points: Point[];
  questions: Question[];
  // For search: the words of the page and of its walks. No question, nothing an
  // answer opens, nothing a program works out.
  text: Passage[];
  // Every formula, set already: $…$ in running text, $$…$$ on a line of its own.
  formulas: Record<string, Plan>;
  // Photos, by the name the program has for them: the file in the package.
  pictures?: Record<string, string>;
};
export type Built = { files: { name: string; source: string }[]; /** Where the photos of the manifest lie now. */ photos: Record<string, string>; program: string; manifest: Manifest; handout: Paper[]; notices: string[]; lines: Record<string, number>; trial: { program: string; map: string } };

type Position = { start: { line: number; column: number; offset?: number }; end: { line: number; column: number; offset?: number } };
type Tree = { type: string; [field: string]: unknown };
type Attribute = { type: string; name: string; value?: unknown; position?: Position };
type Node = {
  type: string;
  name?: string | null;
  value?: string;
  lang?: string | null;
  depth?: number;
  url?: string;
  alt?: string | null;
  title?: string | null;
  identifier?: string;
  label?: string | null;
  attributes?: Attribute[];
  children?: Node[];
  position?: Position;
  data?: { estree?: Tree };
};
type Ref = string | { row: string; column: string } | { position: number };
type Asked = Omit<Question, "among" | "answer" | "blanks" | "notes" | "path"> & {
  line: number;
  among?: Ref[];
  answer?: Ref[];
  blanks: { answer: string; hole: string; code?: boolean; line: number }[];
  notes: { ref: Ref; text: string; line: number }[];
  slots?: string[];
  // What is said when another rule would have gone that way.
  rules?: { text: string; line: number }[];
};

const word = z.string().regex(/^[A-Za-z][\w-]*$/, "名字要以字母开头，只含字母、数字、横线和下划线");
const ref = z.union([z.union([z.string(), z.number()]).transform(String), z.strictObject({ row: z.string(), column: z.string() }), z.strictObject({ position: z.int() })]);
const phrase = z.string("要写一段文字").trim().min(1, "不能空着").max(100, "太长，最多 100 字");
const extras = z.array(z.union([z.string().trim().min(1), z.number()]).transform(String), "要写成一组，例如 [\"页号\"]").min(1);
const refs = z.union([ref.transform((r) => [r]), z.array(ref).min(1)]);
export const shapes: Record<string, z.ZodObject> = {
  Point: z.strictObject({ id: word, title: phrase.optional(), goal: phrase.optional(), aliases: phrase.optional() }),
  Mark: z.strictObject({ name: word.optional(), among: refs.optional(), answer: refs }),
  Pick: z.strictObject({ name: word.optional(), among: refs.optional(), answer: ref.transform((r) => [r]) }),
  Fill: z.strictObject({ name: word.optional() }),
  Reveal: z.strictObject({ name: word.optional(), parts: refs }),
  Write: z.strictObject({ name: word.optional() }),
  Order: z.strictObject({ name: word.optional() }),
  Sort: z.strictObject({ name: word.optional(), one: z.literal(true).optional(), extra: extras.optional() }),
  Match: z.strictObject({ name: word.optional() }),
  Connect: z.strictObject({ name: word.optional() }),
  Assemble: z.strictObject({ name: word.optional(), extra: extras.optional() }),
  Walk: z.strictObject({ name: word }),
  Option: z.strictObject({ id: word }),
  Hint: z.strictObject({}),
  Right: z.strictObject({}),
  Wrong: z.strictObject({}),
  Feedback: z.strictObject({ for: ref }),
  Blank: z.strictObject({ for: z.string().optional(), answer: z.union([z.string().min(1), z.number()]).transform(String) }),
};
const moved = ["Order", "Sort", "Match", "Connect", "Assemble"];
const questions = ["Mark", "Pick", "Fill", "Reveal", "Write", "Walk", ...moved];
const inQuestion = [...questions, "Right", "Wrong", "Hint", "Feedback", "Blank"];

// Only values written out. An answer that has to be worked out cannot be checked here.
function still(n: Tree): unknown {
  if (n.type === "Literal" && !n.regex && !n.bigint) return n.value;
  if (n.type === "ArrayExpression") return (n.elements as (Tree | null)[]).map((e) => (e ? still(e) : bad()));
  if (n.type === "ObjectExpression")
    return Object.fromEntries(
      (n.properties as Tree[]).map((p) => {
        const key = p.key as { name?: string; value?: unknown };
        if (p.type !== "Property" || p.computed || p.method || p.shorthand || p.kind !== "init") bad();
        return [String(key.name ?? key.value), still(p.value as Tree)];
      }),
    );
  return bad();
}
const bad = (): never => {
  throw Error();
};
// The same every time the lesson is built or opened, and never the right order already.
function shuffled<T>(all: T[], seed: string): T[] {
  let state = [...seed].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) >>> 0;
  const next = (n: number) => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  const out = [...all];
  for (let tries = 0; tries < 20; tries++) {
    for (let i = out.length - 1; i > 0; i--) {
      const j = next(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.some((x, i) => x !== all[i])) break;
  }
  return out;
}
const isTag = (n: Node) => n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement";
const list = (names: Iterable<string>) => [...names].join("、") || "（无）";
function visit(value: unknown, see: (n: Tree) => void) {
  if (Array.isArray(value)) for (const v of value) visit(v, see);
  else if (value && typeof value === "object") {
    if (typeof (value as Tree).type === "string") see(value as Tree);
    for (const [k, v] of Object.entries(value)) if (k !== "position" && k !== "loc") visit(v, see);
  }
}

// The comment sign goes with the mark, so it follows the language.
const hash = ["python", "py", "sh", "bash", "yaml", "toml", "ruby", "r", "make"];
const bare = ["json", "text", "txt", ""];
const comment = (lang: string) =>
  hash.includes(lang) ? "#" : bare.includes(lang) ? "" : ["sql", "lua", "haskell"].includes(lang) ? "--" : ["asm", "lisp"].includes(lang) ? ";" : ["tex", "matlab"].includes(lang) ? "%" : "//";
// A blank travels as one private character, so the program never holds what goes there.
const hole = (n: number) => String.fromCharCode(0xe000 + n);

const inline = ["text", "inlineCode", "inlineMath", "footnoteReference", "strong", "emphasis", "delete", "link", "linkReference", "break", "image", "mdxTextExpression", "mdxJsxTextElement"];

/** What one lesson says before it is run: its questions, headings and text. */
class Reader {
  problems: Problem[] = [];
  asked: Asked[] = [];
  headings: Manifest["headings"] = [];
  points: (Point & { line: number })[] = [];
  text: Passage[] = [];
  formulas: { tex: string; inline: boolean; line: number }[] = [];
  private notes: Node[] = [];
  private cited: string[] = [];
  private source = "";
  private said = "";
  private board?: string;
  private holes = 0;
  file: string;
  private home: string;
  // The rules of a walk go into the trial only.
  private trial: boolean;
  constructor(path: string, trial: boolean) {
    this.file = basename(path);
    this.home = dirname(path);
    this.trial = trial;
  }
  say(node: unknown, message: string, down = 0) {
    const start = (node as Node | undefined)?.position?.start;
    this.problems.push({ file: this.file, line: (start?.line ?? 1) + down, column: down ? 1 : (start?.column ?? 1), message });
  }

  // The remark plugin.
  read = (tree: Node, file: unknown) => {
    this.source = String(file);
    const have = new Set<string>();
    const strangers: { node: Node; name: string }[] = [];
    visit(tree, (n) => {
      if (n.type === "ImportSpecifier" || n.type === "ImportDefaultSpecifier" || n.type === "ImportNamespaceSpecifier") have.add((n.local as { name: string }).name);
      if (n.type === "FunctionDeclaration" || n.type === "ClassDeclaration" || n.type === "VariableDeclarator") have.add((n.id as { name: string }).name);
      if (isTag(n as Node) && /^[A-Z]/.test(String(n.name))) strangers.push({ node: n as Node, name: String(n.name).split(".")[0] });
    });
    const missing = new Set(strangers.filter((s) => !have.has(s.name)).map((s) => s.name));
    for (const name of missing) this.say(strangers.find((s) => s.name === name)!.node, "没有引入 <" + name + ">，在开头写 import { " + name + ' } from "lectio"，或引入你自己的文件');
    this.notes = tree.children!.filter((n) => n.type === "footnoteDefinition");
    tree.children = tree.children!.filter((n) => n.type !== "footnoteDefinition");
    this.body(tree, false);
    this.close();
    for (const p of this.points)
      if (this.headings.filter((h) => h.level <= 2 && h.text === p.under).length > 1) this.problems.push({ file: this.file, line: p.line, column: 1, message: "有两个标题都叫 “" + p.under + "”，分不清题目属于哪一个" });
    this.sources(tree);
    tree.children!.unshift({
      type: "mdxjsEsm",
      value: "",
      data: { estree: { type: "Program", sourceType: "module", comments: [], body: [{ type: "ImportDeclaration", attributes: [], source: { type: "Literal", value: "lectio" }, specifiers: [{ type: "ImportNamespaceSpecifier", local: { type: "Identifier", name: "_lectio" } }] }] } },
    });
  };

  // Footnotes say where something comes from. They are numbered as they are met.
  private sources(tree: Node) {
    for (const n of this.notes) if (!this.cited.includes(n.identifier!)) this.say(n, "脚注 [^" + n.label + "] 没有用到，在正文里要注明的地方写 [^" + n.label + "]");
    const items = this.cited.flatMap((id) => {
      const n = this.notes.find((x) => x.identifier === id);
      if (!n) return [];
      const [first, ...rest] = n.children ?? [];
      if (first?.type !== "paragraph" || rest.length) this.say(n, "一条脚注写成一段");
      visit(n, (x) => {
        if (x.type === "link" && !/^https?:\/\//.test(String(x.url))) this.say(x, "脚注里的链接要以 http:// 或 https:// 开头");
        if (x.type === "footnoteReference") this.say(x, "脚注里不能再放脚注");
        if (x.type === "inlineMath") this.formula(x as Node, true);
      });
      visit(n, (x) => this.swap(x as Node));
      return [this.tag("Note", n, [], first?.children ?? [])];
    });
    if (items.length) tree.children!.push(this.tag("Notes", items[0], [], items));
  }
  // Inside a note, where nothing else reads the text.
  private swap(n: Node) {
    n.children = n.children?.map((c) => (c.type === "inlineMath" ? this.math(c) : c));
  }
  private math = (n: Node): Node => ({ ...this.tag("Tex", n, [this.attribute("tex", n.value!)]), type: "mdxJsxTextElement" });
  private formula(n: Node, inline: boolean) {
    if (inline && /[^\x00-\x7f]/.test(n.value!)) this.say(n, "行内公式里只能写数学符号，中文写在公式外面，或者让公式单独占一段");
    this.formulas.push({ tex: n.value!, inline, line: n.position!.start.line });
  }

  private passage(words: string) {
    const text = words.replace(/\s+/g, " ").trim();
    if (!/[\p{L}\p{N}]/u.test(text)) return;
    const under = this.headings.findLast((x) => x.level <= 2)?.text;
    this.text.push({ text, ...(under !== undefined && { under }), ...(this.board !== undefined && { board: this.board }) });
  }
  private close() {
    this.passage(this.said);
    this.said = "";
  }
  private body(parent: Node, inShow: boolean) {
    if (!parent.children) return;
    parent.children = parent.children.flatMap((n, i, all) => {
      if (isTag(n) && n.name === "Point") return this.point(n, parent.type === "root" ? all[i - 1] : undefined), [];
      if (inline.includes(n.type)) return this.piece(n, parent, inShow);
      this.close();
      const [only, ...rest] = n.type === "paragraph" ? n.children! : [];
      // $$…$$ on one line is meant as a formula of its own just as well.
      const alone = only?.type === "inlineMath" && !rest.length && this.source.startsWith("$$", only.position!.start.offset);
      if (n.type === "paragraph" && this.lone(n)) return this.photo(this.lone(n)!);
      const made = this.piece(alone ? { ...only, type: "math" } : n, parent, inShow);
      this.close();
      return made;
    });
  }
  private lone(n: Node) {
    const inside = n.children!.filter((c) => c.type !== "text" || c.value!.trim());
    return inside.length === 1 && inside[0].type === "image" ? inside[0] : undefined;
  }
  // ![what it shows](file "what stands under it")
  private photo(n: Node) {
    if (!n.alt?.trim()) this.say(n, '图片要写说明，读屏靠它：![说明](文件名 "图注")');
    const it = photo(this.home, decodeURI(n.url!));
    if ("error" in it) return this.say(n, it.error), [];
    if (n.title) this.passage(n.title);
    const number = (name: string, value: number) => this.worked(name, { type: "Literal", value });
    return this.tag("Photo", n, [this.attribute("src", decodeURI(n.url!)), this.attribute("alt", n.alt ?? ""), ...(n.title ? [this.attribute("caption", n.title)] : []), number("width", it.width), number("height", it.height)]);
  }
  private point(n: Node, over: Node | undefined) {
    const p = this.take<Omit<Point, "under">>(n, this.attrs(n));
    if (this.file.endsWith(".practice.mdx")) return this.say(n, "练习里不写 <Point>，写在讲义里");
    if (over?.type !== "heading" || over.depth! > 2) return this.say(n, "<Point> 要紧跟在 # 或 ## 标题下面");
    if (!p) return;
    if (this.points.some((x) => x.id === p.id)) this.say(n, "两个知识点都叫 “" + p.id + "”");
    const under = this.headings.at(-1)!.text;
    this.points.push({ ...p, title: p.title ?? under, under, line: n.position!.start.line });
  }
  private piece(n: Node, parent: Node, inShow: boolean): Node {
    if (n.type === "heading") {
      const text = this.plain(n);
      this.headings.push({ level: n.depth!, text });
      this.passage(text);
      return n;
    }
    if (n.type === "code") return this.fence(n, []);
    if (n.type === "table") return this.table(n, []);
    if (n.type === "math") {
      this.formula(n, false);
      return this.tag("Formula", n, [this.attribute("tex", n.value!)]);
    }
    if (n.type === "image") {
      this.say(n, "图片要单独占一段，前后空行");
      return n;
    }
    if (n.type === "inlineMath") {
      this.formula(n, true);
      this.said += /^[\w\s.,=+()-]+$/.test(n.value!) ? n.value : "…";
      return this.math(n);
    }
    if (n.type === "footnoteReference") {
      if (!this.cited.includes(n.identifier!)) this.cited.push(n.identifier!);
      return { ...this.tag("Cite", n, [this.attribute("n", String(this.cited.indexOf(n.identifier!) + 1))]), type: "mdxJsxTextElement" };
    }
    const lost = n.type === "text" && /\[\^([^\]\s]+)\]/.exec(n.value!);
    if (lost) this.say(n, "没有写脚注 [^" + lost[1] + "] 的内容，另起一段写 [^" + lost[1] + "]: 出处");
    // A line break in the source is a space only between words that need one.
    if (n.type === "text" || n.type === "inlineCode") this.said += n.value!.replace(/\s*\n\s*/g, (_, i: number, all: string) => (/[!-~]/.test(all[i - 1] ?? "") && /[!-~]/.test(all.slice(i).trimStart()[0] ?? "") ? " " : ""));
    if (n.type === "mdxTextExpression" && !n.value!.trim().startsWith("/*")) this.said += "…";
    if (isTag(n)) {
      if (questions.includes(n.name!)) {
        if (parent.type !== "root" && !inShow) this.say(n, "<" + n.name + "> 是一道题，不能放在 <" + (parent.name ?? parent.type) + "> 里");
        const kept = this.text.length;
        const made = this.question(n);
        this.text.length = kept;
        return made;
      }
      if (inQuestion.includes(n.name!)) this.say(n, "<" + n.name + "> 要放在题目里");
      if (["Code", "Diagram", "Table", "Chart"].includes(n.name!)) return this.wrapped(n, []);
      if (["Pitfall", "Example"].includes(n.name!) && parent.type !== "root" && !inShow) this.say(n, "<" + n.name + "> 直接写在正文里，不能放进 <" + (parent.name ?? parent.type) + ">");
    }
    const kept = [this.text.length, this.headings.length];
    const board = this.board;
    if (isTag(n) && n.name === "Board") this.board = n.attributes?.map((a) => a.name === "name" && a.value).find((v) => typeof v === "string") || undefined;
    this.body(n, isTag(n) && n.name === "Show" && (parent.type === "root" || inShow));
    this.board = board;
    if (isTag(n) && (n.name === "Handout" || n.name === "Show")) {
      this.close();
      // Words for paper only cannot be found on screen, nor what is not open yet.
      this.text.length = kept[0];
      if (n.name === "Handout") this.headings.length = kept[1];
    }
    return n;
  }

  private tag = (name: string, from: Node, attributes: Attribute[], children: Node[] = []): Node => ({ type: "mdxJsxFlowElement", name: "_lectio." + name, attributes, children, position: from.position });
  private attribute = (name: string, value: string): Attribute => ({ type: "mdxJsxAttribute", name, value });

  // `gaps` are the blanks of a question that lie in this content.
  private fence(n: Node, gaps: Asked["blanks"][number][] & { for?: string }[]): Node {
    if (n.lang === "mermaid") {
      const made = flow(n.value!, (line, message) => this.say(n, message, line));
      for (const x of made?.wide.nodes ?? []) this.passage(x.text + (x.note ? "，" + x.note : ""));
      return this.tag("Diagram", n, made ? [this.attribute("data", JSON.stringify(made))] : []);
    }
    const lang = n.lang ?? "";
    const sign = comment(lang);
    const names: string[] = [];
    const lines = n.value!.split("\n").map((raw, i) => {
      const kept = /^(.*?)\\(\[!mark [^\]]*\])\s*$/.exec(raw);
      if (kept) return { id: String(i + 1), text: kept[1] + kept[2] };
      const mark = /^(.*?)\s*\[!mark\s+([^\]]*?)\s*\]\s*$/.exec(raw);
      if (!mark) {
        if (raw.includes("[!mark")) this.say(n, "[!mark 名字] 要写在行尾", i + 1);
        return { id: String(i + 1), text: raw };
      }
      const name = mark[2];
      if (!/^[A-Za-z][\w.-]*$/.test(name)) this.say(n, "记号名 “" + name + "” 要以字母开头，只含字母、数字、点、横线和下划线", i + 1);
      if (names.includes(name)) this.say(n, "记号 “" + name + "” 重复了，相同的行要各起各的名字", i + 1);
      names.push(name);
      return { id: name, text: sign && mark[1].endsWith(sign) ? mark[1].slice(0, -sign.length).trimEnd() : mark[1] };
    });
    for (const gap of gaps as (Asked["blanks"][number] & { for: string; node: Node })[]) {
      const line = lines.find((l) => l.id === gap.for);
      if (!line) {
        this.say(gap.node, "找不到 “" + gap.for + "”，代码里可用的记号有：" + list(names));
        continue;
      }
      const times = line.text.split(gap.answer).length - 1;
      if (times !== 1) this.say(gap.node, times ? "“" + gap.answer + "” 在那一行出现了 " + times + " 次，不知道挖哪一个" : "那一行没有 “" + gap.answer + "”");
      line.text = line.text.replace(gap.answer, gap.hole);
      gap.code = true;
    }
    for (const l of lines) this.passage(l.text);
    return this.tag("Code", n, [this.attribute("data", JSON.stringify({ language: lang, lines }))]);
  }
  private table(n: Node, blanks: Asked["blanks"] | undefined) {
    let words = "";
    const cell = (c: Node) => {
      if (!c.children) return;
      c.children = c.children.map((x) => {
        if (isTag(x) && x.name === "Blank") {
          const gap = blanks && this.blank(x);
          if (!blanks) this.say(x, "<Blank> 要放在 <Fill> 里");
          else if (gap) blanks.push(gap);
          return { type: "text", value: gap?.hole ?? "", position: x.position };
        }
        if (x.type === "text" || x.type === "inlineCode") words += x.value!;
        cell(x);
        return x;
      });
    };
    for (const row of n.children ?? []) {
      const cells = (row.children ?? []).map((c) => {
        words = "";
        cell(c);
        return words.trim();
      });
      this.passage(cells.filter(Boolean).join(" · "));
    }
    return this.tag("Table", n, [], [n]);
  }
  // <Code id="load"> around a fence: the fence moves into the tag.
  private wrapped(n: Node, gaps: never[], blanks?: Asked["blanks"]): Node {
    const want = ["Table", "Chart"].includes(n.name!) ? "table" : "code";
    const inside = (n.children ?? []).filter((c) => c.type !== "text" || c.value!.trim());
    if (n.name === "Chart" && !inside.length && n.attributes?.some((a) => a.name === "data")) return n;
    if (inside.length !== 1 || inside[0].type !== want) {
      if (n.name === "Code" && inside.length && inside.every((c) => c.type === "mdxFlowExpression")) return n;
      this.say(n, "<" + n.name + "> 里要放一" + (want === "code" ? "个代码块" : "张表格"));
      return n;
    }
    if (n.name === "Diagram" && inside[0].lang !== "mermaid") this.say(n, "<Diagram> 里要放一个 ```mermaid 代码块");
    if (want === "table") return { ...n, children: this.table(inside[0], n.name === "Table" ? blanks : undefined).children };
    const made = this.fence(inside[0], gaps);
    return { ...n, attributes: [...n.attributes!, ...made.attributes!], children: [] };
  }

  private attrs(n: Node): Record<string, unknown> | undefined {
    const out: Record<string, unknown> = {};
    for (const a of n.attributes ?? []) {
      const where = a.position ? a : n;
      if (a.type !== "mdxJsxAttribute") return void this.say(where, "<" + n.name + "> 的属性要逐个写出来，不能用 {...}");
      const v = a.value as string | null | undefined | { data?: { estree?: { body: { expression: Tree }[] } } };
      if (v == null || typeof v === "string") out[a.name] = v ?? true;
      else
        try {
          out[a.name] = still(v.data!.estree!.body[0].expression);
        } catch {
          return void this.say(where, "<" + n.name + "> 的 " + a.name + " 要写死，不能用变量、函数和算式，否则没法提前核对");
        }
    }
    return out;
  }
  private take<T>(n: Node, given: Record<string, unknown> | undefined): T | undefined {
    if (!given) return;
    const result = shapes[n.name!].safeParse(given);
    if (result.success) return result.data as T;
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      this.say(
        n,
        "<" + n.name + "> " +
          (issue.code === "unrecognized_keys"
            ? "不认识属性 " + issue.keys.join("、")
            : path && given[String(issue.path[0])] === undefined
              ? "缺少属性 " + path
              : (path ? "的 " + path + " " : "") + (/[\u4e00-\u9fff]/.test(issue.message) ? issue.message : "写法不对，要写部位的名字、{ row, column } 或 { position }")),
      );
    }
  }
  private plain(n: Node): string {
    if (n.type === "text" || n.type === "inlineCode") return n.value!.replace(/\s*\n\s*/g, "");
    if (n.type.endsWith("Expression") || isTag(n)) this.say(n, "这里只能写文字");
    if (n.type === "image") this.say(n, "图片要单独占一段，前后空行");
    if (n.type === "inlineMath" || n.type === "footnoteReference") this.say(n, "标题和题目的文字里不能写" + (n.type === "inlineMath" ? "公式，简单的直接写成 2 × 4096 + 13" : "脚注"));
    return (n.children ?? []).map((c) => this.plain(c)).join("");
  }
  private words(n: Node) {
    const text = (n.children ?? []).map((c) => this.plain(c)).join("").trim();
    if (!text) this.say(n, "<" + n.name + "> 里没有文字");
    return text;
  }
  private blank(n: Node): (Asked["blanks"][number] & { for?: string; node: Node }) | undefined {
    const p = this.take<{ for?: string; answer: string }>(n, this.attrs(n));
    return p && { ...p, hole: hole(this.holes++), line: n.position!.start.line, node: n };
  }

  // The author writes how it should be. Here it is taken apart.
  private puzzle(n: Node, q: Asked, inside: Node[], extra: string[], one: boolean) {
    const wrong = (at: Node, message: string) => void this.say(at, message);
    const [body, ...rest] = inside;
    const want = { order: "一个 1. 2. 3. 编号的列表，按正确的顺序写", sort: "一个两层列表，外层是类名，里层是属于它的", match: "一张两列的表格，每行是一对", connect: "一张两列的表格，每行是一条连线", assemble: "一个列表，每项是一种正确的拼法，词块写成 `行内代码`" }[q.use as "order"];
    const table = q.use === "match" || q.use === "connect";
    if (rest.length || body?.type !== (table ? "table" : "list") || (!table && !!(body as { ordered?: boolean }).ordered !== (q.use === "order"))) return wrong(body ?? n, "<" + n.name + "> 里要写" + want);
    const said = (c: Node) => this.plain(c).trim();
    const same = (all: string[], what: string) => {
      const twice = all.find((x, i) => all.indexOf(x) < i);
      if (twice !== undefined) wrong(n, what + " “" + twice + "” 写了两遍，分不清哪个是哪个");
      const long = all.find((x) => x.length > 40);
      if (long) wrong(n, "“" + long.slice(0, 12) + "…” 太长，纸片上最多 40 字");
      if (all.some((x) => !x)) wrong(n, "有一处是空的");
    };
    const many = (all: unknown[], least: number, most: number, what: string) => {
      if (all.length < least || all.length > most) wrong(n, what + "要有 " + least + " 到 " + most + " 个，现在有 " + all.length + " 个");
    };
    const items = body.children ?? [];
    if (q.use === "order") {
      const right = items.map(said);
      same(right, "");
      many(right, 3, 8, "要排的");
      q.pieces = shuffled(right, q.name);
      q.slots = right.map((x) => String(q.pieces!.indexOf(x)));
    } else if (table) {
      const cells = items.map((row) => (row.children ?? []).map(said));
      if (cells.some((c) => c.length !== 2)) return wrong(body, "<" + n.name + "> 的表格要正好两列");
      const [heads, ...rows] = cells;
      if (rows.some(([a, b]) => !a && !b)) return wrong(body, "有一行是空的");
      if (q.use === "match" && rows.some(([a, b]) => !a || !b)) wrong(body, "<Match> 的每一行都要成对。有的没有对应，用 <Connect>");
      const [left, right] = [rows.map((x) => x[0]).filter(Boolean), rows.map((x) => x[1]).filter(Boolean)];
      same(left, "左边");
      same(right, "右边");
      many(left, 2, 5, "左边");
      many(right, 2, 5, "右边");
      q.heads = [heads[0], heads[1]];
      q.pieces = left;
      q.places = shuffled(right, q.name);
      q.slots = left.map((x) => String(q.places!.indexOf(rows.find((row) => row[0] === x)![1])).replace("-1", ""));
    } else if (q.use === "sort") {
      const boxes = items.map((li) => {
        const [name, inner, ...more] = li.children ?? [];
        if (!name || name.type !== "paragraph" || more.length || (inner && inner.type !== "list")) wrong(li, "<Sort> 的外层写类名，里层列出属于它的");
        return { name: name ? said(name) : "", all: (inner?.children ?? []).map(said) };
      });
      const all = [...boxes.flatMap((b) => b.all), ...extra];
      same(boxes.map((b) => b.name), "类名");
      same(all, "");
      many(boxes, 2, 4, "类");
      many(all, 2, 10, "要归类的");
      if (one && boxes.some((b) => b.all.length !== 1)) wrong(n, "写了 one，每一类里要正好有一个");
      if (one) q.one = true;
      q.places = boxes.map((b) => b.name);
      q.pieces = shuffled(all, q.name);
      q.slots = q.pieces.map((x) => String(boxes.findIndex((b) => b.all.includes(x))).replace("-1", ""));
    } else {
      const ways = items.map((li) => {
        const parts = li.children?.[0]?.children ?? [];
        const from = parts.findIndex((c) => c.type === "inlineCode");
        const lead = parts.slice(0, Math.max(0, from)).map((c) => this.plain(c)).join("").trim();
        const line = parts.slice(Math.max(0, from));
        if (from < 0 || line.some((c) => c.type !== "inlineCode" && !(c.type === "text" && !c.value!.trim()))) wrong(li, "<Assemble> 的每一项里，词块都写成 `行内代码`，前面可以有一句开头");
        return { lead, line: line.filter((c) => c.type === "inlineCode").map((c) => c.value!.trim()) };
      });
      const words = [...ways[0].line, ...extra];
      for (const w of ways) {
        const left = [...words];
        for (const x of w.line) {
          const at = left.indexOf(x);
          if (at < 0) wrong(n, "第一种拼法里没有 “" + x + "”，几种拼法要用同样的词块，多出来的写进 extra");
          else left.splice(at, 1);
        }
      }
      if (new Set(ways.map((w) => w.line.join("\n"))).size < ways.length) wrong(n, "有两种拼法一样");
      many(words, 2, 10, "词块");
      if (words.some((x) => x.length > 12)) wrong(n, "一个词块最多 12 个字");
      q.lead = ways[0].lead;
      q.ways = ways.map((w) => w.line);
      q.pieces = shuffled(words, q.name);
      const used = new Set<number>();
      q.slots = ways[0].line.map((x) => {
        const at = q.pieces!.findIndex((y, i) => y === x && !used.has(i));
        used.add(at);
        return String(at);
      });
    }
  }

  // A rule is a function of the author's. It is taken out of the tag and run while compiling.
  private rule(n: Node, name: string): Tree | undefined {
    const a = n.attributes?.find((x) => x.name === name);
    n.attributes = n.attributes?.filter((x) => x !== a);
    const made = (a?.value as { data?: { estree?: { body: { expression: Tree }[] } } } | null | undefined)?.data?.estree?.body[0]?.expression;
    if (!made) this.say(n, "<" + n.name + "> 的 " + name + " 要写一个函数，例如 " + name + "={fifo}。它收到已经走过的几步，返回下一步该点哪里");
    return made;
  }
  private worked = (name: string, expression: Tree): Attribute => ({
    type: "mdxJsxAttribute",
    name,
    value: { type: "mdxJsxAttributeValueExpression", value: "", data: { estree: { type: "Program", sourceType: "module", comments: [], body: [{ type: "ExpressionStatement", expression }] } } },
  });

  private question(n: Node): Node {
    const use = n.name!.toLowerCase() as Question["use"];
    const answer = use === "walk" ? this.rule(n, "answer") : undefined;
    const rules: Tree[] = [];
    const p = this.take<{ name?: string; among?: Ref[]; answer?: Ref[]; parts?: Ref[]; one?: true; extra?: string[] }>(n, this.attrs(n));
    let name = p?.name ?? "question";
    for (let i = 2; !p?.name && this.asked.some((a) => a.name === name); i++) name = "question-" + i;
    if (this.asked.some((a) => a.name === name)) this.say(n, "两道题都叫 “" + name + "”");
    const q: Asked = { name, use, label: "", line: n.position!.start.line, among: p?.among ?? p?.parts, answer: p?.answer, blanks: [], notes: [] };
    const under = this.headings.findLast((x) => x.level <= 2);
    if (under) q.under = under.text;
    const label: string[] = [];
    const inside: Node[] = [];
    const options: { id: string; text: string }[] = [];
    const gaps: (Asked["blanks"][number] & { for?: string; node: Node })[] = [];
    for (const c of n.children ?? []) {
      if (c.type === "text" && !c.value!.trim()) continue;
      const lone = c.type === "paragraph" && this.lone(c);
      if (lone) inside.push(...[this.photo(lone)].flat());
      else if (c.type === "paragraph" && !inside.length) label.push(this.words(c));
      else if (c.type === "text" && !inside.length) label.push(this.plain(c).trim());
      else if (c.name === "Right" || c.name === "Wrong") {
        const key = c.name === "Right" ? "right" : "wrong";
        if ((use === "reveal" || use === "write") && key === "wrong") this.say(c, "<" + n.name + "> 不判对错，不能写 <Wrong>");
        if (q[key]) this.say(c, "<" + c.name + "> 写了两遍");
        this.take(c, this.attrs(c));
        q[key] = this.words(c);
      } else if (c.name === "Hint") {
        if (use === "reveal" || use === "write") this.say(c, "<" + n.name + "> 不判对错，不用写 <Hint>");
        if (q.hint) this.say(c, "<Hint> 写了两遍");
        this.take(c, this.attrs(c));
        q.hint = this.words(c);
      } else if (c.name === "Option") {
        const o = this.take<{ id: string }>(c, this.attrs(c));
        if (use !== "pick") this.say(c, "<Option> 只能放在 <Pick> 里");
        if (o && options.some((x) => x.id === o.id)) this.say(c, "两个选项都叫 “" + o.id + "”");
        if (o) options.push({ id: o.id, text: this.words(c) });
      } else if (c.name === "Feedback" && use === "walk") {
        const rule = this.rule(c, "for");
        if (rule) rules.push(rule);
        (q.rules ??= []).push({ text: this.words(c), line: c.position!.start.line });
      } else if (c.name === "Feedback") {
        const f = this.take<{ for: Ref }>(c, this.attrs(c));
        if (use === "reveal" || use === "write") this.say(c, "<" + n.name + "> 不判对错，不能写 <Feedback>");
        else if (moved.includes(n.name!)) this.say(c, "<" + n.name + "> 不能写 <Feedback>，要提醒的话写进 <Wrong>");
        if (f) q.notes.push({ ref: f.for, text: this.words(c), line: c.position!.start.line });
      } else if (c.name === "Blank") {
        const gap = this.blank(c);
        if (gap && !gap.for) this.say(c, "<Blank> 单独写时要写明是代码的哪一行，用 for");
        else if (gap) gaps.push(gap);
      } else inside.push(c);
    }
    q.label = label.join("");
    if (!q.label) this.say(n, "<" + n.name + "> 开头要有题干");
    if (moved.includes(n.name!)) {
      this.puzzle(n, q, inside, p?.extra ?? [], !!p?.one);
      this.asked.push(q);
      return this.tag("Question", n, [this.attribute("name", name)]);
    }
    if (options.length) q.options = options;
    if (options.length === 1) this.say(n, "至少要有两个 <Option>");
    if (options.length && q.among) this.say(n, "写了 <Option> 就不用写 among");
    if (use === "write" && !q.right) this.say(n, "<Write> 要有 <Right>，写一段参考说法");
    // Words to choose from, or to write, can do without a picture.
    if (inside.length !== 1 && !(!inside.length && (options.length || use === "write"))) this.say(n, inside.length ? "一道题只能问一份内容" : "<" + n.name + "> 里没有要问的内容");
    const fill = use === "fill";
    const children = inside.map((c) => {
      const mine = gaps as never[];
      if (c.type === "code") return this.fence(c, mine);
      if (c.type === "table") return this.table(c, fill ? q.blanks : undefined);
      if (["Code", "Diagram", "Table", "Chart"].includes(c.name ?? "")) return this.wrapped(c, mine, fill ? q.blanks : undefined);
      if (isTag(c)) for (const a of c.attributes ?? []) this.inlineBlanks(a, fill ? q.blanks : undefined);
      else this.say(c, "题目里不支持这种写法（" + c.type + "）");
      return c;
    });
    q.blanks.push(...gaps);
    if (fill && !q.blanks.length) this.say(n, "<Fill> 里没有 <Blank>");
    if (!fill && gaps.length) this.say(gaps[0].node, "<Blank> 要放在 <Fill> 里");
    this.asked.push(q);
    const kept = this.trial && answer ? [this.worked("answer", answer), this.worked("others", { type: "ArrayExpression", elements: rules })] : [];
    return this.tag("Question", n, [this.attribute("name", name), ...kept], children);
  }
  // <Sequence items={["0", <Blank answer="1" />]} />
  private inlineBlanks(a: Attribute, blanks: Asked["blanks"] | undefined) {
    visit(a.value, (t) => {
      const open = t.type === "JSXElement" ? (t.openingElement as { name: { name?: string }; attributes: { name: { name: string }; value: Tree }[] }) : undefined;
      if (open?.name.name !== "Blank") return;
      const loc = (t as { loc?: Position }).loc;
      const at = { position: loc && { start: { line: loc.start.line, column: loc.start.column + 1 }, end: loc.end } } as Node;
      const value = open.attributes.find((x) => x.name.name === "answer")?.value;
      const answer = value?.type === "JSXExpressionContainer" ? (value.expression as Tree).value : value?.value;
      if (!blanks) this.say(at, "<Blank> 要放在 <Fill> 里");
      if (typeof answer !== "string" && typeof answer !== "number") this.say(at, "<Blank> 的 answer 要写死");
      const gap = { answer: String(answer), hole: hole(this.holes++), line: at.position?.start.line ?? 1 };
      blanks?.push(gap);
      for (const k of Object.keys(t)) if (k !== "loc" && k !== "range") delete t[k];
      Object.assign(t, { type: "Literal", value: gap.hole });
    });
  }
}

async function bundle(file: string, development: boolean) {
  const home = dirname(file);
  const reader = new Reader(file, development);
  const own: Plugin = {
    name: "lesson",
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => {
        if (a.kind === "entry-point") return;
        if (/^(lectio|react)(\/jsx(-dev)?-runtime)?$/.test(a.path)) return { path: a.path, external: true };
        const path = resolve(a.resolveDir, a.path);
        if (!a.path.startsWith(".") || relative(home, path).startsWith("..")) return { errors: [{ text: "讲义只能引入 lectio 和同一个文件夹里的文件，不能引入 " + a.path }] };
        return undefined;
      });
      b.onLoad({ filter: /\.mdx$/ }, async (a) => {
        try {
          const made = await compile({ path: basename(a.path), value: readFileSync(a.path, "utf8") }, { jsxImportSource: "lectio", development, remarkPlugins: [gfm, math, () => reader.read as never], SourceMapGenerator });
          const map = development ? "\n//# sourceMappingURL=data:application/json;base64," + Buffer.from(JSON.stringify(made.map)).toString("base64") : "";
          return { contents: String(made) + map, loader: "js" };
        } catch (error) {
          const { line, column, reason } = error as { line?: number; column?: number; reason?: string };
          if (!reason) throw error;
          return { errors: [{ text: "MDX 语法不对：" + reason, location: { file: a.path, line: line ?? 1, column: (column ?? 1) - 1 } }] };
        }
      });
    },
  };
  try {
    const made = await build({
      entryPoints: [file],
      absWorkingDir: home,
      bundle: true,
      write: false,
      metafile: true,
      format: "cjs",
      platform: "neutral",
      target: "es2022",
      charset: "utf8",
      minify: !development,
      sourcemap: development && "external",
      outfile: resolve(home, "lesson.js"),
      jsx: "automatic",
      jsxDev: development,
      jsxImportSource: "lectio",
      // An author's tsconfig.json is for the editor. It changes no lesson.
      tsconfigRaw: {},
      logLevel: "silent",
      plugins: [own],
    });
    const text = (end: string) => made.outputFiles.find((f) => f.path.endsWith(end))?.text;
    return { reader, program: text(".js")!, map: text(".map"), files: Object.keys(made.metafile.inputs) };
  } catch (error) {
    const { errors } = error as { errors?: Message[] };
    if (!errors) throw error;
    throw new LessonError([...reader.problems, ...errors.map((e) => ({ file: basename(e.location?.file ?? file), line: e.location?.line ?? 1, column: (e.location?.column ?? 0) + 1, message: e.text }))]);
  }
}

/** The first line of an error's stack that the author wrote. The rest is ours. */
export function whereIn(source: string, error: string) {
  const [message, ...stack] = error.trim().split("\n");
  const map = new SourceMap(JSON.parse(source));
  const from = stack
    .map((l) => /\(eval_script:(\d+):/.exec(l)?.[1])
    .map((l) => (l ? (map.findEntry(Number(l) - 1, 9999) as { originalSource?: string; originalLine?: number }) : {}))
    .find((e) => e.originalSource);
  return { file: from && basename(from.originalSource!), line: (from?.originalLine ?? 0) + 1, message: message.replace(/^Error: /, "") };
}

let sdk: Promise<string> | undefined;
/** The app's half of a lesson. It is not part of the package an author makes. */
export const buildSdk = () =>
  (sdk ??= build({
    entryPoints: [own("../sdk/entry")],
    bundle: true,
    write: false,
    format: "iife",
    minify: true,
    target: "es2022",
    charset: "utf8",
    // There is no later in a lesson. See sdk/entry.ts.
    define: { setTimeout: "undefined", clearTimeout: "undefined" },
  }).then((made) => made.outputFiles[0].text));

export async function buildLesson(path: string, language?: string): Promise<Built> {
  const file = resolve(path);
  const [trial, release, kit] = await Promise.all([bundle(file, true), bundle(file, false), buildSdk()]);
  const { reader } = trial;
  const sorted = () => new LessonError(reader.problems.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column));
  const say = (line: number, message: string) => {
    if (!reader.problems.some((p) => p.line === line && p.message === message)) reader.problems.push({ file: reader.file, line, column: 1, message });
  };
  if (reader.problems.length) throw sorted();

  // The headings of the practice say which part of the lesson a question is about.
  const practice = file.endsWith(".practice.mdx");
  const lesson = file.replace(/\.practice\.mdx$/, ".mdx");
  if (practice && existsSync(lesson)) {
    // A lesson that does not compile says so itself.
    const taught = await bundle(lesson, false).then((l) => l.reader, () => undefined);
    const told = taught?.headings.filter((h) => h.level <= 2).map((h) => h.text);
    for (const q of reader.asked)
      if (told?.includes(q.under ?? "") && !taught!.points.some((p) => p.under === q.under)) say(q.line, "讲义 " + basename(lesson) + " 的标题 “" + q.under + "” 下面没有 <Point>，看不出这道题考哪个知识点");
      else if (told && !told.includes(q.under ?? ""))
        say(q.line, (q.under ? "这道题上面的标题 “" + q.under + "” 不在" : "这道题上面没有标题，看不出属于") + "讲义 " + basename(lesson) + (q.under ? " 里" : " 的哪一段") + "。标题要照抄，可用的有：" + list(told));
  }

  const names = reader.asked.map((q) => q.name);
  const report = (run: { problems: { message: string; at?: string }[]; error?: string }, when: string) => {
    for (const p of run.problems) {
      const [, name, line] = /^(.*):(\d+)$/.exec(p.at ?? "") ?? [];
      const it = { file: name ? basename(name) : reader.file, line: Number(line ?? 1), column: 1, message: p.message };
      if (!reader.problems.some((q) => q.file === it.file && q.line === it.line && q.message === it.message)) reader.problems.push(it);
    }
    if (!run.error) return;
    const { file: name, line, message } = whereIn(trial.map!, run.error);
    reader.problems.push({ file: name ?? reader.file, line, column: 1, message: when + "到这附近时出错：" + message });
  };
  const [run, set] = await Promise.all([tryOut(kit, trial.program, names), typeset(reader.formulas)]);
  report(run, "试运行");
  const plans = { own: {} as Record<string, Plan>, inline: {} as Record<string, Plan> };
  set.forEach((made, i) => {
    const { tex, inline, line } = reader.formulas[i];
    if ("error" in made) say(line, made.error + "：" + tex.trim());
    else plans[inline ? "inline" : "own"][tex] = made.plan;
  });
  if (reader.problems.length) throw sorted();

  // Every right step has to be there to press when its turn comes.
  const paths: Record<string, Question["path"]> = {};
  for (const q of reader.asked.filter((q) => q.use === "walk")) {
    let node: Drawn | undefined;
    walk(run.trees[0], (n) => n.type === "Question" && n.props.name === q.name && (node = n));
    const route = node?.props.route as { right: string[]; to: number[]; others: string[] }[] | undefined;
    if (!route) {
      say(q.line, node ? "<Walk> 没有写 answer" : "<Walk> 要一开始就在页面上，不能放进 <Show>");
      continue;
    }
    const names = route.map(() => "");
    // Along the first of the right ones, and along the last.
    for (const pick of [0, -1]) {
      const [turnings, moves] = [[0], [] as string[]];
      for (let at = 0; route[at].right.length; turnings.push(at)) {
        moves.push(route[at].right.at(pick)!);
        at = route[at].to.at(pick)!;
      }
      const gone = await goAlong(kit, trial.program, q.name, moves);
      report(gone, "试走时");
      if (gone.trees.length < turnings.length) break;
      moves.forEach((_, i) => {
        let here: Drawn | undefined;
        walk(gone.trees[i], (n) => n.type === "Question" && n.props.name === q.name && (here = n));
        const content = here?.children.find((n) => contents.includes(n.type));
        const parts = here ? (content ? partsOf(content) : madeParts(here)) : [];
        const { right } = route[turnings[i]];
        for (const id of right) if (!parts.some((x) => x.id === id)) say(q.line, "第 " + (i + 1) + " 步该点 “" + id + "”，可是这时画面里没有它。可用的有：" + list(parts.map((x) => x.id)));
        names[turnings[i]] = parts.find((x) => x.id === right[0])?.text ?? "";
      });
      if (gone.trees.every((tree) => JSON.stringify(tree) === JSON.stringify(gone.trees[0]))) say(q.line, "走了几步，画面一直没变。画图时要读 moves(\"" + q.name + "\")");
      if (route.every((r) => r.right.length < 2)) break;
    }
    paths[q.name] = route.map(({ right, to, others }, i) => {
      const notes: Record<string, string> = {};
      others.forEach((id, k) => id && !right.includes(id) && (notes[id] ??= q.rules![k].text));
      return { right, to, name: names[i], ...(Object.keys(notes).length && { notes }) };
    });
    q.rules?.forEach((rule, k) => {
      if (route.every((r) => !r.others[k] || r.right.includes(r.others[k]))) say(rule.line, "这种走法每一步都和 answer 一样，读者不会看到这句 <Feedback>");
    });
  }
  if (reader.problems.length) throw sorted();

  const made = reader.asked.map((q): Question => {
    let node: Drawn | undefined;
    for (const tree of run.trees) walk(tree, (n) => n.type === "Question" && n.props.name === q.name && (node ??= n));
    const { line, blanks, notes, use, among: _a, answer: _b, slots, rules: _c, ...more } = q;
    const rest = { use, ...more };
    if (!node) return (say(line, "试运行时没有出现这道题，没法核对答案"), rest);
    if (slots) return { ...rest, answer: slots };
    if (use === "walk") return { ...rest, path: paths[q.name] };
    const content = node.children.find((n) => contents.includes(n.type));
    const parts = content ? partsOf(content) : madeParts(node);
    const { options } = q;
    if (options) parts.splice(0, parts.length, ...options);
    if (use === "write") return rest;
    if (!parts.length) say(line, "这份内容里没有能作答的部位。自己写的教具要用 <Part> 说明有哪几处");
    const seek = (at: number, r: Ref) => {
      const p = (content?.props ?? {}) as { columns?: { id: string; name: string }[]; rows?: { id: string; cells: string[] }[] };
      let part: string | undefined;
      let hint = "可用的有：" + list(parts.map((x) => x.id).filter((id) => content?.type !== "Code" || !/^\d+$/.test(id)));
      if (options) part = options.find((x) => x.id === r)?.id;
      else if (content?.type === "Table") {
        hint = "表格要写 { row, column }，行名有：" + list(p.rows!.map((x) => x.cells[0])) + "，列名有：" + list(p.columns!.map((x) => x.name)) + "，重名的指不到";
        if (typeof r === "object" && "row" in r) {
          const [y, x] = [p.rows!.filter((l) => l.cells[0] === r.row), p.columns!.filter((c) => c.name === r.column)];
          if (y.length === 1 && x.length === 1) part = y[0].id + "-" + x[0].id;
        }
      } else if (content?.type === "Sequence") {
        hint = "序列要写 { position }，从 1 到 " + parts.length;
        if (typeof r === "object" && "position" in r) part = parts[r.position - 1]?.id;
      } else part = parts.find((x) => x.id === r)?.id;
      if (!part && content && !options && typeof r === "string" && content.type === "Diagram" && arrowsOf(content).includes(r)) say(at, "“" + r + "” 是连线，流程图里只有格子能作答。要点线请用 <Drawing>");
      else if (!part) say(at, "找不到 " + (typeof r === "string" ? "“" + r + "”" : JSON.stringify(r)) + "。" + hint);
      return part ?? "";
    };
    const many = (r?: Ref[]) => {
      const ids = r?.map((x) => seek(line, x));
      if (ids?.every(Boolean) && new Set(ids).size < ids.length) say(line, "同一处写了两遍");
      return ids;
    };
    const among = many(q.among);
    const answer = many(q.answer);
    if (among) for (const a of answer ?? []) if (a && !among.includes(a)) say(line, "答案 “" + a + "” 不在 among 里");
    const said: Record<string, string> = {};
    for (const note of notes) {
      if (use === "fill") {
        // One wrong value, told apart by what was filled in.
        if (typeof note.ref !== "string") say(note.line, "填空的 <Feedback> 要写填错的内容，例如 for=\"5120\"");
        else if (blanks.every((b) => b.answer === note.ref)) say(note.line, "“" + note.ref + "” 是正确答案，读者填它时不会看到 <Feedback>");
        else if (said[note.ref]) say(note.line, "“" + note.ref + "” 已经写过 <Feedback>");
        else said[note.ref] = note.text;
        continue;
      }
      const part = seek(note.line, note.ref);
      if (part && answer?.includes(part)) say(note.line, "这一处是正确答案，读者选它时不会看到 <Feedback>");
      if (said[part]) say(note.line, "这一处已经写过 <Feedback>");
      said[part] = note.text;
    }
    // In reading order, whatever order they were written in.
    const gaps = blanks
      .map((b) => ({ ...b, part: parts.find((x) => x.text.includes(b.hole))?.id ?? "" }))
      .sort((a, b) => parts.findIndex((x) => x.id === a.part) - parts.findIndex((x) => x.id === b.part));
    for (const b of gaps) if (!b.part) say(b.line, "这个空没有出现在内容里");
    return {
      ...rest,
      ...(among && { among }),
      ...(answer && { answer }),
      ...(gaps.length && { blanks: gaps.map((b) => ({ part: b.part, answer: b.answer, ...(b.code && { code: true }) })) }),
      ...(notes.length && { notes: said }),
    };
  });
  if (reader.problems.length) throw sorted();
  const paper = await print(kit, trial.program, made, plans, language);
  report(paper, "排打印版");
  const files = trial.files.filter((f) => !f.includes(":")).sort((a, b) => Number(b.endsWith(".mdx")) - Number(a.endsWith(".mdx"))).map((name) => ({ name, source: readFileSync(resolve(dirname(file), name), "utf8").trimEnd() }));
  const shown = new Map<string, { width: number; height: number }[]>([...named(dirname(file), files.map((f) => f.source))].map((name) => [name, []]));
  visit([run.trees, paper.nodes], (n) => {
    const { src, photos } = (n.props ?? {}) as { src?: string; photos?: { src: string; width: number; height: number }[] };
    for (const p of n.type === "Drawing" ? (photos ?? []) : n.type === "Photo" ? [{ src: src!, width: 0, height: 0 }] : []) shown.set(p.src, [...(shown.get(p.src) ?? []), p]);
  });
  const pictures: Record<string, string> = {};
  const photos: Record<string, string> = {};
  for (const [name, sizes] of [...shown].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const line = files.map((f) => ({ file: f.name, line: f.source.split("\n").findIndex((l) => l.includes(name)) + 1 })).find((x) => x.line) ?? { file: reader.file, line: 1 };
    const wrong = (message: string) => reader.problems.push({ ...line, file: basename(line.file), column: 1, message });
    const it = photo(dirname(file), name);
    if ("error" in it) {
      wrong(it.error);
      continue;
    }
    const odd = sizes.find((s) => s.width && Math.abs((s.width * it.height) / it.width - s.height) > 1);
    if (odd) wrong("图片 “" + name + "” 是 " + it.width + " × " + it.height + " 像素，宽写 " + odd.width + " 的话，高要写 " + Math.round((odd.width * it.height) / it.width) + "，不然会留白，画的框也对不上");
    pictures[name] = it.file;
    photos[it.file] = it.path;
  }
  if (reader.problems.length) throw sorted();
  return {
    handout: paper.nodes,
    notices: [...paper.notices, ...(practice ? [] : made.filter((q) => q.hint)).map((q) => "“" + q.name + "” 的 <Hint> 只在练习里出现，讲义和打印版都不显示")].map((n) => reader.file + " " + n),
    files,
    photos,
    program: release.program,
    // Where its points were written.
    lines: Object.fromEntries(reader.points.map((p) => [p.id, p.line])),
    // The same with the lines it came from.
    trial: { program: trial.program, map: trial.map! },
    manifest: {
      sdk: SDK_VERSION,
      ...(reader.headings[0]?.level === 1 && { title: reader.headings[0].text }),
      headings: reader.headings,
      points: reader.points.map(({ line: _, ...point }) => point),
      questions: made,
      text: reader.text,
      formulas: Object.fromEntries([
        ...Object.entries(plans.own).map(([tex, plan]) => ["$$" + tex + "$$", plan]),
        ...Object.entries(plans.inline).map(([tex, plan]) => ["$" + tex + "$", plan]),
      ]),
      ...(shown.size && { pictures }),
    },
  };
}
