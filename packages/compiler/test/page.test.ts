// What leaves the compiler for paper, and the check an exported page makes itself.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checker } from "../../../apps/reader/playground/compose/check.ts";
import type { Figure, Paper } from "../src/handout.ts";
import { buildLesson } from "../src/lesson.ts";
import { pack } from "../src/pack.ts";
import { words } from "../src/words.ts";

const dir = mkdtempSync(join(tmpdir(), "lectio-page-"));
after(() => rmSync(dir, { recursive: true }));
let count = 0;
const print = (source: string) => {
  const path = join(dir, "p" + ++count + ".mdx");
  writeFileSync(path, source);
  return buildLesson(path);
};
const all = (nodes: Paper[], type: string): Paper[] => nodes.flatMap((n) => [...(n.type === type ? [n] : []), ...all(n.children, type)]);
const figures = (node: Paper) => node.props.figures as Figure[];
const said = (nodes: Paper[]) => JSON.stringify(nodes);

test("网页自己的核对和沙盒的判断一致", () => {
  const check = checker(...words());
  const cases = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../crates/lesson-vm/tests/turns.json"), "utf8")) as { refused: string | null; tree: unknown }[];
  for (const { refused, tree } of cases) {
    const run = () => check(JSON.stringify({ tree, problems: [] }));
    if (refused) assert.throws(run, Error, refused);
    else run();
  }
  for (const bad of ["null", "[]", '{"tree":[]}', '{"tree":[],"problems":[],"more":1}', "x"]) assert.throws(() => check(bad), Error, bad);
});

const steps = `<Step id="a">第一步</Step><Step id="b">第二步</Step><Step id="c">第三步</Step>`;
const walk = (more: string, board = "") => `import { Board, Step, Steps, Text, signal } from "lectio";

export const at = signal("a");

<Board name="w"${board}>
  走一遍

  <Text>在 {at}</Text>
  <Steps value={at}${more}>${steps}</Steps>
</Board>
`;
test("分步演示默认印最后一步，下面列出每一步", async () => {
  const { handout, notices } = await print(walk(""));
  const [board] = all(handout, "Board");
  assert.equal(figures(board).length, 1);
  assert.match(said(figures(board)[0].children), /在 c/);
  assert.deepEqual(board.props.steps, ["第一步", "第二步", "第三步"]);
  assert.deepEqual(notices, []);
});
test("Steps 的 handout 印指定的几步，写错的名字会报出来", async () => {
  const [board] = all((await print(walk(' handout={["a", "c"]}'))).handout, "Board");
  assert.deepEqual(figures(board).map((f) => f.step), [1, 3]);
  assert.match(said(figures(board)[0].children), /在 a/);
  assert.match(said(figures(board)[1].children), /在 c/);
  await assert.rejects(print(walk(' handout={["z"]}')), /没有 “z” 这一步/);
});
test("Board 的 handout 每个函数摆好一幅，互不影响", async () => {
  const slider = (more: string) => `import { Board, Slider, Text, signal } from "lectio";

export const n = signal(1);

<Board name="s"${more}>
  拖一拖

  <Text>现在是 {n}</Text>
  <Slider label="数量" min={1} max={9} value={n.value} onChange={(v) => { n.value = v; }} />
</Board>
`;
  const { handout, notices } = await print(slider(" handout={[() => { n.value += 1; }, () => { n.value += 5; }]}"));
  assert.deepEqual(figures(all(handout, "Board")[0]).map((f) => f.caption), ["数量：2", "数量：6"]);
  assert.deepEqual(notices, []);
  const plain = await print(slider(""));
  assert.deepEqual(figures(all(plain.handout, "Board")[0]).map((f) => f.caption), ["数量：1"]);
  assert.match(plain.notices.join(), /没有写 handout/);
});
test("答案和答对以后才出现的内容都放在题目后面，不在正文里", async () => {
  const { handout, manifest } = await print(`import { Handout, Pick, Right, Screen, Show, solved } from "lectio";

<Screen>只在屏幕上。</Screen>
<Handout>只在纸上。</Handout>

<Pick name="q" answer="two">
  选哪一行？

  \`\`\`c
  one();  // [!mark one]
  two();  // [!mark two]
  \`\`\`

  <Right>因为是第二行。</Right>
</Pick>

<Show when={solved("q")}>

答对才说的话。

</Show>
`);
  const [q] = all(handout, "Question");
  const body = said(handout.map((n) => (n === q ? { ...n, props: {} } : n)));
  assert.match(body, /只在纸上/);
  assert.doesNotMatch(body, /只在屏幕上|答对才说|因为是第二行/);
  assert.deepEqual(q.props.answers, ["第 2 行 two();"]);
  assert.match(said(q.props.after as Paper[]), /答对才说的话/);
  const found = manifest.text.map((p) => p.text).join("\n");
  assert.match(found, /只在屏幕上/);
  // Neither the paper, nor a question, nor what its answer opens.
  assert.doesNotMatch(found, /只在纸上|选哪一行|one\(\)|第二行|答对才说/);
});

