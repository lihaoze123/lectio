// Needs target/debug/lectio-lesson-vm: cargo build -p lectio-lesson-vm. In a real browser: scripts/check-vite.sh.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastly, names, redo, remember, type Did, type Event } from "../preview/replay.ts";
import { buildLesson, buildSdk } from "../src/lesson.ts";
import { Trial, type Turn } from "../src/trial.ts";
import { UNLISTED, Workshop } from "../src/workshop.ts";

const dir = mkdtempSync(join(tmpdir(), "lectio-preview-"));
after(() => rmSync(dir, { recursive: true }));
const save = (name: string, text: string) => writeFileSync(join(dir, name), text);
const tool = (before = "", step = 1) => `import { Board, Button, Slider, Step, Steps, Text, signal } from "lectio";

export const n = signal(0);
export const v = signal(1);

# 数一数

${before}

<Board name="walk">
  看。

  <Text>{"数到 " + n.value + "，调到 " + v.value}</Text>
  <Slider label="量" min={1} max={9} value={v.value} onChange={(x) => { v.value = x; }} />
  <Button onPress={() => { n.value += ${step}; }}>加</Button>
  <Steps name="way"><Step id="a">一</Step><Step id="b">二</Step><Step id="c">三</Step></Steps>
</Board>
`;
async function run(name: string) {
  const { program } = await buildLesson(join(dir, name));
  const trial = new Trial();
  const send = async (value: object) => {
    const turn = await trial.send(value);
    if ("error" in turn) throw Error(turn.error);
    return turn as Exclude<Turn, { error: string }>;
  };
  return { first: await send({ sdk: await buildSdk(), program }), send, close: () => trial.close() };
}
const call = (tree: Turn & object, key: string): Event => ({ call: [...names((tree as { tree: never[] }).tree)].find(([, k]) => k.includes(key))![0] });

test("前面加了内容，操作仍认得原来的按钮", async () => {
  save("a.mdx", tool());
  const a = await run("a.mdx");
  const log: Did[] = [];
  let turn = a.first;
  for (const [key, ...args] of [["Button"], ["onNext"], ["Slider", 7], ["Button"], ["onNext"]] as [string, ...number[]][]) {
    const event = { ...call(turn, key), args } as Event;
    log.push(remember(turn.tree, event)!);
    turn = await a.send(event);
  }
  a.close();
  assert.match(JSON.stringify(turn.tree), /数到 2，调到 7/);
  save("a.mdx", tool("多一段。\n\n1. 一条\n2. 两条", 10));
  const b = await run("a.mdx");
  const again = await redo(b.first, log, b.send);
  b.close();
  assert.match(JSON.stringify(again!.tree), /数到 20，调到 7.*"text":"三"/);
  assert.equal(lastly(log), "在“walk”里点“下一步”，第 2 次时");
});
test("按钮没有了就不硬做", async () => {
  save("b.mdx", "# 空\n\n什么也没有。\n");
  const b = await run("b.mdx");
  assert.equal(await redo(b.first, [{ key: "walk/Button//onPress/1" }], b.send), undefined);
  b.close();
});
test("保存、出错、改好、新建和删除", async () => {
  const home = join(dir, "book");
  mkdirSync(home);
  const put = (name: string, text: string) => writeFileSync(join(home, name), text);
  put("one.mdx", 'import { Count } from "./tool";\nimport { Board } from "lectio";\n\n# 第一节\n\n<Board>\n  看。\n\n  <Count />\n</Board>\n');
  put("one.practice.mdx", 'import { Reveal, Right } from "lectio";\n\n## 第一节\n\n正文。\n');
  put("tool.tsx", 'import { Text } from "lectio";\nexport const Count = () => <Text>一</Text>;\n');
  put("two.mdx", "# 第二节\n\n还没排。\n");
  const shop = new Workshop(home);
  await shop.touch();
  assert.deepEqual(shop.faults().map((f) => f.file), ["book.json"]);
  put("book.json", JSON.stringify({ id: "x", title: "书", version: "1.0.0", authors: ["我"], chapters: [{ title: "一", lessons: [{ file: "one.mdx" }] }] }));
  await shop.touch("book.json");
  assert.deepEqual(shop.faults(), []);
  let book = shop.book();
  assert.deepEqual(book.chapters.map((c) => [c.title, ...c.lessons.map((l) => l.title)]), [["一", "第一节", "练习"], [UNLISTED, "第二节"]]);
  // A mistake in the tool belongs to the lesson that uses it, and the old one stays.
  const program = book.lessons.one.program;
  put("tool.tsx", 'import { Text } from "lectio";\nexport const Count = () => <Text>{nope.x}</Text>;\n');
  await shop.touch("tool.tsx");
  const [fault] = shop.faults();
  assert.deepEqual([fault.file, fault.line, fault.source, fault.of], ["tool.tsx", 2, "export const Count = () => <Text>{nope.x}</Text>;", ["one"]]);
  assert.equal(shop.book().lessons.one.program, program);
  put("tool.tsx", 'import { Text } from "lectio";\nexport const Count = () => <Text>二</Text>;\n');
  await shop.touch("tool.tsx");
  assert.deepEqual(shop.faults(), []);
  assert.notEqual(shop.book().lessons.one.program, program);
  put("book.json", "{");
  rmSync(join(home, "two.mdx"));
  await shop.touch("book.json", "two.mdx");
  book = shop.book();
  assert.deepEqual([shop.faults().map((f) => f.file), book.title, book.chapters.length], [["book.json"], "书", 1]);
});
test("别的讲义里已经有的知识点，指到后写的那一行", async () => {
  const home = join(dir, "twice");
  mkdirSync(home);
  const lesson = (name: string, id: string) => writeFileSync(join(home, name), 'import { Point } from "lectio";\n\n# ' + name + '\n\n<Point id="' + id + '" />\n');
  lesson("a.mdx", "p");
  lesson("b.mdx", "p");
  writeFileSync(join(home, "book.json"), JSON.stringify({ id: "x", title: "书", version: "1.0.0", authors: ["我"], chapters: [{ title: "一", lessons: [{ file: "a.mdx" }, { file: "b.mdx" }] }] }));
  const shop = new Workshop(home);
  await shop.touch();
  assert.deepEqual(shop.faults().map((f) => [f.file, f.line, f.source, f.of]), [["b.mdx", 5, '<Point id="p" />', ["b"]]]);
  lesson("b.mdx", "q");
  await shop.touch("b.mdx");
  assert.deepEqual([shop.faults(), shop.notices()], [[], []]);
});
test("点了才出错，指到那一行", async () => {
  const home = join(dir, "stop");
  mkdirSync(home);
  writeFileSync(join(home, "stop.mdx"), 'import { Board, Button } from "lectio";\n\n# 停\n\n<Board name="b">\n  看。\n\n  <Button onPress={() => {\n    throw Error("坏了");\n  }}>按</Button>\n</Board>\n');
  const shop = new Workshop(home);
  await shop.touch();
  await shop.stopped("stop", [{ key: "b/Button//onPress/1" }]);
  const fault = shop.faults().find((f) => f.file === "stop.mdx")!;
  assert.equal(fault.message, "在“b”里按按钮时出错：坏了");
  assert.equal(fault.line, 9);
  await shop.stopped("stop");
  assert.equal(shop.faults().some((f) => f.file === "stop.mdx"), false);
});
