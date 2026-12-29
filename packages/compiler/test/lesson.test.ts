// Needs target/debug/lectio-lesson-vm: cargo build -p lectio-lesson-vm.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { flow } from "../src/flow.ts";
import { buildLesson, buildSdk, LessonError } from "../src/lesson.ts";
import { photo } from "../src/photo.ts";
import { Trial, tryOut } from "../src/trial.ts";

const dir = mkdtempSync(join(tmpdir(), "lectio-lesson-"));
after(() => rmSync(dir, { recursive: true }));
let count = 0;
const build = (source: string) => {
  const path = join(dir, "l" + ++count + ".mdx");
  writeFileSync(path, source);
  return buildLesson(path);
};
const lines = async (source: string) => {
  try {
    await build(source);
  } catch (error) {
    if (error instanceof LessonError) return error.problems.map((p) => p.line + " " + p.message);
    throw error;
  }
  return [];
};
const says = async (source: string, line: number, words: RegExp) => {
  const got = await lines(source);
  assert.ok(got.some((x) => x.startsWith(line + " ") && words.test(x)), source + "\n" + JSON.stringify(got));
};
type Tree = { type: string; props: any; children: Tree }[];
const first = async (source: string): Promise<Tree> => (await tryOut(await buildSdk(), (await build(source)).program, [])).trees[0] as unknown as Tree;
const find = (tree: Tree, type: string): any => {
  for (const n of tree) {
    const got = n.type === type ? n.props : find(n.children, type);
    if (got) return got;
  }
};
const all = 'import { Pick, Mark, Fill, Blank, Reveal, Right, Wrong, Feedback, Code, Drawing, Diagram, Board, Step, Steps, Show, Box, Part, Text, useState } from "lectio";\n\n';
const top = 2;
const code = (body: string, open = 'answer="a"', more = "") => all + `<Pick ${open}>\n  哪一行？\n\n  \`\`\`c\n${body.replace(/^/gm, "  ")}\n  \`\`\`\n${more}\n</Pick>`;
const draw = (inside: string) => all + `<Mark answer="a">\n  哪一处？\n\n  <Drawing alt="图">\n    <svg viewBox="0 0 100 100">\n      ${inside}\n    </svg>\n  </Drawing>\n</Mark>`;