test("查找用的正文按段落分开，写明在哪个标题下、哪个教具里", async () => {
  const { manifest } = await print(`
import { Board, Box } from "lectio";

# 甲

装入最早的那一页，叫**先进先出**（\`FIFO\`），
换行不算空格。A page
fault. 共 {1 + 2} 次。{/* 不算 */}

## 乙

<Board name="b">
  教具里的话。

  <Box />
</Board>

| 算法 | 次数 |
| --- | --- |
| FIFO | 9 |

- 一条
- 两条
`);
  assert.deepEqual(manifest.text, [
    { text: "甲", under: "甲" },
    { text: "装入最早的那一页，叫先进先出（FIFO），换行不算空格。A page fault. 共 … 次。", under: "甲" },
    { text: "乙", under: "乙" },
    { text: "教具里的话。", under: "乙", board: "b" },
    { text: "算法 · 次数", under: "乙" },
    { text: "FIFO · 9", under: "乙" },
    { text: "一条", under: "乙" },
    { text: "两条", under: "乙" },
  ]);
});

const book = (more: object, lessons: object[] = [{ file: "a.mdx" }]) => {
  const home = join(dir, "b" + ++count);
  mkdirSync(home);
  writeFileSync(join(home, "a.mdx"), "# 甲\n\n正文。\n");
  writeFileSync(join(home, "b.mdx"), "没有标题。\n");
  writeFileSync(join(home, "book.json"), JSON.stringify({ id: "a.b", title: "书", version: "1.0.0", authors: ["我"], chapters: [{ title: "章", lessons }], ...more }));
  return pack(home);
};
const point = (id: string) => '\n\n<Point id="' + id + '" />\n\n';
const pick = (name: string) => '<Pick name="' + name + '" answer="b">\n  哪个？\n\n  <Option id="a">甲</Option>\n  <Option id="b">乙</Option>\n</Pick>\n\n';
// Two lessons, one of them with three questions about its two points.
const course = async (more: object = {}, drill?: string[], change?: (home: string) => void) => {
  const home = join(dir, "c" + ++count);
  mkdirSync(home);
  const put = (name: string, text: string) => writeFileSync(join(home, name), 'import { Option, Pick, Point } from "lectio";\n\n' + text);
  put("one.mdx", "# 一" + point("p") + "话。\n\n## 二" + point("q") + "话。\n");
  put("one.practice.mdx", "## 二\n\n" + pick("x") + "## 一\n\n" + pick("y") + pick("z"));
  put("two.mdx", "# 三" + point("r"));
  writeFileSync(join(home, "book.json"), JSON.stringify({ id: "a.b", title: "书", version: "1.0.0", authors: ["我"], chapters: [{ title: "章", lessons: [{ file: "one.mdx", title: "短名", ...(drill && { drill }) }, { file: "two.mdx" }] }], ...more }));
  change?.(home);
  const made = await pack(home);
  return { ...made, outline: JSON.parse(made.files["outline.json"]) };
};
const set = (...questions: string[]) => ({ sets: [{ id: "s", title: "测验", questions }] });
test("练习、小节练习、题集和封面装进包里", async () => {
  const { outline, files, notices, cover } = await course({ ...set("one/z", "one/x"), source: true }, undefined, (home) => writeFileSync(join(home, "cover.png"), "x"));
  const [one, two] = outline.chapters[0].lessons;
  assert.deepEqual([one.title, one.name, two.name], ["一", "短名", "三"]);
  assert.deepEqual(one.points.map((p: { id: string }) => p.id), ["p", "q"]);
  assert.deepEqual(one.practice.questions.map((q: { name: string }) => q.name), ["x", "y", "z"]);
  // The first of each point, in the order they are taught.
  assert.deepEqual([one.drill, two.drill, two.practice], [["y", "x"], [], undefined]);
  assert.deepEqual(outline.sets, set("one/z", "one/x").sets);
  assert.ok(files["practice/one.js"] && files["source/one.practice.mdx"] && !files["practice/two.js"]);
  assert.deepEqual([notices, cover], [[], "cover.png"]);
  assert.deepEqual((await course({}, ["z"])).outline.chapters[0].lessons[0].drill, ["z"]);
});
test("名字对不上、重名和用不了的封面会报出来", async () => {
  await assert.rejects(course({}, ["w"]), /one\.mdx 的 drill 里写了 “w”.*x、y、z/);
  await assert.rejects(course({}, ["x", "x"]), /写了两遍/);
  await assert.rejects(course(set("x")), /“讲义\/题名”/);
  await assert.rejects(course(set("no/x")), /没有讲义 no/);
  await assert.rejects(course(set("one/w")), /one\/w：练习里没有这道题.*x、y、z/);
  await assert.rejects(course(set("two/x")), /two 还没有练习/);
  await assert.rejects(course({ sets: [...set("one/x").sets, ...set("one/y").sets] }), /两套题集都叫 “s”/);
  await assert.rejects(course({}, undefined, (home) => writeFileSync(join(home, "two.mdx"), 'import { Point } from "lectio";\n\n# 三' + point("p"))), /two\.mdx:5:1 知识点 “p” 在 one\.mdx 里已经有了/);
  await assert.rejects(course({}, undefined, (home) => writeFileSync(join(home, "cover.svg"), "")), /cover\.svg 不行/);
  await assert.rejects(course({ chapters: [{ title: "章", lessons: [{ file: "one.practice.mdx" }] }] }), /自动收进去/);
  const { notices } = await course({}, undefined, (home) => writeFileSync(join(home, "two.mdx"), "# 三\n"));
  assert.match(notices.join(), /two\.mdx 没有 <Point>/);
});
test("原文默认不放，写明才放", async () => {
  const names = async (more: object) => Object.keys((await book(more)).files).sort();
  const own = ["handout/a.json", "lessons/a.js", "manifest.json", "outline.json"];
  assert.deepEqual(await names({}), own);
  assert.deepEqual(await names({ source: true }), [...own, "source/a.mdx", "source/book.json"]);
});
test("书的语言写进包里，不写就是中文", async () => {
  const { files } = await course();
  assert.equal(JSON.parse(files["manifest.json"]).language, "zh-CN");
  const { files: english } = await course({ language: "en" });
  assert.equal(JSON.parse(english["manifest.json"]).language, "en");
  await assert.rejects(course({ language: "English" }), /book\.json 的 language/);
});
test("book.json 写错时说清楚", async () => {
  await assert.rejects(book({ version: "1" }), /version.*1\.0\.0/);
  await assert.rejects(book({ colour: "red" }), /不认识 colour/);
  await assert.rejects(book({ homepage: "javascript:alert(1)" }), /homepage/);
  await assert.rejects(book({}, [{ file: "../a.mdx" }]), /找不到讲义/);
  await assert.rejects(book({}, [{ file: "b.mdx" }]), /没有一级标题/);
  await assert.rejects(book({}, [{ file: "a.mdx" }, { file: "a.mdx" }]), /重名/);
});
