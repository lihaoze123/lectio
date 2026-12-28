// What stands in running text: formulas, notes, warnings, worked examples, captions.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLesson, buildSdk, LessonError } from "../src/lesson.ts";
import { tryOut } from "../src/trial.ts";

const dir = mkdtempSync(join(tmpdir(), "lectio-text-"));
after(() => rmSync(dir, { recursive: true }));
let count = 0;
const build = (source: string) => {
  const path = join(dir, "t" + ++count + ".mdx");
  writeFileSync(path, source);
  return buildLesson(path);
};
const says = async (source: string, line: number, words: RegExp) => {
  const got = await build(source).then(() => [], (error) => (error instanceof LessonError ? error.problems : Promise.reject(error)));
  assert.ok(got.some((p) => p.line === line && words.test(p.message)), source + "\n" + JSON.stringify(got));
};
const tree = async (source: string) => (await tryOut(await buildSdk(), (await build(source)).program, [])).trees[0].map((n) => ({ type: n.type, ...(n.props as object) })) as { type: string; [name: string]: unknown }[];

test("公式写在行内或单独一行，图形在编译时排好", async () => {
  const built = await build("因为 $4096 = 2^{12}$，所以\n\n$$\n0.9 \\times 110 + 0.1 \\times 210 = 120\n$$\n\n$$ T = h\\,t + (1 - h)\\,2t $$");
  assert.deepEqual(Object.keys(built.manifest.formulas).map((k) => k.match(/^\$+/)![0]), ["$$", "$$", "$"]);
  const formulas = Object.values(built.manifest.formulas).slice(0, 2);
  // A line may end before a sum or a relation, never inside a product or brackets.
  assert.deepEqual(formulas.map((f) => f.terms.map((x) => x.sign)), [[undefined, "+", "="], [undefined, "=", "+"]]);
  assert.deepEqual(built.manifest.text.map((p) => p.text), ["因为 …，所以"]);
  assert.ok(built.handout.some((n) => n.type === "Formula" && n.props.plan));
  assert.ok(JSON.stringify(built.handout[0]).includes('"math":{"paths"'));
  assert.equal((await tree("设 $h$ 是命中率，价格是 \\$5。"))[0].markdown, "设 $h$ 是命中率，价格是 \\$5。");
});
test("公式写错时指出是哪一行", async () => {
  await says("一句\n\n$$\n\\foo{1}\n$$", 3, /不支持命令.*foo/);
  await says("一句 $\\text{命中}$", 1, /行内公式/);
  await says("# 求 $x$", 1, /标题.*公式/);
});
test("脚注按先后编号，集中放在最后，链接只能是网址", async () => {
  const source = "先[^b]，后[^a]，再[^b]。\n\n[^a]: 甲书第 2 章\n[^b]: [乙书](https://example.com/a_(b)) 第 1 章";
  const [prose, notes] = await tree(source);
  assert.equal(prose.markdown, "先[1](#note=1)，后[2](#note=2)，再[1](#note=1)。");
  assert.deepEqual(notes, { type: "Notes", items: ["[乙书](<https://example.com/a_(b)>) 第 1 章", "甲书第 2 章"] });
  const { handout } = await build(source);
  assert.deepEqual(handout.at(-1)!.props.items, [[{ runs: [{ text: "乙书", url: "https://example.com/a_(b)" }, { text: " 第 1 章" }] }], [{ runs: [{ text: "甲书第 2 章" }] }]]);
  await says("一句[^x]。", 1, /没有写脚注 \[\^x\]/);
  await says("一句。\n\n[^x]: 没人用", 3, /没有用到/);
  await says("一句[^x]。\n\n[^x]: [坏](javascript:alert)", 3, /https/);
  await says("看[这里](https://example.com)。", 1, /脚注/);
});
test("例题依次是题目、步骤和结果，提醒只放文字", async () => {
  const all = 'import { Board, Example, Pitfall } from "lectio";\n\n';
  assert.deepEqual(await tree(all + "<Example>\n  要多久？\n\n  1. 先加，$1 + 100$。\n  2. 再乘。\n\n  一共 101。\n</Example>\n\n<Pitfall>\n  不等于**缺页**。\n</Pitfall>"), [
    { type: "Example", question: "要多久？", steps: ["先加，$1 + 100$。", "再乘。"], result: "一共 101。" },
    { type: "Pitfall", markdown: "不等于**缺页**。" },
  ]);
  await says(all + "<Example>\n  只有题目\n</Example>", 3, /依次写/);
  await says(all + "<Pitfall>\n  ```c\n  a();\n  ```\n</Pitfall>", 3, /只能写文字/);
  await says(all + "<Board>\n  说明\n\n  <Pitfall>错</Pitfall>\n</Board>", 6, /直接写在正文里/);
});
test("图可以带一句图注", async () => {
  const [picture] = await tree('import { Drawing } from "lectio";\n\n<Drawing alt="图" caption="一个方框">\n  <svg viewBox="0 0 10 10"><rect width="5" height="5" /></svg>\n</Drawing>');
  assert.equal(picture.caption, "一个方框");
});
