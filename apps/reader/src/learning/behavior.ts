import type { Book, Question, Composite } from "./content";
import { captureQuestion } from "./bindings";
import { simulate } from "./trace";

// The renderer receives this closed vocabulary after the shared Rust validator.
// Labels, targets and feedback are independent of how the host arranges inputs.
export type DisplayObject = {
  id: string;
  title: string;
  entries: { id: string; text: string }[];
} & ({ kind: "code" | "steps" } | { kind: "grid"; rows: string[]; columns: string[] });
export type Part = { label: string; target: string; reason: string } & (
  | {
      kind: "select";
      display?: DisplayObject;
      options: string[];
      answer: number[];
      min: number;
      max: number;
      presentation?: "compact" | "list";
    }
  | { kind: "number"; answer: string; unit?: string; base?: 2 | 8 | 10 | 16; tolerance?: string }
  | { kind: "adjust"; min: number; max: number; step: number; answer: number }
  | { kind: "text"; accept: string[]; foldCase?: boolean }
  | { kind: "order" | "assemble"; display?: DisplayObject; options: string[]; answer: number[] }
  | { kind: "match"; left: string[]; right: string[]; answer: number[] }
  | { kind: "classify"; items: string[]; categories: string[]; answer: number[] }
  | { kind: "place"; slots: string[]; items: string[]; answer: number[] }
  | { kind: "mark"; display?: DisplayObject; segments: string[]; answer: number[] }
  | { kind: "connect"; nodes: string[]; directed: boolean; answer: number[][] }
  | { kind: "sequence"; sequence: number[]; frames: 3 | 4; grader: "fifo-faults-v1" }
  | { kind: "recall"; reference: string; criteria?: string[] }
  | { kind: "reveal"; reference: string }
  | { kind: "self-assess"; labels?: string[] }
  | { kind: "rubric"; criteria: string[] }
);
export type Generator = { kind: "page-split-v1"; pageSize: number };
export type Instance = { kind: "page-split-v1"; seed: number; pageSize: number; address: number };
export type Reflection = { text: string; revealed: boolean; criteria: number[]; rating?: 0 | 1 | 2 };
export type RevealState = { open: boolean };
export function ratings(p: Extract<Part, { kind: "self-assess" }>) {
  return p.labels ?? ["还没把握", "有些把握", "很有把握"];
}
export function selfDescription(p: Part | undefined, rating: number) {
  if (p?.kind === "self-assess") {
    const label = ratings(p)[rating];
    return label && label.length <= 18 && !label.includes("\n")
      ? "自评　" + label
      : "自评第 " + (rating + 1) + " 档";
  }
  return ["自评待复习", "自评有些把握", "自评能说明"][rating] ?? "已自评";
}
export function reflection(p: Part) {
  return p.kind === "recall" || p.kind === "self-assess" || p.kind === "reveal" || p.kind === "rubric";
}
export function reviewLabel(p?: Part) {
  if (p?.kind === "self-assess" || (p?.kind === "recall" && p.criteria)) return "保存自评";
  if (p?.kind === "rubric") return "保存核对";
  if (p?.kind === "recall" || p?.kind === "reveal") return "完成对照";
}
export function compared(p: Part | undefined, value: Reply | undefined) {
  return !!value && ((p?.kind === "recall" && (value as Reflection).revealed) || p?.kind === "reveal");
}
export function objective(result: Result) {
  return result.source !== "self" && result.source !== "review";
}
export type Connections = { edges: number[][]; from?: number };
export type Reply = string | number | number[] | Reflection | RevealState | Connections | null;
export type LinkPart = Extract<Part, { kind: "connect" }>;
export function sameEdge(p: LinkPart, [a, b]: number[], [x, y]: number[]) {
  return (a === x && b === y) || (!p.directed && a === y && b === x);
}
function mixedDirection(p: LinkPart) {
  return p.nodes.some((name) =>
    /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u200f\u202a-\u202e\u2066-\u2069]/u.test(name),
  );
}
export function nodeName(p: LinkPart, i: number) {
  // An arrow between two RTL names can be mirrored or reordered by the
  // paragraph's base direction. Explicit roles stay true in every layout.
  if (mixedDirection(p))
    return i + 1 + "「\u2068" + p.nodes[i].replace(/[\u202a-\u202e\u2066-\u2069]/gu, "") + "\u2069」";
  return p.nodes.some((name) => /[→←↔—，]/u.test(name)) ? i + 1 + "「" + p.nodes[i] + "」" : p.nodes[i];
}
export function edgeName(p: LinkPart, [a, b]: number[], label = (i: number) => nodeName(p, i)) {
  if (mixedDirection(p)) {
    return p.directed ? "起点 " + label(a) + "　终点 " + label(b) : "连接 " + label(a) + " 和 " + label(b);
  }
  return label(a) + (p.directed ? " → " : " — ") + label(b);
}
function connections(p: LinkPart, v: Reply, final: boolean) {
  if (
    !v ||
    typeof v !== "object" ||
    !("edges" in v) ||
    !Array.isArray(v.edges) ||
    Object.keys(v).some((k) => k !== "edges" && k !== "from")
  )
    return false;
  const point = (x: number) => Number.isInteger(x) && x >= 0 && x < p.nodes.length;
  if (v.from !== undefined && (!point(v.from) || final || v.edges.length >= 16)) return false;
  if (v.edges.length > 16 || (final && !v.edges.length)) return false;
  return v.edges.every(
    (edge, i) =>
      Array.isArray(edge) &&
      edge.length === 2 &&
      edge.every(point) &&
      edge[0] !== edge[1] &&
      !v.edges.slice(0, i).some((e) => sameEdge(p, e, edge)),
  );
}
export type Work = { values: Reply[]; locks: number[] };
export type Result = {
  source: "standard" | "review" | "self" | "fifo-faults-v1";
  part: number;
  target: string;
  correct: boolean;
  earned: number;
  possible: number;
};
export const equal = (left: unknown, right: unknown): boolean => {
  if (left === right) return true;
  if (
    !left ||
    !right ||
    typeof left !== "object" ||
    typeof right !== "object" ||
    Array.isArray(left) !== Array.isArray(right)
  )
    return false;
  const a = left as Record<string, unknown>,
    b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]));
};
export function generate(spec: Generator, seed: number): Instance {
  if (spec.kind !== "page-split-v1" || !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("无法重现题目参数");
  const word = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const address = Math.floor((word * (spec.pageSize * 32)) / 4294967296);
  return { ...spec, seed, address };
}
export function freezeQuestion(q: Question, seed?: number): Question {
  const item = JSON.parse(JSON.stringify(q)) as Question;
  if (item.generator) {
    const value = generate(item.generator, seed ?? Number.parseInt(crypto.randomUUID().slice(0, 8), 16));
    item.instance = value;
    const { address, pageSize } = value;
    const answers = [Math.floor(address / pageSize), address % pageSize];
    item.parts.forEach((part, i) => {
      if (part.kind !== "number" || i > 1) throw Error("题目条件与问题不匹配");
      part.answer = String(answers[i]);
    });
    item.prompt = "每页 " + pageSize + " 字节，虚拟地址为 " + address + "。" + item.prompt;
  }
  return item;
}
export function matchesQuestion(q: Question, raw?: Question, book?: Book): boolean {
  if (!raw || !q) return false;
  if (raw.capture) return !!book && !!q.captured && equal(q, captureQuestion(book, raw, q.captured.frames));
  if (!raw.generator) return equal(q, raw);
  if (
    !q.instance ||
    !Number.isSafeInteger(q.instance.seed) ||
    q.instance.seed < 0 ||
    q.instance.seed > 0xffffffff
  )
    return false;
  return equal(q, freezeQuestion(raw, q.instance.seed));
}
export const blank = (q: Composite): Work => ({ values: q.parts.map(() => null), locks: [] });
export function respond(q: Composite, work: Work | undefined, index: number, value: Reply): Work {
  const base = work ?? blank(q);
  if (
    index < base.locks.length ||
    index >= q.parts.length ||
    (q.timing === "checkpoint" && index !== base.locks.length)
  )
    return base;
  return { ...base, values: base.values.map((old, i) => (i === index ? value : old)) };
}
// Test visibility without rewriting the author's matching rules. In
// particular, accents and joiners inside a word remain part of the answer.
export function hasInk(value: string) {
  return /[^\s\p{Default_Ignorable_Code_Point}\p{C}\p{M}\u2800]/u.test(value);
}
function normalize(s: string, fold = false) {
  const plain = s.trim().replace(/\s+/gu, " ");
  return fold ? plain.toLowerCase() : plain;
}
// For long answers the two condensed excerpts can be identical. Find
// the smallest changed span among the declared spellings, without a
// quadratic edit-distance matrix or an additional grading rule.
function changedPassage(input: string[], refs: string[]) {
  const best = refs
    .map((text) => {
      const ref = Array.from(text);
      let start = 0,
        end = 0;
      while (start < input.length && start < ref.length && input[start] === ref[start]) start++;
      while (
        end < input.length - start &&
        end < ref.length - start &&
        input[input.length - 1 - end] === ref[ref.length - 1 - end]
      )
        end++;
      return { ref, start, end, cost: input.length + ref.length - 2 * (start + end) };
    })
    .sort((a, b) => a.cost - b.cost)[0];
  if (!best || (input.length <= 160 && best.ref.length <= 160) || best.start + best.end < 8) return;
  const excerpt = (s: string[]) => {
    const span = s.slice(best.start, s.length - best.end);
    return !span.length ? "空" : "「" + span.slice(0, 32).join("") + (span.length > 32 ? "…" : "") + "」";
  };
  return (
    "核对第 " +
    (best.start + 1) +
    " 个字符起的差异。你的答案是" +
    excerpt(input) +
    "，参考写法是" +
    excerpt(best.ref) +
    "。"
  );
}
// Keep author-defined matching unchanged. Give a usable correction when
// distinct code points can look identical on screen.
export function textDifference(p: Extract<Part, { kind: "text" }>, value: string) {
  const input = normalize(value, p.foldCase);
  if (!input || p.accept.some((s) => normalize(s, p.foldCase) === input)) return;
  const points = Array.from(input);
  const hidden = /[\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;
  const refs = p.accept.map((v) => normalize(v, p.foldCase));
  const nfc = input.normalize("NFC");
  const paired = refs.find((v) => v.normalize("NFC") === nfc);
  if (!paired && !hidden.test(input) && !refs.some((ref) => hidden.test(ref)))
    return changedPassage(points, refs);
  // This comparison is diagnostic only. Never weaken the authored spelling
  // rule, including for scripts in which a joiner or accent changes meaning.
  const visible = (v: string) =>
    normalize(
      Array.from(v.normalize("NFD"))
        .filter((c) => !hidden.test(c))
        .join(""),
      p.foldCase,
    );
  const plain = visible(input);
  const similar = paired ?? refs.find((v) => visible(v) === plain);
  if (!similar) {
    const raw = Array.from(value);
    const index = raw.findIndex((c) => hidden.test(c));
    return index < 0
      ? undefined
      : "原输入第 " + (index + 1) + " 个字符为 " + code(raw[index]) + "。重做时请核对它是否属于这个词。";
  }
  if (!paired) {
    const raw = Array.from(value);
    const specials = raw.map((c, i) => (hidden.test(c) ? i : -1)).filter((i) => i >= 0);
    if (
      specials.length === 1 &&
      normalize(raw.filter((_, j) => j !== specials[0]).join(""), p.foldCase) === similar
    )
      return (
        "原输入第 " + (specials[0] + 1) + " 个字符是多出的 " + code(raw[specials[0]]) + "。重做时请略去它。"
      );
  }
  const expected = Array.from(similar);
  let i = 0;
  while (i < points.length && points[i] === expected[i]) i++;
  function code(c: string) {
    return "U+" + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
  }
  const describe = (line: string[]) => {
    if (i >= line.length) return "已结束";
    let end = i + 1;
    while (end < line.length && hidden.test(line[end]) && end < i + 6) end++;
    return line
      .slice(i, end)
      .map((c) => (hidden.test(c) ? "特殊字符 " : "「" + c + "」") + code(c))
      .join(" + ");
  };
  return (
    (paired ? "字形相同，编码不同。" : "") +
    "按空白和大小写规则处理后，第 " +
    (i + 1) +
    " 个字符起，输入为" +
    describe(points) +
    "，参考为" +
    describe(expected) +
    (paired ? "。重做时请按参考写法输入这个字母和重音。" : "。重做时请核对这处字符。")
  );
}
// Compare decimal answers in integer millionths, so 0.3 at a distance
// of 0.1 from 0.2 is never rejected by binary rounding.
function clean(input: string) {
  const raw = input
    .trim()
    .replace(/[０-９]/g, (x) => String(x.charCodeAt(0) - 0xff10))
    .replace(/[−－]/g, "-")
    .replace("．", ".");
  return raw;
}
export const replyLimit = 8192;
// Keep the input control and draft identical even when the last keystroke or
// paste takes a valid answer over the limit. Never grade its old prefix.
export const tooLong = (raw: string) => raw.length > replyLimit && Array.from(raw).length > replyLimit;
export function units(input: string, base = 10): number | undefined {
  if (tooLong(input)) return;
  const raw = clean(input);
  const abs = raw.replace(/^[+-]/, ""),
    sign = raw.startsWith("-") ? -1 : 1;
  if (base === 10) {
    if (!/^(?:\d{1,9}(?:\.\d{0,6})?|\.\d{1,6})$/.test(abs)) return;
    const [whole, fraction = ""] = abs.split(".");
    return sign * (Number(whole) * 1000000 + Number(fraction.padEnd(6, "0")));
  }
  const digits = abs.toLowerCase().replace(base === 2 ? /^0b/ : base === 8 ? /^0o/ : /^0x/, "");
  if (!(base === 2 ? /^[01]+$/ : base === 8 ? /^[0-7]+$/ : /^[0-9a-f]+$/).test(digits)) return;
  const n = Number.parseInt(digits, base);
  if (n <= 999999999) return sign * n * 1000000;
}
export function numericContext(p: Extract<Part, { kind: "number" }>, raw?: string) {
  const base = p.base ?? 10;
  const tol = units(p.tolerance ?? "0") ?? 0;
  if (!tol) return base !== 10 ? base + " 进制" : "";
  const center = units(p.answer)!;
  const deviation = raw === undefined ? undefined : Math.abs(units(raw, base)! - center);
  const bound = 999999999999999;
  if (deviation === 0 && Math.abs(center) + tol <= bound)
    return "标准值 " + p.answer + "，允许误差 ±" + p.tolerance;
  return (
    "标准值 " +
    p.answer +
    "，允许范围 " +
    Math.max(-bound, center - tol) / 1000000 +
    " 至 " +
    Math.min(bound, center + tol) / 1000000 +
    (deviation === undefined ? "" : "，相差 " + deviation / 1000000)
  );
}
export function numericConversion(p: Extract<Part, { kind: "number" }>, input: Reply) {
  if (!p.base || p.base === 10 || typeof input !== "string") return "";
  const parsed = units(input, p.base);
  return parsed === undefined ? "" : "，你的答案折合十进制为 " + parsed / 1000000;
}
export function numericIssue(input: string, base = 10) {
  if (input.trim().startsWith("＋")) return "请去掉开头的全角正号，或改用半角 +。";
  const abs = clean(input).replace(/^[+-]/, "");
  if (base === 10) {
    if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(abs)) {
      const [whole, frac = ""] = abs.split(".");
      if (whole.length > 9) return "整数部分最多 9 位。";
      if (frac.length > 6) return "小数部分最多 6 位。";
    }
    return "请用十进制数字填写，可带正负号和小数点。";
  }
  const raw = abs.toLowerCase();
  const prefix = base === 16 ? "0x" : base === 8 ? "0o" : "0b";
  if (raw.startsWith(prefix + "-") || raw.startsWith(prefix + "+"))
    return "请把正负号写在进制前缀之前，例如 " + raw[2] + prefix + "1。";
  const valid = base === 2 ? /^(?:0b)?[01]+$/ : base === 8 ? /^(?:0o)?[0-7]+$/ : /^(?:0x)?[a-f0-9]+$/;
  if (valid.test(raw))
    return "超出范围。绝对值最多为 " + (999999999).toString(base).toUpperCase() + "（十进制 999999999）。";
  return (
    "请输入有效的 " +
    base +
    " 进制数，使用 " +
    (base === 2 ? "0 或 1" : base === 8 ? "0 至 7" : "0 至 9、A 至 F") +
    "。"
  );
}
const indices = (v: unknown, limit: number, repeat = false) =>
  Array.isArray(v) &&
  v.length <= 16 &&
  v.every((i) => Number.isInteger(i) && i >= 0 && i < limit) &&
  (repeat || new Set(v).size === v.length);
export function validReply(p: Part, v: Reply, final = true): boolean {
  if (v === null) return !final;
  switch (p.kind) {
    case "text":
    case "number":
      return (
        typeof v === "string" &&
        v.length <= replyLimit * 4 &&
        (!final || !tooLong(v)) &&
        (!final || (p.kind === "number" ? units(v, p.base) !== undefined : hasInk(v)))
      );
    case "select":
      return (
        Array.isArray(v) && indices(v, p.options.length) && v.length <= p.max && (!final || v.length >= p.min)
      );
    case "classify":
    case "place": {
      const n = p.kind === "place" ? p.items.length : p.categories.length;
      // A hole is explicit so arbitrary edits never renumber occupied slots.
      if (
        !Array.isArray(v) ||
        v.length !== p.answer.length ||
        !v.every((i) => Number.isInteger(i) && i >= (final ? 0 : -1) && i < n)
      )
        return false;
      const used = v.filter((i) => i >= 0);
      return p.kind !== "place" || new Set(used).size === used.length;
    }
    case "mark":
      return (
        Array.isArray(v) &&
        (!final || v.length > 0) &&
        v.length <= p.segments.length &&
        v.every((i) => Number.isInteger(i) && i >= 0 && i < p.segments.length) &&
        new Set(v).size === v.length
      );
    case "connect":
      return connections(p, v, final);
    case "sequence":
      return Array.isArray(v) && indices(v, p.sequence.length) && (!final || v.length > 0);
    case "order":
      return Array.isArray(v) && indices(v, p.options.length) && (!final || v.length === p.options.length);
    case "match":
      // Prefix-only drafts from earlier versions are valid. Empty positions
      // in an edited draft are explicit so rows never shift on restoration.
      if (!Array.isArray(v) || v.length > p.left.length || (final && v.length !== p.left.length))
        return false;
      return (
        v.every((n) => (n === -1 && !final) || (Number.isInteger(n) && n >= 0 && n < p.right.length)) &&
        indices(
          v.filter((n) => n !== -1),
          p.right.length,
        )
      );
    case "assemble":
      return Array.isArray(v) && indices(v, p.options.length, true) && (!final || v.length > 0);
    case "adjust":
      if (!final && typeof v === "string")
        return (p.max - p.min) / p.step > 10 && v.length > 0 && v.length <= replyLimit * 4;
      return (
        typeof v === "number" &&
        Number.isSafeInteger(v) &&
        v >= p.min &&
        v <= p.max &&
        (v - p.min) % p.step === 0
      );
    case "self-assess":
      return v === 0 || v === 1 || v === 2;
    case "reveal":
      return (
        typeof v === "object" && "open" in v && typeof v.open === "boolean" && Object.keys(v).length === 1
      );
    case "rubric":
    case "recall": {
      if (
        typeof v !== "object" ||
        Array.isArray(v) ||
        !("text" in v) ||
        Object.keys(v).some((k) => !["text", "criteria", "revealed", "rating"].includes(k)) ||
        typeof v.text !== "string" ||
        v.text.length > replyLimit * 4 ||
        typeof v.revealed !== "boolean" ||
        !Array.isArray(v.criteria) ||
        !indices(v.criteria, p.criteria?.length ?? 0) ||
        (final && tooLong(v.text))
      )
        return false;
      if (p.kind === "rubric")
        return (
          v.rating === undefined &&
          (!v.criteria.length || !v.revealed) &&
          (!final || v.revealed || v.criteria.length > 0)
        );
      if (v.revealed && tooLong(v.text)) return false;
      if (!p.criteria)
        return !v.criteria.length && v.rating === undefined && (!v.revealed ? !final : hasInk(v.text));
      return (
        (v.revealed || (!v.criteria.length && v.rating === undefined)) &&
        ((!final && v.rating === undefined) || [0, 1, 2].includes(v.rating!))
      );
    }
  }
}
export function validWork(q: Composite, w: Work | undefined, final = false, exam = false): boolean {
  if (!w || !Array.isArray(w.values) || w.values.length !== q.parts.length || !Array.isArray(w.locks))
    return false;
  const checkpoint = q.timing === "checkpoint" && !exam;
  if (
    w.locks.length > (checkpoint ? q.parts.length - 1 : 0) ||
    w.locks.some((at) => !Number.isSafeInteger(at) || at < 0)
  )
    return false;
  if (final && checkpoint && w.locks.length !== q.parts.length - 1) return false;
  return q.parts.every(
    (p, i) =>
      validReply(p, w.values[i], i < w.locks.length || final) &&
      (!checkpoint || i <= w.locks.length || w.values[i] === null),
  );
}
export function ready(q: Composite, w?: Work, exam = false) {
  if (!w || !validWork(q, w, false, exam)) return false;
  if (!exam && q.timing === "checkpoint")
    return validReply(q.parts[w.locks.length], w.values[w.locks.length]);
  return validWork(q, w, true, exam);
}
export function checkpoint(q: Composite, w?: Work): Work | undefined {
  if (!w || q.timing !== "checkpoint" || w.locks.length + 1 >= q.parts.length || !ready(q, w)) return;
  return { ...w, locks: [...w.locks, Date.now()] };
}
export function faults(p: Extract<Part, { kind: "sequence" }>) {
  if (p.grader !== "fifo-faults-v1") throw Error("当前版本不能判定这道题");
  const trace = simulate(p.sequence, p.frames);
  return (p.frames === 3 ? trace.three : trace.four).flatMap((row, index) =>
    row.outcome === "fault" ? [index - 1] : [],
  );
}
export function gradePart(p: Part, value: Reply, part: number): Result {
  if (!validReply(p, value)) throw Error("请先完成本项");
  const standard = (ok: boolean): Result => ({
    source: "standard",
    target: p.target,
    part,
    correct: ok,
    earned: Number(ok),
    possible: 1,
  });
  switch (p.kind) {
    case "number":
      return standard(
        Math.abs(units(value as string, p.base)! - units(p.answer)!) <= units(p.tolerance ?? "0")!,
      );
    case "text":
      return standard(
        p.accept.some((s) => normalize(s, p.foldCase) === normalize(value as string, p.foldCase)),
      );
    case "adjust":
      return standard(p.answer === value);
    case "connect": {
      const edges = (value as Connections).edges;
      return standard(
        p.answer.length === edges.length && p.answer.every((e) => edges.some((a) => sameEdge(p, e, a))),
      );
    }
    case "mark":
    case "select":
      return standard(
        equal(
          (value as number[]).slice().sort((a, b) => a - b),
          p.answer.slice().sort((a, b) => a - b),
        ),
      );
    case "sequence":
      return {
        ...standard(
          equal(
            (value as number[]).slice().sort((a, b) => a - b),
            faults(p),
          ),
        ),
        source: p.grader,
      };
    case "classify":
    case "place":
    case "match": {
      const earned = p.answer.filter((item, i) => item === (value as number[])[i]).length;
      return { ...standard(earned === p.answer.length), earned, possible: p.answer.length };
    }
    case "order":
    case "assemble":
      return standard(equal(p.answer, value));
    case "rubric":
    case "reveal":
    case "self-assess":
    case "recall": {
      if (p.kind === "rubric" || p.kind === "reveal" || (p.kind === "recall" && !p.criteria))
        return { ...standard(false), source: "review", possible: 0, earned: 0 };
      const rating = p.kind === "self-assess" ? (value as number) : (value as Reflection).rating!;
      return { ...standard(rating === 2), source: "self", earned: rating, possible: 2 };
    }
  }
}
export function grade(q: Composite, w: Work, exam = false): Result[] {
  if (!validWork(q, w, true, exam)) throw Error("缺少作答，未判定");
  return q.parts.map((p, i) => gradePart(p, w.values[i], i));
}
// Responses remain exact in Evidence. Avoid making leading whitespace or
// unusually long accepted answers occupy the entire review page.
function concise(raw: string) {
  const text = raw.trim().replace(/\s+/gu, " ");
  const glyphs = Array.from(text);
  return glyphs.length <= 160 ? text : glyphs.slice(0, 112).join("") + "…" + glyphs.slice(-40).join("");
}
// Use the same stable presentation in the editor, results, evidence and
// hand-in preview whenever an option contains the list delimiter itself.
export function choiceNames(p: Extract<Part, { kind: "select" | "order" | "assemble" }>): string[] {
  if (p.display || !p.options.some((s) => s.includes(p.kind === "select" ? "、" : "→"))) return p.options;
  return p.options.map((s, i) => i + 1 + "「" + s + "」");
}
export function sequenceDifference(p: Extract<Part, { kind: "order" | "assemble" }>, value: Reply) {
  const values = Array.isArray(value) ? value : [];
  const at = p.answer.findIndex((item, i) => item !== values[i]);
  if (at < 0)
    return values.length === p.answer.length
      ? ""
      : "第 " + (p.answer.length + 1) + " 位起多放了 " + (values.length - p.answer.length) + " 项";
  const names = choiceNames(p);
  return (
    "第 " +
    (at + 1) +
    " 位" +
    (values[at] === undefined ? "还没放" : "选了「" + names[values[at]] + "」") +
    "，应为「" +
    names[p.answer[at]] +
    "」"
  );
}
export function display(p: Part, value?: Reply): string {
  if (value === null) return "未作答";
  switch (p.kind) {
    case "text":
      return concise((value as string) ?? p.accept.join(" 或 "));
    case "number":
      return (
        concise(
          (value as string) ??
            Number(p.answer)
              .toString(p.base ?? 10)
              .toUpperCase(),
        ) + (p.unit ? " " + concise(p.unit) : "")
      );
    case "adjust":
      return typeof value === "string" ? "待修正　" + concise(value) : String(value ?? p.answer);
    case "reveal":
      return value === undefined ? p.reference : "已查看示例";
    case "self-assess":
      return value === undefined ? "个人自评" : ratings(p)[value as number];
    case "rubric":
      return value === undefined
        ? p.criteria.join("，")
        : (value as Reflection).revealed
          ? "都未做到"
          : "已勾 " + (value as Reflection).criteria.length + " / " + p.criteria.length + " 项";
    case "recall":
      if (!p.criteria) return value === undefined ? p.reference : concise((value as Reflection).text);
      return value
        ? (["还要复习", "想起一部分", "能独立说明"][(value as Reflection).rating!] ?? "待核对")
        : p.reference;
    case "sequence":
      return (
        "第 " +
        [...((value as number[] | undefined) ?? faults(p))]
          .sort((a, b) => a - b)
          .map((i) => i + 1)
          .join("、") +
        " 步"
      );
    case "connect":
      return ((value as Connections | undefined)?.edges ?? p.answer).map((e) => edgeName(p, e)).join("，");
    case "mark":
      return [...((value as number[] | undefined) ?? p.answer)]
        .sort((a, b) => a - b)
        .map((i) => (p.display ? "" : "第 " + (i + 1) + " 处 ") + p.segments[i])
        .join("，");
    case "place":
    case "classify":
      return ((value as number[] | undefined) ?? p.answer)
        .map(
          (n, i) =>
            (p.kind === "place" ? p.slots : p.items)[i] +
            " → " +
            (n < 0 ? "待选" : (p.kind === "place" ? p.items : p.categories)[n]),
        )
        .join("，");
    case "match":
      return ((value as number[] | undefined) ?? p.answer)
        .map((idx, i) => {
          const target = idx < 0 ? "待配对" : p.right[idx];
          return [...p.left, ...p.right].some((name) => /[→←↔，]/u.test(name))
            ? i + 1 + "「" + p.left[i] + "」配「" + target + "」"
            : p.left[i] + " → " + target;
        })
        .join("，");
    default:
      const names = choiceNames(p);
      return ((value as number[] | undefined) ?? p.answer)
        .map((i) => names[i])
        .join(p.kind === "select" ? "、" : " → ");
  }
}
