// The compiler emits plain data. Only these lesson nodes can select a host control.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unified } from "unified";
import parse from "remark-parse";
import mdx from "remark-mdx";
import { z } from "zod";
import type { Book, Block, Lecture, Question, Section } from "../../../apps/reader/src/learning/content.ts";
import { checkIndex, type LearningPath } from "./learning-path.ts";
import { compile } from "./compile.ts";

const parser = unified().use(parse).use(mdx);
const manifestSchema = new URL("../../../schemas/manifest.schema.json", import.meta.url);
const checkManifest = z.fromJSONSchema(JSON.parse(readFileSync(manifestSchema, "utf8")));
const id = z.string().regex(/^[a-z][a-z0-9.-]*$/);
const text = z.string().trim().min(1).max(1024).regex(/^[^<>\x00-\x1f]+$/);
const reflect = z.strictObject({ prompt: text, answer: text, criteria: z.array(text).min(1).max(6) });
const origin = { id, lecture: id, anchor: id, hint: text, feedback: z.array(text).min(2).max(6) };
export const materials = z.strictObject({
  author: text,
  subtitle: text,
  definitions: z.record(id, text),
  questions: z.array(z.union([
    z.strictObject({ ...origin, source: z.literal("03-fifo") }),
    z.strictObject({
      ...origin, prompt: text, options: z.array(text).min(2).max(6),
      correct: z.int().nonnegative(), explanation: text,
    }),
  ])),
  plans: z.array(z.strictObject({
    id, title: text,
    review: z.strictObject({ missed: id, variant: id }).optional(),
  })),
});

type Materials = z.output<typeof materials>;
type IndexedLecture = LearningPath["lectures"][number];
export type Source = {
  manifest: unknown;
  index: unknown;
  materials: unknown;
  lessons: Record<string, string>;
  fifoSample?: string;
};

