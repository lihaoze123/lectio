import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { checkIndex, type LearningPath } from "../src/learning-path.ts";
import { compile } from "../src/compile.ts";

const read = (path: string) => readFileSync(new URL("../../../" + path, import.meta.url), "utf8");
const root = "examples/virtual-memory/";
const structure = z.fromJSONSchema(JSON.parse(read("schemas/learning-path.schema.json")));
const manifest = JSON.parse(read(root + "manifest.json"));

const fixture: LearningPath = JSON.parse(read(root + "learning-path.json"));
const check = (data: LearningPath) => checkIndex(data, manifest.id);

test("目录、学习路径和固定样稿的题目共用概念身份", () => {
  check(fixture);
  assert.equal(fixture.lectures.length, 4);
  const question = compile(read(root + "lectures/03-fifo.mdx")).blocks.find(b => b.kind === "assessment");
  assert.ok(question);
  const item = fixture.questions?.find(q => q.id === question.id);
  assert.deepEqual(item?.targets, [question.target]);
  assert.equal(item?.scope, "standalone");
  assert.ok(fixture.plans?.some(p => p.questions.includes(question.id)));
  check({ ...fixture, path: undefined, questions: undefined, plans: undefined });
});

test("同一概念可在两节教授，引用缺页中断不等于教授它", () => {
  const taughtBy = (id: string) => fixture.lectures.filter(l =>
    l.teaches?.includes(id) || l.sections?.some(s => s.teaches?.includes(id))).map(l => l.id);
  assert.deepEqual(taughtBy("locality"), ["intro", "working-set"]);
  assert.deepEqual(taughtBy("page-fault"), ["paging"]);
  const fifo = fixture.lectures.find(l => l.id === "replacement")?.sections?.find(s => s.anchor === "queue");
  assert.ok(fifo?.teaches?.includes("fifo") && fifo.references?.includes("page-fault"));
});

test("结构拒绝意外代码、个人掌握度和歧义节点", () => {
  for (const field of [{ onClick: "submit()" }, { mastery: 1 }, { plan: "fifo-review" }]) {
    assert.equal(structure.safeParse({ ...fixture, path: [{ concept: "fifo", ...field }] }).success, false);
  }
});

test("相关关系可成环，先修与包含关系分别拒绝环", () => {
  for (const kind of ["related", "requires", "partOf"] as const) {
    const data = structuredClone(fixture);
    data.concepts.find(c => c.id === "fifo")![kind] = ["lru"];
    data.concepts.find(c => c.id === "lru")![kind] = ["fifo"];
    if (kind === "related") check(data);
    else assert.throws(() => check(data), /关系成环/);
  }
});

test("拒绝重复身份、悬空引用和将依赖原文的题收入固定计划", () => {
  assert.throws(() => check({ ...fixture, lectures: [...fixture.lectures, fixture.lectures[0]] }), /重复身份/);
  assert.throws(() => check({ ...fixture, path: [{ concept: "absent" }] }), /无效地图节点/);
  assert.throws(() => check({ ...fixture, path: [{ plan: "absent" }] }), /无效练习计划/);
  const bad = structuredClone(fixture);
  bad.plans![0].questions.push("fifo-current");
  assert.throws(() => check(bad), /题目不能独立抽取/);
  const dangling = structuredClone(fixture);
  dangling.questions![0].targets = ["absent"];
  assert.throws(() => check(dangling), /无效考察目标/);
});
