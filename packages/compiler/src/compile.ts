import { unified } from "unified";
import parse from "remark-parse";
import mdx from "remark-mdx";
import math from "remark-math";
import type { Nodes } from "mdast";
import { z } from "zod";

const parser = unified().use(parse).use(mdx).use(math);
const id = z.string().regex(/^[a-z][a-z0-9.-]*$/);
const shape = {
  PageReplacement: z.strictObject({
    algorithm: z.literal("FIFO"),
    frames: z.union([z.literal(3), z.literal(4)]),
    sequence: z.array(z.int().min(0).max(99)).min(1).max(32),
  }),
  Cite: z.strictObject({ ref: id, label: z.string().trim().min(1) }),
  Figure: z.strictObject({ asset: z.literal("fifo-queue"), alt: z.string().trim().min(1) }),
  Assessment: z.strictObject({}),
  Choice: z.strictObject({ id, target: id }),
  Option: z.strictObject({ correct: z.boolean().default(false) }),
  Explanation: z.strictObject({}),
  Compare: z.strictObject({}),
  Pane: z.strictObject({ title: z.string().trim().min(1) }),
};
type Element = Extract<Nodes, { type: "mdxJsxTextElement" | "mdxJsxFlowElement" }>;
type Loc = { position?: { start: { line: number; column: number } } };
export class Diagnostic extends Error {
  code: string;
  line: number;
  column: number;
  constructor(code: string, loc: Loc, message: string) {
    super(message);
    this.code = code;
    this.line = loc.position?.start.line ?? 1;
    this.column = loc.position?.start.column ?? 1;
  }
}

function fail(n: Loc, msg: string): never {
  throw new Diagnostic("INVALID_NODE", n, msg);
}

function props<K extends keyof typeof shape>(n: Nodes, tag: K): z.output<(typeof shape)[K]> {
  if (!isElement(n) || n.name !== tag) return fail(n, "此处需要 " + tag);
  const values: Record<string, unknown> = Object.create(null);
  for (const attr of n.attributes) {
    if (attr.type !== "mdxJsxAttribute") return fail(attr, "禁止展开属性");
    if (Object.hasOwn(values, attr.name)) return fail(attr, "属性重复");
    const v = attr.value;
    if (v == null || typeof v === "string") values[attr.name] = v ?? true;
    else {
      try {
        values[attr.name] = JSON.parse(v.value);
      } catch {
        throw new Diagnostic("DYNAMIC_VALUE", attr, "只允许静态 JSON 属性");
      }
    }
  }
  const result = shape[tag].safeParse(values);
  if (!result.success) return fail(n, result.error.issues[0].message);
  return result.data as z.output<(typeof shape)[K]>;
}

function isElement(n: Nodes): n is Element {
  return n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement";
}

// The same option may be a flow node or text-level JSX inside a paragraph.
function children(n: Nodes): Nodes[] {
  if (!isElement(n)) return fail(n, "预期教学组件");
  const nodes: Nodes[] = [];
  for (const child of n.children) {
    if (child.type === "paragraph") nodes.push(...child.children);
    else nodes.push(child);
  }
  return nodes.filter((c) => c.type !== "text" || c.value.trim());
}

function textOf(n: Nodes) {
  const parts = children(n);
  if (parts.length !== 1 || parts[0].type !== "text") return fail(n, "需要一段纯文本");
  return parts[0].value.trim();
}

function assessment(n: Element) {
  props(n, "Assessment");
  const outer = children(n);
  if (outer.length !== 1) return fail(n, "M1 仅支持一道单选题");
  const choice = outer[0];
  const info = props(choice, "Choice");
  const [first, ...rest] = children(choice);
  if (first?.type !== "text") return fail(choice, "缺少题干");
  const explanation = rest.pop();
  if (!explanation) return fail(choice, "缺少解析");
  props(explanation, "Explanation");
  const options = rest.map((o) => ({ ...props(o, "Option"), text: textOf(o) }));
  if (options.length < 2 || options.filter((o) => o.correct).length !== 1)
    return fail(choice, "需要至少两个选项和一个正确答案");
  return {
    kind: "assessment" as const,
    ...info,
    prompt: first.value.trim(),
    options,
    explanation: textOf(explanation),
  };
}

function compare(n: Element) {
  props(n, "Compare");
  const panes = children(n).map((p) => {
    const { title } = props(p, "Pane");
    const parts = children(p);
    if (parts.length !== 1 || parts[0].type !== "code") return fail(p, "需要一个代码块");
    return { title, code: parts[0].value };
  });
  if (panes.length !== 2) return fail(n, "对照需要两栏");
  return { kind: "compare" as const, panes };
}

function block(n: Nodes, source: string) {
  if (n.type === "heading" || n.type === "paragraph") {
    for (const c of n.children) {
      if (c.type !== "text" && c.type !== "inlineMath" && c.type !== "inlineCode")
        return fail(c, "只支持文字、行内代码和公式");
    }
    // Preserve validated Markdown for NSH TextView. No HTML or external resources.
    return {
      kind: "markdown" as const,
      value: source.slice(n.position!.start.offset, n.position!.end.offset),
    };
  }
  if (!isElement(n)) return fail(n, "禁止的 MDX 节点 " + n.type);
  if (n.name === "Assessment") return assessment(n);
  if (n.name === "Compare") return compare(n);
  if (children(n).length) return fail(n, "此组件不接受子节点");
  switch (n.name) {
    case "PageReplacement":
      return { kind: "fifo" as const, ...props(n, n.name) };
    case "Cite":
      return { kind: "cite" as const, ...props(n, n.name) };
    case "Figure":
      return { kind: "figure" as const, ...props(n, n.name) };
    default:
      return fail(n, "未知组件 " + n.name);
  }
}

export function compile(source: string) {
  let ast;
  try {
    ast = parser.parse(source);
  } catch (error) {
    const { line, column } = error as { line?: number; column?: number };
    throw new Diagnostic(
      "SYNTAX",
      { position: { start: { line: line ?? 1, column: column ?? 1 } } },
      String(error),
    );
  }
  const ids = new Set<string>();
  const blocks = ast.children.map((n) => {
    const b = block(n, source);
    if (b.kind === "assessment") {
      if (ids.has(b.id)) return fail(n, "题目 ID 重复");
      ids.add(b.id);
    }
    const { line, column } = n.position!.start;
    return { line, column, ...b };
  });
  return { format: "lectio-m1" as const, blocks };
}