test("记号连同注释符号一起去掉，别的注释和代码不动", async () => {
  const { lines } = find(await first(code("lock();  // [!mark a]\nlock();  // [!mark b]\nx = 1; [!mark c]\ny(); // @ts-ignore\nz(); // \\[!mark a]")), "Code");
  assert.deepEqual(lines.map((l: any) => l.id), ["a", "b", "c", "4", "5"]);
  assert.deepEqual(lines.map((l: any) => l.text), ["lock();", "lock();", "x = 1;", "y(); // @ts-ignore", "z(); // [!mark a]"]);
});
test("记号写错时指出是代码里的哪一行", async () => {
  await says(code("x();  // [!mark a]\nx();  // [!mark a]"), top + 6, /重复/);
  await says(code("x();  // [!mark a]\ny [!mark b] ();"), top + 6, /行尾/);
  await says(code("x();  // [!mark b]"), top + 1, /找不到 “a”.*b/);
});
test("题目的答案要写死，讲义的其余部分是普通程序", async () => {
  assert.deepEqual(await lines(code("x(); // [!mark a]", 'among={["a"]} answer={"a"}')), []);
  for (const value of ["f()", "a", "1 + 1", "[...a]", "() => 1"]) await says(code("x(); // [!mark a]", "answer={" + value + "}"), top + 1, /写死/);
  assert.equal(find(await first("export const n = 3;\n\n一共 {[1, 2, n].reduce((a, b) => a + b)} 次。"), "Prose").markdown, "一共 6 次。");
});
test("答案不进程序，只在清单里", async () => {
  const built = await build(all + '<Fill>\n  填空\n\n  | 步骤 | 次数 |\n  | --- | --: |\n  | 查 | <Blank answer="7391" /> |\n\n  <Right>右边七</Right>\n  <Wrong>左边八</Wrong>\n</Fill>');
  for (const secret of ["7391", "右边七", "左边八"]) assert.ok(!built.program.includes(secret), secret);
  assert.deepEqual([built.manifest.questions[0].blanks, built.manifest.questions[0].right], [[{ part: "1-2", answer: "7391" }], "右边七"]);
  const pick = await build(code("x(); // [!mark a]\ny(); // [!mark b]", 'answer="b"', '  <Feedback for="a">差一行</Feedback>'));
  assert.ok(!/answer|差一行/.test(pick.program));
});
test("代码填空的答案在那一行必须只出现一次", async () => {
  const fill = (answer: string) => code("a(a, b);  // [!mark x]", "", `\n  <Blank for="x" answer="${answer}" />`).replace(/<(\/?)Pick/g, "<$1Fill");
  assert.deepEqual(await lines(fill("b")), []);
  await says(fill("a"), top + 8, /出现了 2 次/);
  await says(fill("c"), top + 8, /没有 “c”/);
});
test("忘了引入、引入别的东西、拼错属性时说清楚", async () => {
  await says("<Board>\n  说明\n</Board>", 1, /没有引入 <Board>/);
  for (const from of ["fs", "https://x/y.js", "../x.ts", "lodash"]) assert.ok((await lines(`import x from "${from}";\n\n{x}`)).length, from);
  await says(all + '<Board>\n  说明\n\n  <Box gapp={2}><Text>甲</Text></Box>\n</Board>', top + 4, /gapp.*gap/);
  await says(all + '<Board>\n  说明\n\n  <Box gap="2" tone="red"><Text>甲</Text></Box>\n</Board>', top + 4, /gap 要写一个数/);
});
test("步骤指向不存在的东西时报错，走到后面才出现的错也查得到", async () => {
  const steps = (to: string) => all + '<Board>\n  说明\n\n  <Code id="c">\n  ```c\n  x(); // [!mark a]\n  ```\n  </Code>\n\n  <Steps>\n    <Step id="x">甲</Step>\n    <Step id="y" highlight={' + to + "}>乙</Step>\n  </Steps>\n</Board>";
  assert.deepEqual(await lines(steps('{ c: ["a"] }')), []);
  assert.match((await lines(steps('{ c: ["z"] }'))).join(), /没有 “z”/);
  assert.match((await lines(steps('{ d: ["a"] }'))).join(), /没有 id 为 “d”/);
});
test("一步步变的图里，亮的地方只和那一步的图对", async () => {
  const steps = (lit: string) =>
    all.replace("useState", "signal") +
    'export const at = signal("x");\n\n<Board>\n  说明\n\n  <Drawing alt="图">\n    <svg viewBox="0 0 9 9">{at.value === "y" && <circle id="b" cx="5" cy="5" r="2"><title>乙</title></circle>}</svg>\n  </Drawing>\n\n  <Steps value={at} play>\n    <Step id="x">甲</Step>\n    <Step id="y" highlight={["' + lit + '"]}>乙</Step>\n  </Steps>\n</Board>';
  assert.deepEqual(await lines(steps("b")), []);
  assert.match((await lines(steps("c"))).join(), /没有 “c”/);
});
test("数据图照表格画，一条线直接写数，几条线分得开就标在线尾", async () => {
  const lesson = (rows: string, more = "") => `import { Chart } from "lectio";\n\n一句\n\n<Chart${more}>\n\n${rows}\n\n</Chart>`;
  const drawn = async (rows: string, more?: string) => find(await first(lesson(rows, more)), "Chart");
  const one = await drawn("| 页框 | 缺页 |\n| --- | --: |\n| 1 | 12 |\n| 2 | 9 |\n| 3 | 10 |");
  assert.deepEqual([one.y, one.wide.ticks.length, one.wide.dots[0].map((d: any) => d.text)], ["缺页", 0, ["12", "9", "10"]]);
  assert.equal(one.wide.dots[0][1].below, true);
  const two = (a: number, b: number) => `| 页框 | FIFO | LRU |\n| --- | --: | --: |\n| 1 | 12 | 12 |\n| 2 | 10 | 6 |\n| 3 | ${a} | ${b} |`;
  const apart = await drawn(two(9, 3));
  assert.ok(apart.wide.names.every((n: any) => n.x > apart.wide.right && !n.key));
  // They end in one point, so they are named where they are furthest apart.
  const meet = await drawn(two(5, 5));
  assert.deepEqual(meet.wide.names.map((n: any) => n.x), [meet.wide.columns[1].at, meet.wide.columns[1].at]);
  const bars = await drawn(two(5, 5), ' type="bar"');
  assert.ok(bars.wide.bar <= 24 && bars.wide.names.every((n: any) => n.key));
  for (const { wide, narrow } of [one, apart, meet, bars])
    for (const plot of [wide, narrow]) for (const d of plot.dots.flat()) assert.ok(d.x > plot.left && d.x < plot.right && d.y >= plot.top && d.y <= plot.bottom);
  const written = await drawn2('data={[{ 页框: 1, 缺页: 12 }, { 页框: 2, 缺页: 9 }]}');
  assert.deepEqual(written.rows, [{ id: "1", cells: ["1", "12"] }, { id: "2", cells: ["2", "9"] }]);
  assert.match((await lines(lesson("| 页框 | 缺页 |\n| --- | --: |\n| 1 | 十二 |\n| 2 | 9 |"))).join(), /“1” 那一行的 缺页 要写数字/);
  assert.match((await lines(lesson("| 页框 | 缺页 |\n| --- | --: |\n| 1 | 12 |\n| 1 | 9 |"))).join(), /不能重复/);
});
const drawn2 = async (props: string) => find(await first(`import { Chart } from "lectio";\n\n一句\n\n<Chart ${props} />`), "Chart");
test("能改的一串：换过的数仍是数，刻度不缩回去，写错的地方报错", async () => {
  const lesson = (sequence: string, inside = true) => {
    const body = sequence + '\n\n  <Chart data={[1, 2].map((n) => ({ 甲: n, 乙: mine.value.reduce((a, b) => a + b, 0) }))} />';
    return 'import { Board, Chart, Sequence, signal } from "lectio";\n\nexport const mine = signal([1, 2, 30]);\n\n' + (inside ? "<Board>\n  说明\n\n  " + body + "\n</Board>" : body);
  };
  const good = '<Sequence edit={[1, 2]} items={mine} />';
  assert.deepEqual(await lines(lesson(good)), []);
  const { program } = await build(lesson(good));
  const trial = new Trial();
  try {
    const turn = async (event: object) => ((await trial.send(event)) as unknown as { tree: any[] }).tree.find((n) => n.type === "Board").children;
    const [sequence, before] = await turn({ sdk: await buildSdk(), program });
    assert.deepEqual([sequence.props.edit, sequence.props.first], [["1", "2"], ["1", "2", "30"]]);
    const [changed, after] = await turn({ ...sequence.props.onEdit, args: [["1", "2", "2"]] });
    assert.deepEqual(changed.props.items.map((x: any) => x.text), ["1", "2", "2"]);
    assert.equal(after.props.rows[0].cells[1], "5");
    // The same number still stands at the same height.
    assert.ok(after.props.wide.dots[0][0].y > before.props.wide.dots[0][0].y + 100);
  } finally {
    trial.close();
  }
  assert.match((await lines(lesson(good, false))).join(), /要放进 <Board>/);
  assert.match((await lines(lesson("<Sequence edit={[1, 2]} items={[1, 2]} />"))).join(), /items 要写一个 signal/);
});
test("要动手的题照正确的样子写，拆开以后才进清单，不进程序", async () => {
  const ask = async (tag: string, body: string, more = "") => {
    const made = await build(`import { ${tag} } from "lectio";\n\n<${tag} name="q"${more}>\n  怎么摆？\n\n${body}\n</${tag}>`);
    return { q: made.manifest.questions[0], made };
  };
  const { q: order, made } = await ask("Order", "  1. 甲\n  2. 乙\n  3. 丙");
  assert.deepEqual(order.answer!.map((i) => order.pieces![Number(i)]), ["甲", "乙", "丙"]);
  assert.notDeepEqual(order.pieces, ["甲", "乙", "丙"]);
  assert.ok(!made.program.includes("甲") && !JSON.stringify(made.manifest.text).includes("甲"));
  const { q: sort } = await ask("Sort", "  - 单\n    - 一\n    - 三\n  - 双\n    - 二", ' extra={["零"]}');
  assert.deepEqual(sort.pieces!.map((x, i) => x + (sort.places![Number(sort.answer![i] || 9)] ?? "")).sort(), ["一单", "三单", "二双", "零"].sort());
  const { q: connect } = await ask("Connect", "  | 页 | 框 |\n  | --- | --- |\n  | 甲 | 一 |\n  | 乙 | |\n  | 丙 | 二 |");
  assert.deepEqual(connect.pieces!.map((x, i) => x + (connect.answer![i] && connect.places![Number(connect.answer![i])])), ["甲一", "乙", "丙二"]);
  const { q: line } = await ask("Assemble", "  - 和 = `甲` `+` `乙`\n  - `乙` `+` `甲`", ' extra={["丙"]}');
  assert.deepEqual([line.lead, line.answer!.map((i) => line.pieces![Number(i)]).join(""), line.ways], ["和 =", "甲+乙", [["甲", "+", "乙"], ["乙", "+", "甲"]]]);
  const bad = async (tag: string, body: string, words: RegExp, more = "") => assert.match((await lines(`import { ${tag}, Feedback } from "lectio";\n\n<${tag}${more}>\n  怎么摆？\n\n${body}\n</${tag}>`)).join(), words);
  await bad("Order", "  - 甲\n  - 乙\n  - 丙", /编号的列表/);
  await bad("Order", "  1. 甲\n  2. 甲\n  3. 丙", /写了两遍/);
  await bad("Sort", "  - 单\n    - 一\n    - 三\n  - 双\n    - 二", /正好有一个/, " one");
  await bad("Match", "  | 页 | 框 |\n  | --- | --- |\n  | 甲 | 一 |\n  | 乙 | |", /都要成对/);
  await bad("Assemble", "  - `甲` `+` `乙`\n  - `乙` `-` `甲`", /没有 “-”/);
  await bad("Order", '  1. 甲\n  2. 乙\n  3. 丙\n\n  <Feedback for="甲">不对</Feedback>', /不能写 <Feedback>/);
});
test("一排方块每一步给一排，写错时说清楚", async () => {
  const lesson = (blocks: string) => 'import { Blocks, Board, Step, Steps } from "lectio";\n\n<Board>\n  说明\n\n  <Blocks ' + blocks + " />\n\n  <Steps play>\n    <Step>甲</Step>\n    <Step>乙</Step>\n  </Steps>\n</Board>";
  const good = await first(lesson("slots={2} steps={[[1, 2], [2, 3]]} about={[2, 3]} colored name={(x) => `第 ${x} 页`}"));
  const drawn = find(good, "Blocks");
  assert.deepEqual([drawn.now, drawn.items.map((x: any) => x.name)], [0, ["第 1 页", "第 2 页"]]);
  assert.deepEqual(drawn.steps.map((row: any) => row.map((x: any) => x.id)), [["1", "2"], ["2", "3"]]);
  // Drawn places and one row: it may change, and a wrong answer may put one in twice.
  const row = find(await first(lesson("slots={3} items={[2, 5, 2]} about={[2]}")), "Blocks");
  assert.deepEqual([row.slotted, row.items.map((x: any) => x.id), row.items.map((x: any) => x.text)], [true, ["2", "5", "2·2"], ["2", "5", "2"]]);
  assert.equal(find(await first(lesson("items={[1, 2]}")), "Blocks").slotted, undefined);
  const told = find(await first(lesson('steps={[[1], [1, 2]]} label="队伍" notes={["一", "二"]}')), "Blocks");
  assert.deepEqual([told.label, told.notes, told.note], ["队伍", ["一", "二"], "一"]);
  await says(lesson('steps={[[1], [2]]} notes={["一"]}'), 6, /notes 要和 steps 一样多/);
  await says(lesson('items={[1]} notes={["一"]}'), 6, /notes 要和 steps 一起写/);
  await says(lesson("items={[1, 1]}"), 6, /不能有两块一样的/);
  await says(lesson("steps={[[1]]}"), 6, /有 1 排，这块题板有 2 步/);
  await says(lesson("slots={1} steps={[[1], [1, 2]]}"), 6, /第 2 排有 2 块，slots 只有 1 格/);
  await says(lesson("steps={[[1], [1, 1]]}"), 6, /不能有两块一样的/);
  await says(lesson("steps={[[1], [2]]} about={[1]}"), 6, /about 要和 steps 一样多/);
});
test("步骤自己带着图，不写就沿用上一步的", async () => {
  const lesson = (last: string) => all + 'export const Dot = ({ x }) => <Drawing alt="图"><svg viewBox="0 0 90 90"><circle id={"p" + x} cx={x} cy="9" r="5"><title>点</title></circle></svg></Drawing>;\n\n<Board>\n  说明\n\n  <Steps>\n    <Step show={<Dot x={10} />}>甲</Step>\n    <Step highlight={["' + last + '"]}>乙</Step>\n    <Step show={<Dot x={20} />} highlight={["p20"]}>丙</Step>\n  </Steps>\n</Board>';
  const [board] = (await first(lesson("p10"))).filter((n: any) => n.type === "Board");
  assert.deepEqual(board.children.map((n: any) => n.type), ["Film", "Steps"]);
  assert.deepEqual([board.children[0].children.map((n: any) => n.type), board.children[0].props.beats], [["Drawing"], [{ frames: [0] }, { frames: [] }, { frames: [1] }]]);
  assert.deepEqual(await lines(lesson("p10")), []);
  assert.match((await lines(lesson("p20"))).join(), /没有 “p20”/);
});
test("一步可以先后给几张图，也可以给一个随 k 变的函数，画面事先都画好", async () => {
  const dot = 'export const Dot = ({ x }) => <Drawing alt="图"><svg viewBox="0 0 90 90"><circle id="p" cx={x} cy="9" r="5"><title>点</title></circle></svg></Drawing>;\n\n';
  const lesson = (steps: string) => all + dot + "<Board>\n  说明\n\n  <Steps>\n" + steps + "\n  </Steps>\n</Board>";
  const film = async (steps: string) => {
    const tree = await first(lesson(steps));
    return { film: find(tree, "Film"), steps: find(tree, "Steps") };
  };
  const begin = "    <Step show={<Dot x={10} />}>甲</Step>\n";
  const two = await film(begin + '    <Step show={[<Dot x={20} />, <Dot x={30} />]} highlight={["p"]} wait={0}>乙</Step>');
  assert.deepEqual(two.film.beats, [{ frames: [0] }, { frames: [1, 2] }]);
  // The same dot in every picture, so the app can play how it moves.
  assert.equal(new Set(two.film.frames.map(([n]: any) => n.id + "-" + n.props.shapes[0].key)).size, 1);
  assert.deepEqual([two.steps.times, two.steps.waits], [undefined, [null, 0]]);
  const runs = await film(begin + "    <Step show={(k) => <Dot x={10 + 60 * k} />} time={3}>乙</Step>");
  const [, beat] = runs.film.beats;
  assert.deepEqual([beat.smooth, beat.frames.length, beat.frames[0], runs.steps.times], [true, 37, 0, [null, 3]]);
  assert.match(runs.film.frames.at(-1)[0].props.shapes[0].path, /^M65 9/);
  assert.match((await lines(lesson("    <Step show={(k) => <Dot x={k} />}>甲</Step>\n    <Step>乙</Step>"))).join(), /第一步是开始时的样子/);
  assert.match((await lines(lesson(begin + "    <Step time={0}>乙</Step>"))).join(), /time 要写秒数/);
  // Printed as it ends.
  const { handout } = await build(lesson(begin + "    <Step show={(k) => <Dot x={10 + 60 * k} />}>乙</Step>"));
  assert.match(JSON.stringify(handout), /M65 9/);
});
test("画面里读了 signal，变了就全部重画", async () => {
  const source = 'import { Board, Choose, Drawing, Option, Step, Steps, signal } from "lectio";\nexport const way = signal("a");\nexport const Dot = ({ x }) => <Drawing alt="图"><svg viewBox="0 0 90 90"><circle cx={way.value === "a" ? x : x + 1} cy="9" r="5" /></svg></Drawing>;\n\n<Board>\n  说明\n\n  <Choose label="选" value={way}>\n    <Option id="a">甲</Option>\n    <Option id="b">乙</Option>\n  </Choose>\n\n  <Steps>\n    <Step show={<Dot x={10} />}>甲</Step>\n    <Step show={<Dot x={20} />}>乙</Step>\n  </Steps>\n</Board>';
  const { trees } = await tryOut(await buildSdk(), (await build(source)).program, []);
  const starts = trees.map((tree) => find(tree as unknown as Tree, "Film").frames.map(([n]: any) => n.props.shapes[0].path.slice(0, 4)).join());
  assert.deepEqual([starts[0], starts.at(-1)], ["M5 9,M15 ", "M6 9,M16 "]);
});
test("线写两头连着谁，画在图形下面，箭头停在边上", async () => {
  const two = '<g id="a"><title>甲</title><circle cx="20" cy="20" r="10" /></g><rect id="b" x="60" y="10" width="20" height="20"><title>乙</title></rect>';
  const drawn = async (line: string) => find(await first(draw(two + line)), "Drawing").shapes[0];
  const plain = await drawn('<line from="a" to="b" />');
  assert.deepEqual([plain.path, plain.ends], ["M20 20L70 20", ["a", "b"]]);
  assert.equal((await drawn('<defs><marker id="t"><path d="M0 0L5 5" /></marker></defs><line from="a" to="b" markerEnd="url(#t)" />')).path, "M20 20L60 20");
  await says(draw(two + '<line from="a" to="c" />'), top + 6, /连到 “c”/);
  await says(draw(two + '<line from="a" />'), top + 6, /一起写/);
});
test("红和黑是图里的意思，字记下自己压在什么颜色上，别的颜色仍报错", async () => {
  const { shapes, labels } = find(await first(draw('<g id="a"><circle cx="20" cy="20" r="9" fill="red" /><text x="20" y="20">1</text></g><text x="80" y="80">2</text>')), "Drawing");
  assert.equal(shapes[0].fill, "red");
  assert.deepEqual(labels.map((l: any) => l.on), ["red", undefined]);
  await says(draw('<circle id="a" cx="1" cy="1" r="1" fill="blue"><title>甲</title></circle>'), top + 6, /red 和 black/);
  await says(draw('<circle id="a" cx="1" cy="1" r="1" stroke="red"><title>甲</title></circle>'), top + 6, /不能写死颜色/);
});
test("keep 写错名字时报出可用的", async () => {
  const board = (keep: string) => 'import { Board, Sequence, Step, Steps } from "lectio";\n\n<Board keep="' + keep + '">\n  说明\n\n  <Sequence id="visits" items={[1, 2]} />\n\n  <Steps>\n    <Step>甲</Step>\n    <Step>乙</Step>\n  </Steps>\n</Board>';
  await build(board("visits"));
  await says(board("visit"), 3, /keep 里没有 id 为 “visit” 的内容，可用的有：visits/);
});
test("讲义里的死循环和出错停在编译时", async () => {
  assert.match((await lines("export const n = (() => { for (;;); })();\n\n{n}")).join(), /试运行到这附近时出错/);
  await says("一句\n\nexport const f = () => {\n  null.x;\n};\n\n{f()}", 4, /试运行到这附近时出错/);
  await says("一句\n\n{fetch('https://x')}", 3, /fetch/);
});

