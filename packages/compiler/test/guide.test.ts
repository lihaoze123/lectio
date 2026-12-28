// What the writing guide says has to be so: its parameters and its examples.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guide, parameters, within } from "../src/guide.ts";
import { buildLesson, LessonError } from "../src/lesson.ts";

const text = readFileSync(guide, "utf8");
const dir = mkdtempSync(join(tmpdir(), "lectio-guide-"));
after(() => rmSync(dir, { recursive: true }));

test("说明里的参数和代码一致，每个组件都写了用途", () => {
  const list = parameters();
  assert.equal(within(text, list), text, "参数变了，请运行 npm run guide --prefix packages/compiler");
  const told = text.replace(/```text[\s\S]*?```/, "");
  for (const [, name] of list.matchAll(/^<(\w+)>/gm)) assert.ok(told.includes("`<" + name + ">`"), "没有说明 <" + name + "> 做什么用");
});
test("说明里的例子都编译得过，错例都报错", async () => {
  const all = [...text.matchAll(/^````mdx( 错)?\n([\s\S]*?)^````$/gm)];
  assert.ok(all.length >= 8);
  await Promise.all(
    all.map(async ([, wrong, source], i) => {
      const path = join(dir, "e" + i + ".mdx");
      writeFileSync(path, source);
      const got = await buildLesson(path).then(() => undefined, (e) => (e instanceof LessonError ? e.message : Promise.reject(e)));
      if (wrong) assert.ok(got, "没有报错：\n" + source);
      else assert.equal(got, undefined, source);
    }),
  );
});
