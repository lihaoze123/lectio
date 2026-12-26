import test from "node:test";
import assert from "node:assert/strict";
import { compileBook, materials } from "../src/book.ts";
import { fixture } from "../src/learning.ts";
import { checkIndex } from "../src/learning-path.ts";
import { compile } from "../src/compile.ts";

function vm() {
  const source = fixture("virtual-memory");
  return {
    ...source,
    index: checkIndex(source.index, "lectio.virtual-memory"),
    materials: materials.parse(source.materials),
  };
}

test("每个学习节点都有讲解与独立题，局部目标可追溯到来源段落", () => {
  const book = compileBook(vm());
  assert.equal(book.lectures.length, 4);
  assert.equal(book.concepts.length, 12);
  assert.equal(book.path.length, 13);
  const sections = book.lectures.flatMap(l => l.sections);
  for (const c of book.concepts) {
    assert.ok(sections.some(s => s.teaches.includes(c.id)));
    assert.ok(book.questions.some(q => q.scope === "standalone"
      && q.targets.some(t => t === c.id || c.objectives?.includes(t))));
  }
  assert.deepEqual(sections.filter(s => s.teaches.includes("locality")).map(s => s.anchor), ["patterns", "window"]);
  const queue = sections.find(s => s.anchor === "queue")!;
  assert.ok(queue.references.includes("page-fault") && !queue.teaches.includes("page-fault"));
  assert.ok(queue.blocks.some(b => b.kind === "text" && b.markdown.includes("[缺页中断](#page-fault)")));
  assert.deepEqual(sections.flatMap(s => s.blocks.filter(b => b.kind !== "text" && b.kind !== "reflect").map(b => b.kind)),
    ["fifo", "walkthrough", "prediction"]);
  assert.ok(sections.at(-1)!.blocks.some(b => b.kind === "reflect" && b.criteria.length >= 2));
});

test("第二册省略显式路径，按讲解和建议先修生成地图，不带入 FIFO", () => {
  const source = fixture("binary");
  const book = compileBook(source);
  assert.deepEqual(book.path, [{ concept: "place" }, { concept: "capacity" }]);
  assert.equal(book.questions.length, 2);
  assert.ok(!JSON.stringify(book).includes("fifo"));
  const index = checkIndex(source.index, book.id);
  delete index.concepts[1].requires;
  index.concepts[0].requires = ["capacity"];
  assert.deepEqual(compileBook({ ...source, index }).path, book.path.slice().reverse());
});

test("固定计划复用 M1 题面、选项、判定与解析，综合计划只声明一个同目标变体", () => {
  const source = vm();
  const book = compileBook(source);
  const original = compile(source.fifoSample!).blocks.find(b => b.kind === "assessment")!;
  const item = book.questions.find(q => q.id === original.id)!;
  assert.equal(item.prompt, original.prompt);
  assert.deepEqual(item.options, original.options.map(o => o.text));
  assert.equal(item.correct, original.options.findIndex(o => o.correct));
  assert.equal(item.explanation, original.explanation);
  const [fixed, adaptive] = book.plans;
  assert.deepEqual(fixed.questions, ["fifo-victim", original.id]);
  assert.equal(fixed.review, undefined);
  assert.equal(adaptive.questions.length, 4);
  assert.deepEqual(adaptive.review, { missed: "fifo-victim", variant: "fifo-victim-alt" });
});

test("拒绝正文导入、可执行表达式、脚本、内联样式、外链和嵌套内容", () => {
  for (const fragment of [
    'import Widget from "./widget"', "{process.exit()}", '<Fifo onClick="send()" />',
    "<script>run()</script>", '<View style="absolute" />', "[页面](https://example.com)",
    "![图片](file:///etc/hosts)", "外部[链接](javascript:run)", "嵌套**{run()}**",
    '<Reflect prompt="问题" answer="答案" criteria={getCriteria()} />',
    '<Reflect prompt="问题" answer="答案" criteria={["条件"]} style="red" />',
    "<Unknown />", "<Fifo><Child /></Fifo>",
  ]) {
    const source = vm();
    source.lessons.replacement += "\n\n" + fragment;
    assert.throws(() => compileBook(source), fragment);
  }
});

test("拒绝悬空链接、锚点、题目来源、章节或定义缺失", () => {
  const mutations: ((source: ReturnType<typeof vm>) => void)[] = [
    s => { s.lessons.replacement = s.lessons.replacement.replace("#page-fault", "#fifo"); },
    s => { s.lessons.replacement = s.lessons.replacement.replace("[缺页中断](#page-fault)", "缺页中断"); },
    s => { s.lessons.paging = s.lessons.paging.replace("## fault", "## translation"); },
    s => { s.materials.questions[0].anchor = "absent"; },
    s => { s.materials.questions[0].lecture = "intro"; },
    s => { delete s.lessons.paging; },
    s => { delete s.materials.definitions.locality; },
    s => { s.index.path!.pop(); },
    s => { s.index.path!.push({ plan: "fifo-review" }); },
  ];
  for (const mutate of mutations) {
    const source = vm();
    mutate(source);
    assert.throws(() => compileBook(source));
  }
});

test("拒绝越界判定、反馈错位、重复选项、脚本评分及无效巩固条件", () => {
  for (const change of [
    { correct: -1 }, { correct: 3 }, { correct: 0.5 }, { correct: "1" },
    { options: ["重复", "重复", "不同"] }, { feedback: ["错", "对"] },
    { grader: "submit()" }, { hint: "<script/>" }, { score: 2 },
  ]) {
    const source = vm();
    Object.assign(source.materials.questions[0], change);
    assert.throws(() => compileBook(source));
  }
  for (const variant of ["fifo-current", "fifo-victim", "future", "missing"]) {
    const source = vm();
    source.materials.plans[1].review!.variant = variant;
    assert.throws(() => compileBook(source));
  }
});