test("流程图照 Mermaid 写法，另排一份竖的，文字不压格子和线", () => {
  const made = flow("flowchart LR\n  a[甲] --> b[乙<br/>注]\n  b hit@-->|命中| d[丁]\n  b miss@-->|没有命中| c[丙]\n  c --> d", () => assert.fail())!;
  assert.ok(made.wide.width > made.wide.height && made.tall.height > made.tall.width);
  assert.equal(made.wide.nodes[1].note, "注");
  for (const plan of [made.wide, made.tall])
    for (const { label, labelAt } of plan.edges) {
      if (!label) continue;
      const [x, y] = labelAt!;
      const half = label.length * 6;
      assert.ok(x - half >= 0 && x + half <= plan.width && y - 10 >= 0 && y + 10 <= plan.height, label);
      for (const n of plan.nodes) assert.ok(x + half <= n.x || x - half >= n.x + 96 || y + 10 <= n.y || y - 10 >= n.y + 56, label + " 压住 " + n.text);
      for (const e of plan.edges)
        for (let i = 1; i < e.points.length; i++) {
          const [[x1, y1], [x2, y2]] = [e.points[i - 1], e.points[i]];
          assert.ok(Math.max(x1, x2) <= x - half || Math.min(x1, x2) >= x + half || Math.max(y1, y2) <= y - 10 || Math.min(y1, y2) >= y + 10, label + " 压住线 " + e.id);
        }
    }
});
test("流程图写错或写了还不支持的东西时指出哪一行", () => {
  const says = (source: string) => {
    const got: string[] = [];
    flow(source, (line, message) => got.push(line + " " + message));
    return got.join();
  };
  assert.match(says("flowchart LR\n  a --> "), /写得不对/);
  assert.match(says("flowchart LR\n  a --> b\n  style a fill:#f00"), /3 .*颜色/);
  assert.match(says("flowchart LR\n  subgraph x\n  a --> b\n  end"), /subgraph/);
  assert.match(says("flowchart LR\n  a --> a"), /自己/);
});