function compileLesson(source: string, lecture: IndexedLecture, fifo: boolean): Lecture {
  const ast = parser.parse(source);
  const sections: Section[] = [];
  let headline = "";
  const anchors = new Set(lecture.sections?.map(s => s.anchor));
  const linked = new Set<string>();
  const controls: Block["kind"][] = [];
  for (const node of ast.children) {
    const where = lecture.id + ":" + node.position?.start.line;
    if (node.type === "heading") {
      const [title] = node.children;
      assert.ok(node.children.length === 1 && title.type === "text", where + " 标题只接受纯文本");
      if (!headline) {
        assert.equal(node.depth, 1, where + " 首行应为讲义主标题");
        headline = text.parse(title.value);
        continue;
      }
      assert.equal(node.depth, 2, where + " 请用二级标题标记教学段落");
      const [anchor, ...parts] = title.value.split(" ");
      const index = lecture.sections?.find(section => section.anchor === anchor);
      assert.ok(anchors.delete(anchor), where + " 段落锚点重复或未登记");
      sections.push({
        anchor, title: text.parse(parts.join(" ")), blocks: [],
        teaches: index?.teaches ?? [],
        references: index?.references ?? [],
      });
      continue;
    }
    const section = sections.at(-1);
    assert.ok(section, where + " 缺少段落锚点");
    if (node.type === "paragraph") {
      for (const child of node.children) {
        if (child.type === "text") continue;
        assert.ok(child.type === "strong" || child.type === "link", where + " 只接受文字、加粗和内部链接");
        assert.ok(child.children.length && child.children.every(c => c.type === "text"), where + " 需要纯文本");
        if (child.type === "link") {
          assert.ok(/^#[a-z][a-z0-9.-]*$/.test(child.url) && !child.title, where + " 只允许教材内部链接");
          const target = child.url.slice(1);
          const command = fifo && ["six", "three", "four", "end"].includes(target);
          assert.ok(command || section.references.includes(target), where + " 未声明的引用 " + target);
          if (!command) linked.add(section.anchor + "#" + target);
        }
      }
      const markdown = source.slice(node.position!.start.offset!, node.position!.end.offset!);
      section.blocks.push({ kind: "text", markdown: text.parse(markdown.replace(/\r?\n/g, " ")) });
      continue;
    }
    assert.ok(node.type === "mdxJsxFlowElement" && node.children.length === 0, where + " 不支持的语法");
    if (node.name === "Reflect") {
      const attrs: Record<string, unknown> = Object.create(null);
      for (const attr of node.attributes) {
        assert.ok(attr.type === "mdxJsxAttribute" && !Object.hasOwn(attrs, attr.name), where + " 属性无效或重复");
        const value = attr.value;
        assert.ok(value, where + " 缺少属性值");
        attrs[attr.name] = typeof value === "string" ? value : JSON.parse(value.value);
      }
      section.blocks.push({ kind: "reflect", ...reflect.parse(attrs) });
      continue;
    }
    assert.ok(fifo && node.attributes.length === 0, where + " 不支持的教具或参数");
    const kind = node.name === "Fifo" ? "fifo" : node.name === "Walkthrough" ? "walkthrough"
      : node.name === "Prediction" ? "prediction" : undefined;
    assert.ok(kind, where + " 未知组件");
    controls.push(kind);
    section.blocks.push({ kind });
  }
  assert.ok(sections.length && anchors.size === 0, lecture.id + " 正文缺少教学段落");
  for (const section of sections) {
    assert.ok(section.blocks.some(b => b.kind === "text"), section.anchor + " 缺少可读正文");
    for (const ref of section.references) {
      assert.ok(linked.has(section.anchor + "#" + ref), section.anchor + " 引用未出现在正文中 " + ref);
    }
  }
  if (fifo) assert.deepEqual(controls, ["fifo", "walkthrough", "prediction"], "FIFO 教具不完整");
  return { id: lecture.id, title: text.parse(lecture.title), headline, sections };
}

function exact(expected: string[], supplied: string[], label: string) {
  assert.deepEqual([...expected].sort(), [...supplied].sort(), label + " 身份不一致");
}

function question(
  data: Materials["questions"][number],
  item: NonNullable<LearningPath["questions"]>[number],
  sample: Source["fifoSample"],
): Question {
  // Reuse the assessment from the restricted M1 source, without importing any widget or author code.
  const details = () => {
    if (!("source" in data)) return data;
    assert.ok(sample, "缺少固定题目来源");
    const q = compile(sample).blocks.find(b => b.kind === "assessment" && b.id === item.id);
    assert.ok(q?.kind === "assessment" && q.target === item.targets[0], "样稿题目身份或目标不一致");
    return {
      prompt: text.parse(q.prompt), options: q.options.map(o => text.parse(o.text)),
      correct: q.options.findIndex(o => o.correct), explanation: text.parse(q.explanation),
    };
  };
  const { prompt, options, correct, explanation } = details();
  assert.ok(correct >= 0 && correct < options.length, item.id + " 正确选项越界");
  assert.equal(options.length, new Set(options).size, item.id + " 选项重复");
  assert.equal(options.length, data.feedback.length, item.id + " 选项与反馈不匹配");
  return {
    ...item, prompt, options, correct, explanation, feedback: data.feedback,
    hint: data.hint, lecture: data.lecture, anchor: data.anchor,
  };
}

export function compileBook(source: Source): Book {
  const manifest = checkManifest.parse(source.manifest) as { id: string; title: string; version: string };
  const index = checkIndex(source.index, manifest.id);
  const m = materials.parse(source.materials);
  exact(index.lectures.map(l => l.id), Object.keys(source.lessons), "讲义");
  exact(index.concepts.map(c => c.id), Object.keys(m.definitions), "概念");
  exact((index.questions ?? []).map(q => q.id), m.questions.map(q => q.id), "题目");
  exact((index.plans ?? []).map(p => p.id), m.plans.map(p => p.id), "计划");
  const lectures = index.lectures.map(l => {
    assert.ok(!l.teaches && l.sections?.length, l.id + " 原型正文需要分段讲解");
    return compileLesson(source.lessons[l.id], l, !!source.fifoSample && l.id === "replacement");
  });
  const concepts = index.concepts.map(c => ({ ...c, title: text.parse(c.title), definition: m.definitions[c.id] }));
  const teachingOrder = [...new Set(lectures.flatMap(l => l.sections.flatMap(s => s.teaches)))];
  exact(concepts.map(c => c.id), teachingOrder, "讲解范围");
  const questions = (index.questions ?? []).map(item => {
    const data = m.questions.find(q => q.id === item.id)!;
    const section = lectures.find(l => l.id === data.lecture)?.sections.find(s => s.anchor === data.anchor);
    assert.ok(section, item.id + " 无效题目来源");
    assert.equal(item.targets.length, 1, item.id + " 原型只支持单目标判定");
    const target = item.targets[0];
    const topic = concepts.find(c => c.id === target || c.objectives?.includes(target))!;
    assert.ok(section.teaches.includes(topic.id) || section.references.includes(topic.id), item.id + " 来源与目标无关");
    if (item.scope === "inline") {
      assert.ok(section.blocks.some(b => b.kind === "prediction"), item.id + " 缺少随文预测");
    }
    return question(data, item, source.fifoSample);
  });
  const inline = questions.filter(q => q.scope === "inline");
  const predictions = lectures.flatMap(l => l.sections.filter(s => s.blocks.some(b => b.kind === "prediction")));
  assert.equal(inline.length, predictions.length, "预测与随文题数量不一致");
  const plans = (index.plans ?? []).map(plan => {
    assert.ok(!["retry", "mistakes"].includes(plan.id) && !plan.id.startsWith("topic-"), plan.id + " 计划身份冲突");
    const info = m.plans.find(p => p.id === plan.id)!;
    if (info.review) {
      const { missed, variant } = info.review;
      assert.ok(plan.questions[0] === missed && plan.questions.length >= 3, plan.id + " 巩固题前需要间隔");
      const replacement = questions.find(q => q.id === variant);
      assert.ok(replacement?.scope === "standalone" && !plan.questions.includes(variant), plan.id + " 无效巩固题");
      assert.deepEqual(replacement.targets, questions.find(q => q.id === missed)!.targets, plan.id + " 巩固目标不一致");
    }
    return { ...plan, ...info };
  });
  // The explicit authored order always wins. Otherwise preserve the order of first
  // teaching among available concepts, placing prerequisites before their dependents.
  const path = index.path ?? [];
  if (!index.path) {
    const pending = new Set(teachingOrder);
    while (pending.size) {
      const concept = teachingOrder.find(id => pending.has(id) &&
        !concepts.find(c => c.id === id)!.requires?.some(prerequisite => pending.has(prerequisite)));
      assert.ok(concept, "无法安排先修顺序");
      path.push({ concept });
      pending.delete(concept);
    }
  }
  exact(teachingOrder, path.flatMap(n => "concept" in n ? [n.concept] : []), "地图");
  return {
    id: manifest.id, title: text.parse(manifest.title), version: text.parse(manifest.version),
    subtitle: m.subtitle, author: m.author, lectures, concepts, questions, plans, path,
  };
}
