import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile, Diagnostic } from "../src/compile.ts";

const sample = readFileSync(
  new URL("../../../examples/virtual-memory/lectures/03-fifo.mdx", import.meta.url),
  "utf8",
);
test("中文讲义保留题目、引用、公式、图、代码栏、静态属性与源位置", () => {
  const { blocks } = compile(sample);
  assert.deepEqual(
    blocks.filter((b) => b.kind !== "markdown").map((b) => b.kind),
    ["fifo", "figure", "compare", "cite", "assessment"],
  );
  assert.ok(blocks.some((b) => b.kind === "markdown" && b.value.includes("$9/12")));
  const demo = blocks.find((b) => b.kind === "fifo");
  assert.equal(demo?.sequence.length, 12);
  assert.equal(demo?.line, sample.split("\n").findIndex((s) => s.startsWith("<PageReplacement")) + 1);
  assert.equal(blocks.find((b) => b.kind === "assessment")?.options[1].correct, true);
  assert.deepEqual(compile(sample), { format: "lectio-m1", blocks });
});
test("诊断动态属性的位置", () => {
  assert.throws(
    () => compile("一段文字\n\n<PageReplacement frames={getValue()} />"),
    (e: unknown) =>
      e instanceof Diagnostic && e.line === 3 && e.column === 18 && e.code === "DYNAMIC_VALUE",
  );
});
test("默认拒绝表达式、脚本、未知组件、自由样式和跨域图片", () => {
  for (const source of [
    'import X from "x"',
    "export const n = 3",
    "{1+1}",
    "正文 {secret}",
    "<script>1</script>",
    "<Foo />",
    "<Cite {...props} />",
    '<Cite ref="a" label="x" style="s" />',
    '<Cite ref="a" ref="b" label="x" />',
    "![alt](https://example.invalid)",
    '<PageReplacement algorithm="FIFO" frames={3} sequence={[1,2+3]} />',
    '<PageReplacement algorithm="FIFO" frames={3} sequence={[]} />',
    "<Assessment>",
    "<Assessment><Choice /></Assessment>",
  ]) {
    assert.throws(() => compile(source), Diagnostic, source);
  }
});
test("嵌套内容、选项唯一性、测评身份都需校验", () => {
  for (const source of [
    sample.replace("是</Option>", "{1}</Option>"),
    sample.replace("Option correct", "Option"),
    sample.replace("<Option>是", "<Option correct>是"),
    sample + "\n" + sample,
  ]) {
    assert.throws(() => compile(source), Diagnostic);
  }
});
