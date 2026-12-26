import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { compile, Diagnostic } from "../src/compile.ts";

const read = (path: string) => readFileSync(new URL("../../../" + path, import.meta.url), "utf8");
const lesson = "examples/virtual-memory/lectures/03-fifo";
const paragraph = JSON.parse(read(lesson + ".interactions.json"));
const structure = z.fromJSONSchema(JSON.parse(read("schemas/lecture-interactions.schema.json")));
const demo = compile(read(lesson + ".mdx")).blocks.find(b => b.kind === "fifo");
assert.ok(demo);
const stepCount = demo.sequence.length;

// 只为这段样文提供目标与能力表。M1 编译器不解析随文动作，也不装载扩展。
const target = z.literal("fifo-main");
const entry = z.union([
  z.string(),
  z.object({ kind: z.literal("term"), label: z.string() }),
  z.object({ kind: z.literal("set"), label: z.string(), target,
    parameter: z.literal("frames"), value: z.literal([3, 4]) }),
  z.object({ kind: z.literal("seek"), label: z.string(), target,
    step: z.int().max(stepCount) }),
  z.object({ kind: z.literal("highlight"), label: z.string(), target, part: z.literal("head") }),
  z.object({ kind: z.literal("widget"), label: z.string(), target: target.optional(),
    component: z.literal("fifo-traces"), version: z.literal("1.0.0") }),
]);
const sample = structure.pipe(z.array(entry));

test("随文样例在静态阅读时保留完整推理，不依赖运行组件", () => {
  const text = sample.parse(paragraph).map(span => typeof span === "string" ? span : span.label).join("");
  assert.equal(text, "采用 FIFO 时，如果发生缺页且页框已满，就换出队首的页面。看第 7 步。"
    + "装入页面 5 时，用三个页框会换出页面 4，用四个页框却会换出页面 1。"
    + "对比两条置换轨迹，下一步再读页面 1 时，前者命中，后者缺页。");
});

test("结构拒绝空文案、事件、样式、无效步号及隐式提交", () => {
  const seek = { kind: "seek", label: "第 7 步", target: "fifo-main", step: 7 };
  for (const change of [
    { label: " " }, { onClick: "submit()" }, { style: "red" }, { step: 0 }, { step: 1.5 },
    { target: "../other" }, { kind: "submit" },
  ]) assert.equal(structure.safeParse([{ ...seek, ...change }]).success, false);
  assert.throws(() => compile('这里看 <Widget component="fifo-traces" />。'), Diagnostic);
});

test("结构合法仍需检查实验、参数、范围、部位和扩展版本", () => {
  for (const part of [
    { kind: "seek", target: "other", step: 1 },
    { kind: "seek", step: stepCount + 1 },
    { kind: "set", parameter: "frames", value: 5 },
    { kind: "set", parameter: "frames", value: "4" },
    { kind: "set", parameter: "score", value: 4 },
    { kind: "highlight", part: "unknown" },
    { kind: "widget", component: "fifo-traces", version: "2.0.0" },
  ]) {
    const input = [{ label: "查看", target: "fifo-main", ...part }];
    assert.ok(structure.safeParse(input).success);
    assert.equal(sample.safeParse(input).success, false);
  }
});