const paths = async (inside: string) => find(await first(draw('<g id="a"><title>甲</title>' + inside + "</g>")), "Drawing").shapes.map((s: any) => s.path);
test("SVG 的形状都变成绝对路径，变换算进坐标", async () => {
  assert.deepEqual(await paths('<line x1="1" y1="2" x2="3" y2="4" />'), ["M1 2L3 4"]);
  assert.deepEqual(await paths('<path d="M1 1l2 0v3h-1z" />'), ["M1 1L3 1L3 4L2 4Z"]);
  assert.deepEqual(await paths('<path d="m1 1 2 0 0 2" />'), ["M1 1L3 1L3 3"]);
  assert.deepEqual(await paths('<g transform="translate(10,20) scale(2)"><line x1="1" y1="1" x2="2" y2="2" /></g>'), ["M12 22L14 24"]);
  assert.deepEqual(await paths('<line x1="0" y1="0" x2="10" y2="0" transform="rotate(90)" />'), ["M0 0L0 10"]);
  // Quarter circles, written with and without gaps between the flags, end where they should.
  for (const d of ["M0 10A10 10 0 0 1 10 0", "M0 10a10 10 0 0110-10"]) assert.match((await paths(`<path d="${d}" />`))[0], /^M0 10C0 4\.48 4\.48 0 10 0$/);
  assert.match((await paths('<path d="M0 0Q5 10 10 0T20 0" />'))[0], /^M0 0C3\.33 6\.67 6\.67 6\.67 10 0C13\.33 -6\.67 16\.67 -6\.67 20 0$/);
  await says(draw('<path id="a" d="M0 0 L5" />'), top + 6, /形状写得不对/);
});
test("箭头认标准的 marker，驼峰属性也认", async () => {
  const { shapes } = find(await first(draw('<defs><marker id="tip"><path d="M0 0L5 5" /></marker></defs><path id="a" d="M0 0L9 9" strokeWidth={3} markerEnd="url(#tip)"><title>甲</title></path>')), "Drawing");
  assert.deepEqual([shapes[0].tip, shapes[0].width], ["end", 3]);
  await says(draw('<line id="a" x1="0" y1="0" x2="9" y2="9" marker-end="url(#no)"><title>甲</title></line>'), top + 6, /marker 不存在/);
});
test("SVG 里会联网、会看不清和读不出的都拒绝", async () => {
  const ok = '<circle id="a" cx="5" cy="5" r="4"><title>甲</title></circle>';
  assert.deepEqual(await lines(draw(ok)), []);
  await Promise.all(
    ([
      ["<foreignObject />", /foreignObject/],
      ['<image href="https://x" />', /image/],
      ['<use href="#a" />', /use/],
      ['<rect width="1" height="1" onClick={() => 1} />', /on-?click/i],
      ['<rect width="1" height="1" style={{ fill: "red" }} />', /style/],
      ['<rect width="1" height="1" fill="#f00" />', /深色模式/],
      ['<rect id="b" width="1" height="1" />', /读屏/],
      ['<g id="b"><title>乙</title><g id="c"><title>丙</title><rect width="1" height="1" /></g></g>', /里面/],
    ] as const).map(([inside, words]) => says(draw(ok + inside), top + 6, words)),
  );
});
const more = all.replace("Pick,", "Pick, Option, Hint, Write,");
test("选择题可以只写文字选项，上面配一份只看的内容也行", async () => {
  const choice = (inside: string, open = 'answer="b"') => more + `## 一节\n\n<Pick ${open}>\n  哪个对？\n\n${inside}\n</Pick>`;
  const two = '  <Option id="a">甲</Option>\n  <Option id="b">乙</Option>\n';
  const { manifest, handout } = await build(choice(two + '  <Hint>想想</Hint>\n  <Feedback for="a">不是甲</Feedback>'));
  const { options, answer, notes, hint, under } = manifest.questions[0];
  assert.deepEqual([options, answer, notes, hint, under], [[{ id: "a", text: "甲" }, { id: "b", text: "乙" }], ["b"], { a: "不是甲" }, "想想", "一节"]);
  assert.deepEqual([(handout.at(-1)!.props as any).options, (handout.at(-1)!.props as any).answers], [["甲", "乙"], ["乙"]]);
  assert.deepEqual(await lines(choice(two + "\n  ```c\n  x();\n  ```")), []);
  await says(choice(two, 'answer="c"'), top + 3, /找不到 “c”.*a、b/);
  await says(choice('  <Option id="b">乙</Option>'), top + 3, /至少要有两个/);
  await says(choice(two + '  <Option id="a">丙</Option>'), top + 8, /都叫 “a”/);
});
test("填空可以针对某个错误的数说一句，写一写要有参考", async () => {
  const fill = (inside: string) => more + `<Fill>\n  填空\n\n  | 和 |\n  | --- |\n  | <Blank answer="3" /> |\n\n${inside}\n</Fill>`;
  assert.deepEqual((await build(fill('  <Feedback for="4">多了一</Feedback>'))).manifest.questions[0].notes, { "4": "多了一" });
  await says(fill('  <Feedback for="3">对</Feedback>'), top + 8, /是正确答案/);
  // Right in one blank, it can still be the usual mistake in the other.
  const two = more + '<Fill>\n  填空\n\n  | 商 | 余 |\n  | --- | --- |\n  | <Blank answer="3" /> | <Blank answer="12" /> |\n\n  <Feedback for="12">填反了</Feedback>\n</Fill>';
  assert.deepEqual((await build(two)).manifest.questions[0].notes, { "12": "填反了" });
  const write = (inside: string) => more + `<Write name="own">\n  说说看\n\n${inside}\n</Write>`;
  const { manifest, program } = await build(write("  <Right>参考七三九一</Right>"));
  assert.deepEqual([manifest.questions[0].use, manifest.questions[0].right], ["write", "参考七三九一"]);
  assert.ok(!program.includes("七三九一"));
  await says(write(""), top + 1, /参考说法/);
  await says(write("  <Right>好</Right>\n  <Wrong>差</Wrong>"), top + 5, /不判对错/);
});
test("练习的标题要照抄讲义，提示在练习里不算问题", async () => {
  writeFileSync(join(dir, "own.mdx"), 'import { Point } from "lectio";\n\n# 一节\n\n<Point id="a" />\n\n话。\n\n## 第一段\n\n<Point id="b" />\n\n话。\n\n## 余话\n\n话。\n');
  const path = join(dir, "own.practice.mdx");
  const practice = async (heading: string) => {
    writeFileSync(path, more + heading + '<Pick answer="b">\n  哪个对？\n\n  <Option id="a">甲</Option>\n  <Option id="b">乙</Option>\n\n  <Hint>想想</Hint>\n</Pick>');
    return buildLesson(path).then((l) => l.notices, (e) => e.message as string);
  };
  assert.deepEqual(await practice("## 第一段\n\n"), []);
  assert.deepEqual(await practice("## 一节\n\n"), []);
  assert.match(String(await practice("## 第二段\n\n")), /“第二段” 不在讲义 own\.mdx 里.*一节、第一段/);
  assert.match(String(await practice("## 余话\n\n")), /“余话” 下面没有 <Point>/);
  assert.match(String(await practice("")), /没有标题.*own\.mdx/);
  writeFileSync(path, 'import { Point } from "lectio";\n\n## 第一段\n\n<Point id="c" />\n');
  await assert.rejects(buildLesson(path), /练习里不写 <Point>/);
});
test("作者给编辑器写的 tsconfig.json 不影响编译", async () => {
  const home = join(dir, "typed");
  mkdirSync(home);
  writeFileSync(join(home, "tsconfig.json"), '{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "preact" } }');
  writeFileSync(join(home, "tool.tsx"), 'import { Text } from "lectio";\nexport const Tool = () => <Text>一</Text>;\n');
  writeFileSync(join(home, "a.mdx"), 'import { Board } from "lectio";\nimport { Tool } from "./tool";\n\n<Board>\n  看。\n\n  <Tool />\n</Board>\n');
  await buildLesson(join(home, "a.mdx"));
});
test("知识点写在标题下面，不出现在讲义里", async () => {
  const head = 'import { Point } from "lectio";\n\n';
  const { manifest, program, handout, lines: at } = await build(head + '# 谁先走？\n\n<Point id="fifo" title="先进先出" goal="学会换出" aliases="队列" />\n\n话。\n\n## 没有知识点\n\n## 第二个\n<Point id="next" />\n');
  assert.deepEqual(manifest.points, [
    { id: "fifo", title: "先进先出", goal: "学会换出", aliases: "队列", under: "谁先走？" },
    { id: "next", title: "第二个", under: "第二个" },
  ]);
  assert.deepEqual(at, { fifo: 5, next: 12 });
  assert.ok(!(program + JSON.stringify([handout, manifest.text])).includes("学会换出"));
  await says(head + '# 甲\n\n话。\n\n<Point id="a" />\n', 7, /紧跟在 # 或 ## 标题下面/);
  await says(head + '### 甲\n\n<Point id="a" />\n', 5, /紧跟在/);
  await says(head + '# 甲\n\n一句 <Point id="a" />\n', 5, /紧跟在/);
  await says(head + '# 甲\n\n<Point title="甲" />\n', 5, /缺少属性 id/);
  await says(head + '# 甲\n\n<Point id="a" title="" />\n', 5, /title 不能空着/);
  await says(head + '# 甲\n\n<Point id={1 + 1} />\n', 5, /id 要写死/);
  await says(head + '# 甲\n\n<Point id="a" />\n\n## 乙\n\n<Point id="a" />\n', 9, /都叫 “a”/);
  await says(head + '# 甲\n\n<Point id="a" />\n\n## 甲\n', 5, /两个标题都叫 “甲”/);
  await says('# 甲\n\n<Point id="a" />\n', 3, /没有引入 <Point>/);
});
test("走一遍：规则逐步核对，答案只进清单，几处都对时哪种先后都算", async () => {
  const lesson = (rules: string, props = "answer={right}", more = "", inside = '<Dots moves={moves("w")} />') =>
    `import { Box, Feedback, Part, Text, Walk, moves } from "lectio";\n\nexport const Dots = ({ moves }) => <Box>{["a", "b", "c"].filter((x) => !moves.includes(x)).map((x) => <Part key={x} id={x} name={"点 " + x}><Text>{x}</Text></Part>)}</Box>;\n${rules}\n\n<Walk name="w" ${props}>\n  先点 a 和 b，再点 c。\n\n  ${inside}\n${more}\n</Walk>`;
  const good = 'export const right = (moves) => moves.length === 3 ? undefined : ["a", "b"].some((x) => !moves.includes(x)) ? ["a", "b"].filter((x) => !moves.includes(x)) : "c";\nexport const hasty = () => "secret";\nexport const early = (moves) => (moves.includes("c") ? undefined : "c");';
  const { manifest, program } = await build(lesson(good, "answer={right}", "\n  <Feedback for={early}>c 要最后点。</Feedback>"));
  const { path } = manifest.questions[0];
  assert.deepEqual(path!.map((x) => x.right.join("")), ["ab", "a", "b", "c", ""]);
  assert.deepEqual(path![0], { right: ["a", "b"], to: [2, 1], name: "点 a", notes: { c: "c 要最后点。" } });
  assert.ok(!program.includes("answer:") && !program.includes("others:"));
  const bad = async (rule: string, words: RegExp, props?: string, more?: string, inside?: string) => assert.match((await lines(lesson("export const right = " + rule + ";\nexport const early = right;", props, more, inside))).join(), words);
  await bad('(moves) => ["a", "a"][moves.length]', /第 2 步该点 “a”，可是这时画面里没有它/);
  await bad('() => "a"', /还没走完/);
  await bad('(moves) => ["a"][moves.length]', /至少要走两步/);
  await bad('(moves) => [{}, "a"][moves.length]', /在第 1 步返回了/);
  await bad('(moves) => ["a", "b"][moves.length]', /要写一个函数/, 'answer="a"');
  await bad('(moves) => ["a", "b"][moves.length]', /每一步都和 answer 一样/, undefined, "\n  <Feedback for={early}>不对</Feedback>");
  await bad('(moves) => ["a", "b"][moves.length]', /画面一直没变/, undefined, undefined, "<Dots moves={[]} />");
  await bad('(moves) => ["a", "b"][moves.length]', /“x” 找不到这道题/, undefined, undefined, '<Dots moves={moves("x")} />');
});

const photos = join(dir, "photos");
const picture = async (body: string) => {
  mkdirSync(photos, { recursive: true });
  copyFileSync(join(import.meta.dirname, "../../../examples/lessons/monitor.png"), join(photos, "m.png"));
  copyFileSync(join(photos, "m.png"), join(photos, "spare.png"));
  writeFileSync(join(photos, "wrong.jpg"), readFileSync(join(photos, "m.png")));
  writeFileSync(join(photos, "l.mdx"), body);
  return buildLesson(join(photos, "l.mdx"));
};
const refuses = (body: string, words: RegExp) => assert.rejects(picture(body), (e: LessonError) => words.test(e.message) || assert.fail(e.message));
const framed = (inside: string) => 'import { Drawing } from "lectio";\n\n<Drawing alt="图"><svg viewBox="0 0 620 155">' + inside + "</svg></Drawing>";
test("图片单独占一段，用到的才收进去，程序里只有名字", async () => {
  const made = await picture('看：\n\n![进程列表](m.png "两个数")\n\n后文。');
  const { file } = photo(photos, "m.png") as { file: string };
  assert.deepEqual(made.manifest.pictures, { "m.png": file });
  assert.deepEqual(made.photos, { [file]: join(photos, "m.png") });
  assert.ok(made.manifest.text.some((p) => p.text === "两个数"));
  const drawn = made.handout.find((n) => n.type === "Photo")!.props;
  assert.deepEqual([drawn.src, drawn.label, drawn.caption, drawn.width, drawn.height], ["m.png", "进程列表", "两个数", 1240, 310]);
});
test("图片找不到、没写说明、不是这几种或夹在字里时指出是哪一行", async () => {
  await refuses("文字\n\n![图](no.png)", /l\.mdx:3:1 .*找不到/);
  await refuses("![](m.png)", /说明/);
  await refuses("![图](https://a.b/m.png)", /不能用网址/);
  await refuses("![图](m.svg)", /只收/);
  await refuses("![图](wrong.jpg)", /扩展名/);
  await refuses("文字 ![图](m.png) 文字", /单独占一段/);
});
test("图上画的框没有底色，尺寸要和图片合得上", async () => {
  const made = await picture(framed('<image href="m.png" width="620" height="155" /><rect id="a" x="9" y="9" width="9" height="9"><title>甲</title></rect>'));
  const { photos: all, shapes } = made.handout.find((n) => n.type === "Drawing")!.props as any;
  assert.deepEqual(all, [{ src: "m.png", x: 0, y: 0, width: 620, height: 155 }]);
  assert.equal(shapes[0].fill, "none");
  await refuses(framed('<image href="m.png" width="620" height="300" />'), /l\.mdx:3:1 .*高要写 155/);
  await refuses(framed('<image href="no.png" width="620" height="155" />'), /l\.mdx:3:1 .*找不到/);
  await refuses(framed('<image id="a" href="m.png" width="620" height="155" />'), /不能有 id/);
});
test("只在后面的步骤里出现的图片也收进去", async () => {
  const made = await picture('import { Drawing, Show, signal } from "lectio";\n\nexport const on = signal(false);\n\n文字。\n\n<Show when={on.value}>\n  <Drawing alt="图"><svg viewBox="0 0 620 155"><image href="spare.png" width="620" height="155" /></svg></Drawing>\n</Show>');
  assert.deepEqual(Object.keys(made.manifest.pictures!), ["spare.png"]);
});
