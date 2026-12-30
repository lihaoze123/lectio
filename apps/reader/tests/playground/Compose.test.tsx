import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";
import { act, along } from "../../src/ui/design/motion";
import { course } from "../../src/compose/blocks";
import { hold, match, places, strung, type Held } from "../../src/compose/tween";
import { t } from "../../src/ui/design/theme";

const start = async (page: string, width = 1120) => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 1500, platform: "linux" });
  await app.waitFor("playground");
  if (width < 1048) {
    await app.keyboard.press("mod+b");
    await app.waitFor("nav-" + page);
  }
  await app.press("nav-" + page);
  await app.waitFor(page);
  return app;
};
// Where both edges are even, the spaces beside Chinese are drawn, not read.
const even = (text: string, width = 1120) => (width < 500 ? text : text.replaceAll(" ", ""));
const right = (box: { x: number; width: number }) => box.x + box.width;

const contents = ["load", "cost", "visits"];
const uses = ["mark", "pick", "fill", "reveal"];
const taskOf = (name: string) => lessons[name].manifest.questions[0];
const kindOf: Record<string, string> = { load: "code", cost: "table", visits: "sequence" };

for (const width of [1120, 320])
  test(`${width} 宽时三份内容配四种做法，都能做对，也不越界`, async () => {
    const app = await start("ready", width);
    for (const [c, content] of contents.entries()) {
      await app.press("ready-content-" + c);
      for (const [u, use] of uses.entries()) {
        await app.press("ready-use-" + u);
        const task = taskOf(content + "-" + use);
        await app.waitFor("ready-scene >> " + task.label);
        for (const id of [...(task.answer ?? []), ...(task.among ?? [])])
          expect(right(app.layout("question-" + kindOf[content] + "-" + id)!)).toBeLessThanOrEqual(width);
        if (use === "mark" || use === "pick")
          for (const id of task.answer!) await app.press("question-" + kindOf[content] + "-" + id);
        if (use === "fill")
          for (const [i, blank] of task.blanks!.entries()) await app.type("question-blank-" + i, blank.answer);
        const times = use === "reveal" ? task.among!.length : 1;
        for (let i = 0; i < times; i++) await app.press("question-check");
        expect(app.texts("question-status")).toEqual([task.right]);
      }
    }
  });

test("做错时分别指出多标和漏标，再试一次保留原来的标记", async () => {
  const app = await start("ready");
  const name = (id: string) => app.accessibility("question-code-" + id)?.name ?? "";
  await app.press("question-code-walk");
  await app.press("question-code-keep");
  expect(name("walk")).toContain("已标记");
  await app.press("question-check");
  expect(name("walk")).toContain("正确");
  expect(name("keep")).toContain("不对");
  expect(name("read")).toContain("漏了");
  expect(app.enabled("question-code-read")).toBe(false);
  await app.press("question-check");
  expect(name("walk")).toContain("已标记");
  expect(name("read")).not.toContain("漏了");
});

test("访问序列里的空和旁边的格子一样大，不互相压住", async () => {
  const app = await start("ready");
  await app.press("ready-content-2");
  await app.press("ready-use-2");
  const [given, first, second] = ["question-sequence-4", "question-blank-0", "question-blank-1"].map((id) => app.layout(id)!);
  for (const blank of [first, second]) expect([blank.y, blank.width, blank.height]).toEqual([given.y, given.width, given.height]);
  expect(second.x - first.x).toBe(first.x - given.x);
});

test("点选只留一处，选错时不透露正确的那处", async () => {
  const app = await start("ready");
  await app.press("ready-use-1");
  await app.press("question-code-find");
  await app.press("question-code-offset");
  expect(app.accessibility("question-code-find")?.name).not.toContain("已选中");
  await app.press("question-check");
  expect(app.accessibility("question-code-offset")?.name).toContain("不对");
  expect(app.accessibility("question-code-2")?.name).not.toMatch(/正确|漏了/);
});

test("遮着的部位读屏听不到内容，点一下只揭开这一处", async () => {
  const app = await start("ready");
  await app.press("ready-use-3");
  const name = (id: string) => app.accessibility("question-code-" + id)?.name ?? "";
  expect(name("walk")).toBe("第 6 行，遮着");
  await app.press("question-code-keep");
  expect(name("keep")).toContain("tlb_add");
  expect(name("walk")).toBe("第 6 行，遮着");
  await app.press("question-check");
  expect(name("walk")).toContain("page_table");
});

test("正文、步进、代码和图共用同一步，命中时跳过页表", async () => {
  const app = await start("linked");
  const lit = (id: string) => !!app.accessibility("lookup-" + id)?.name?.includes("正看到这里");
  expect([lit("load-find"), lit("path-tlb")]).toEqual([true, true]);
  await app.press("lookup-steps-next");
  expect([lit("load-walk"), lit("path-table"), lit("load-find")]).toEqual([true, true, false]);
  await app.press("lookup-path-data");
  expect([lit("load-read"), lit("path-data")]).toEqual([true, true]);
  await app.waitFor(even("走到了终点，一共 201 纳秒，比命中多了一次读页表。"));
  // The step a hit does not have is skipped both ways.
  await app.press("lookup-choose-0");
  await app.waitFor(even("走到了终点，一共 101 纳秒。"));
  await app.press("lookup-steps-prev");
  expect(lit("load-find")).toBe(true);
  // On a hit the page table leads nowhere, so it is as still as printed text.
  expect(app.accessibility("lookup-load-walk")?.name).not.toContain("第 6 行");
  await app.press("lookup-choose-1");
  await app.press("lookup-load-walk");
  expect([lit("load-walk"), lit("path-table")]).toEqual([true, true]);
  await app.press("lookup-choose-0");
  expect(lit("load-read")).toBe(true);
});

test("同一张图换一种用法，答对后才出现下一段，重试时收起", async () => {
  const app = await start("linked");
  // The source below holds the same words, so only the scene is read.
  const next = "linked-scene >> 所以快表命中得越多，平均就越接近只访问一次内存。这一段在你答对以后才出现。";
  // The walk above is at the page table. The question must not show it.
  await app.press("lookup-steps-next");
  expect(app.accessibility("lookup-path-table")?.name).toContain("正看到这里");
  expect(app.accessibility("where-path-table")?.name).not.toContain("正看到这里");
  await app.press("where-path-table");
  await app.press("where-check");
  expect(app.shows(next)).toBe(false);
  await app.press("where-check");
  await app.press("where-path-data");
  await app.press("where-check");
  await app.waitFor(next);
  await app.press("where-check");
  await app.waitFor(next, { state: "gone" });
});

test("选错时说的是选错的那一处，几处都错时说最先点的", async () => {
  const app = await start("ready");
  const notes = taskOf("load-mark").notes!;
  await app.press("question-code-keep");
  await app.press("question-code-find");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([notes.keep]);
  await app.press("question-check");
  await app.press("question-code-keep");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([notes.find]);
  await app.press("question-check");
  await app.press("question-code-find");
  await app.press("question-code-2");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([taskOf("load-mark").wrong]);
});

test("自写的圆盘直接用现成的点选和步进", async () => {
  const app = await start("own", 320);
  expect(app.shows("walk")).toBe(false);
  await app.press("guess-7");
  await app.press("guess-check");
  await app.waitFor("walk-steps-next");
  await app.waitFor("walk >> label:指针指着第 3 页");
  await app.press("walk-steps-next");
  await app.press("walk-steps-next");
  await app.waitFor("walk >> label:指针指着第 7 页");
  expect(app.enabled("walk-steps-next")).toBe(false);
});


for (const width of [1120, 320])
  test(`${width} 宽时画出来的图能一步步走，点线作答`, async () => {
    const app = await start("drawn", width);
    const name = (id: string) => app.accessibility("cut-graph-" + id)?.name ?? "";
    await app.press("walk-steps-next");
    expect(app.accessibility("walk-graph-ab")?.name).toBe("A 到 B，代价 4，正看到这里");
    expect(name("ab")).toBe("A 到 B，代价 4");
    expect(right(app.layout("cut-graph-sheet")!)).toBeLessThanOrEqual(width);
    // The points themselves are not part of the question.
    expect(app.accessibility("cut-graph-a")).toBe(null);
    // A press beside a line, away from its middle, still counts for that line.
    const sheet = app.layout("cut-graph-sheet")!;
    const k = sheet.width / 340;
    await app.press("cut-graph-sheet", { position: { x: 80 * k, y: 71 * k + 5 } });
    expect(name("ab")).toContain("已标记");
    await app.press("cut-graph-sheet", { position: { x: 300 * k, y: 20 * k } });
    await app.press("cut-graph-bc");
    await app.press("cut-check");
    expect([name("ab"), name("bc"), name("bd")].map((n) => n.split("，").pop())).toEqual(["正确", "不对", "漏了"]);
    expect(app.texts("cut-status")).toEqual(["这条路已经断了。"]);
    await app.press("cut-check");
    await app.press("cut-graph-bc");
    await app.press("cut-graph-bd");
    await app.press("cut-check");
    await app.waitFor("drawn-scene >> " + even("断了一条路，最短路从 4 变成 5。图变了就要重新算，原来定下的距离不能照用。", width));
  });

for (const width of [1120, 390])
  test(`${width} 宽时演示能自己往下走，读者动手或滚走就停，可以调速和重播`, async () => {
    const app = await start("moving", width);
    const said = () => app.texts("insert-steps-label").join("");
    const button = () => app.accessibility("insert-steps-play")?.name;
    const until = (words: string) => app.waitUntil(() => said().includes(words));
    const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await app.scroll("specimen-scroll", app.layout("insert")!.y - 120);
    expect(button()).toBe("播放");
    await app.press("insert-steps-tempo");
    await app.press("insert-steps-tempo-2");
    expect(app.accessibility("insert-steps-tempo")?.name).toBe("速度，2 倍");
    expect(right(app.layout("insert-steps-next")!)).toBeLessThanOrEqual(width);
    expect(app.layout("insert-steps-label")!.y).toBeLessThan(app.layout("insert-tree")!.y);
    // The first step comes at once, the second by itself.
    await app.press("insert-steps-play");
    await until("挂到 5 下面");
    expect(button()).toBe("暂停");
    await until("4 和 5 都是红的");
    await app.press("insert-steps-prev");
    await until("挂到 5 下面");
    expect(button()).toBe("播放");
    await rest(2800);
    expect(said()).toContain("挂到 5 下面");
    // Out of sight it stops where it stands.
    // At twice the speed the next step could come before the page has scrolled away.
    await app.press("insert-steps-tempo");
    await app.press("insert-steps-tempo-1");
    await app.press("insert-steps-play");
    await until("4 和 5 都是红的");
    await app.scroll("specimen-scroll", -5000);
    await app.waitUntil(() => button() === "播放");
    expect(said()).toContain("4 和 5 都是红的");
    await app.scroll("specimen-scroll", app.layout("insert")!.y - 120);
    for (let i = 0; i < 2; i++) await app.press("insert-steps-next");
    expect(button()).toBe("重播");
    await app.press("insert-steps-play");
    await until("插入之前");
    expect(button()).toBe("暂停");
    await app.press("insert-steps-play");
    // The tempo is kept by the app, which the next test starts anew.
    expect(button()).toBe("播放");
  });

for (const width of [1120, 320])
  test(`${width} 宽时数据图不越界，指着能看数，点上能作答，数变了图跟着变`, async () => {
    const app = await start("charted", width);
    const sheet = app.layout("charted-scene-three-sheet")!;
    expect(right(sheet)).toBeLessThanOrEqual(width);
    expect(app.accessibility("charted-scene-three")?.name).toContain("页框数 4：FIFO 10，LRU 8，OPT 6");
    await app.press("charted-scene-three-sheet", { position: { x: sheet.width - 12, y: 80 } });
    expect(app.texts("charted-scene-three-reading").join("")).toBe("页框数 55FIFO5LRU5OPT");
    await app.keyboard.press("ArrowLeft");
    expect(app.texts("charted-scene-three-reading").join("")).toBe("页框数 410FIFO8LRU6OPT");
    await app.press("up-chart-4");
    await app.press("up-check");
    expect(app.texts("up-status")).toEqual([lessons.chart.manifest.questions[0].right]);
    await app.press("more-steps-next");
    await app.waitUntil(() => app.texts("more-chart").join("").endsWith("1086"));
  });

for (const width of [1120, 320])
  test(`${width} 宽时访问序列能点着改、按键改、加减一格和恢复，图跟着算`, async () => {
    const app = await start("whole", width);
    const cells = () => Array.from({ length: 16 }, (_, i) => app.accessibility("try-sequence-" + (i + 1))?.name?.split("，")[1] ?? "").join("");
    const chart = () => app.accessibility("try-chart")?.name ?? "";
    expect(cells()).toBe("123412512345");
    expect(chart()).toContain("页框数 4：10");
    expect(right(app.layout("try-sequence-reset")!)).toBeLessThanOrEqual(width);
    const below = app.layout("try-chart")!.y;
    await app.press("try-sequence-7");
    await app.press("try-sequence-to-3");
    await app.waitFor("页框加多，缺页没有变多");
    expect(cells()).toBe("123412312345");
    expect(chart()).not.toContain("页框数 4：10");
    // Picking a place and changing it leaves everything under it where it was.
    expect(app.layout("try-chart")!.y).toBe(below);
    await app.press("try-sequence-7");
    await app.keyboard.press("5");
    await app.waitFor("加到 4 个页框，缺页反而多了");
    await app.keyboard.press("ArrowRight");
    await app.keyboard.press("ArrowUp");
    await app.waitUntil(() => cells() === "123412522345");
    await app.keyboard.press("Backspace");
    await app.waitUntil(() => cells() === "12341252345");
    await app.press("try-sequence-add");
    await app.waitUntil(() => cells() === "123412523451");
    await app.press("try-sequence-reset");
    await app.waitUntil(() => cells() === "123412512345");
    expect(app.enabled("try-sequence-reset")).toBe(false);
  });

// Six kinds of work, one test each: none of them needs another.
const byHand: Record<string, (app: Awaited<ReturnType<typeof start>>, ask: Record<string, (typeof lessons.moves.manifest.questions)[number]>) => Promise<unknown>> = {
  steps: async (app, { steps }) => {
    // Pick one up, press where it goes.
    for (const [to, id] of steps.answer!.entries()) {
      const at = () => steps.pieces!.map((_, i) => app.accessibility("steps-slip-" + i)!.name!.match(/第 (\d) 步/)![1]);
      const there = at().indexOf(String(to + 1));
      if (there === Number(id)) continue;
      await app.press("steps-slip-" + id);
      await app.press("steps-slip-" + there);
      await app.waitUntil(() => at()[Number(id)] === String(to + 1));
    }
  },
  who: (app, ask) => sorted(app, "who", ask.who.answer!),
  queue: (app, ask) => sorted(app, "queue", ask.queue.answer!),
  fields: async (app, ask) => {
    const { answer } = ask.fields;
    // Every one a row too low.
    for (const [i, to] of answer!.entries()) {
      await app.press("fields-link-left-" + i);
      await app.press("fields-link-right-" + ((Number(to) + 1) % 4));
    }
    await app.press("fields-check");
    expect(app.texts("fields-status")).toEqual(["对了 0 处，共 4 处。"]);
    expect(app.accessibility("fields-link-left-0")?.name).toContain("不对");
    await app.press("fields-check");
    await app.press("fields-clear");
    await linked(app, "fields", answer!);
  },
  mapping: (app, ask) => linked(app, "mapping", ask.mapping.answer!),
  // Another way of putting it that is right as well.
  address: async (app, ask) => {
    const { pieces, ways } = ask.address;
    for (const word of ways![2]) await app.press("address-line-word-" + pieces!.indexOf(word));
  },
};
type Answer = readonly (string | number | null)[];
async function sorted(app: Awaited<ReturnType<typeof start>>, name: string, answer: Answer) {
  for (const [i, to] of answer.entries()) {
    if (!to) continue;
    await app.press(name + "-sort-item-" + i);
    await app.press(name + "-sort-bin-" + to, { position: { x: 12, y: 8 } });
  }
}
async function linked(app: Awaited<ReturnType<typeof start>>, name: string, answer: Answer) {
  for (const [i, to] of answer.entries()) {
    if (!to) continue;
    await app.press(name + "-link-left-" + i);
    await app.press(name + "-link-right-" + to);
  }
}
for (const width of [1120, 320])
  for (const name of Object.keys(byHand))
    test(`${width} 宽时动手题 ${name} 能点着做对，做错了标得出是哪一处`, async () => {
      const app = await start("moves", width);
      const ask = Object.fromEntries(lessons.moves.manifest.questions.map((q) => [q.name, q]));
      expect(Object.keys(byHand).every((key) => ask[key])).toBe(true);
      await byHand[name](app, ask);
      expect(right(app.layout(name + "-check")!)).toBeLessThanOrEqual(width);
      await app.press(name + "-check");
      expect(app.texts(name + "-status")).toEqual([ask[name].right]);
    });

test("图变的时候，认得出哪根线是哪根，线头一直搭在它连的东西上", () => {
  // A rotation: what hung on 7 goes to 2, and 11 takes 7 in place of 2.
  expect(match([["11", "2"], ["2", "7"], ["7", "5"]], [["11", "7"], ["7", "2"], ["2", "5"]])).toEqual([0, 1, 2]);
  // An arrow is turned to something else. A line that was not there is new.
  expect(match([["a", "b"]], [["a", "c"], ["c", "b"]])).toEqual([0, undefined]);
  // Two shapes trade heights, and a line goes from the one to the other.
  const where = places(new Map([["x", [0, 0]], ["y", [60, 60]], ["z", [30, 200]]]), new Map([["x", [0, 60]], ["y", [60, 0]], ["z", [30, 200]]]));
  const was: Held = { ends: ["z", "y"], at: [[30, 200], [60, 60]], gap: [0, 0] };
  const now: Held = { ends: ["z", "x"], at: [[30, 200], [0, 60]], gap: [0, 0] };
  for (const k of [0, 0.25, 0.5, 0.8, 1]) {
    const [, [x, y]] = hold(was, now, where, k).at;
    const [left, other] = [where("x", k)[1], where("y", k)[1]];
    expect(Math.abs(y - (left + ((other - left) * x) / 60)) < 1e-9).toBe(true);
  }
  // Written the other way round it is the same line, and does not turn over.
  const [one, back]: Held[] = [{ ends: ["x", "y"], at: [[0, 0], [60, 60]], gap: [0, 0] }, { ends: ["y", "x"], at: [[60, 0], [0, 60]], gap: [0, 0] }];
  expect(hold(one, back, where, 0.5).at).toEqual([[60, 30], [0, 30]]);
  // An arrow keeps off the shape it points at.
  expect(strung({ ends: ["x", "y"], at: [[0, 0], [100, 0]], gap: [0, 20] }).at).toEqual([0, 0, 80, 0]);
  // Quick to start and slow to stop: most of the way is done by half the time.
  expect([along(0), along(1), Math.round(along(0.5) * 100)]).toEqual([0, 1, 82]);
});

test("滑块改一个数，教具跟着变，读屏读到同样的话", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1120, height: 3400, platform: "linux" });
  await app.waitFor("playground");
  await app.press("nav-own");
  await app.waitFor("split-slider");
  await app.waitFor("12388 ÷ 4096 = 3，余 100。页号是 3，页内偏移是 100。");
  await app.drag("label:每页多大，4 KB", { x: 400, y: 0 });
  await app.waitFor("12388 ÷ 16384 = 0，余 12388。页号是 0，页内偏移是 12388。");
  expect(app.accessibility("label:每页多大，16 KB")?.role).toBe("adjustable");
});

test("讲义停不下来时应用照常，保留最后的画面，可以重新开始", async () => {
  const app = await open("./Broken.fixture.tsx", { locale: "zh-CN", width: 800, height: 600 });
  await app.press("加一");
  await app.waitFor("数到 1");
  await app.press("停不下来");
  await app.waitFor("stuck-broken");
  await app.waitFor("数到 1");
  await app.press("加一");
  await app.waitFor("数到 1");
  await app.press("stuck-restart");
  await app.waitFor("数到 0");
  await app.press("加一");
  await app.waitFor("数到 1");
});

for (const width of [1120, 320])
  test(`${width} 宽时整节读得完，步进、数目和三道题都对得上，也不越界`, async () => {
    const app = await start("whole", width);
    const name = (id: string) => app.accessibility(id)?.name ?? "";
    // Shown among the paragraphs it is only read. On the board it leads somewhere.
    expect(name("whole-sequence-4")).not.toContain("点");
    for (let i = 0; i < 9; i++) await app.press("fifo-steps-next");
    await app.waitFor("读 5，已经在内存里，先后不变");
    const note = (id: string) => app.texts(id + "-note").join("");
    await app.waitUntil(() => note("fifo-blocks") === "命中，共缺 9 次");
    await app.press("fifo-visits-4");
    await app.waitFor("读 4，缺页，换出最早装入的 1");
    for (let i = 0; i < 3; i++) await app.press("belady-steps-next");
    await app.waitUntil(() => note("belady-frames4") === "缺页，共缺 7 次");
    for (let i = 0; i < 3; i++) await app.press("belady-steps-next");
    await app.waitUntil(() => note("belady-frames4") === "缺页，共缺 10 次");
    expect(note("belady-frames3")).toBe("命中，共缺 9 次");
    for (const id of ["belady-frames3", "belady-frames4"]) expect(right(app.layout(id)!)).toBeLessThanOrEqual(width);
    for (const task of lessons.replacement.manifest.questions) {
      const kind = task.name === "victim" ? "blocks-" : task.name === "next" ? "sequence-" : "table-";
      for (const id of task.answer!) {
        const part = task.name + "-" + kind + id;
        expect(right(app.layout(part)!)).toBeLessThanOrEqual(width);
        await app.press(part);
      }
      await app.press(task.name + "-check");
      expect(app.texts(task.name + "-status")).toEqual([task.right]);
    }
  });

test("一排方块怎么变成下一排：先来的等着，最左边的被挤出去，其余依次左移，新的落进空位", () => {
  const { pose, lasts, lands } = course(["1", "2", "3"], ["2", "3", "4"]);
  const [come, half, end] = [act.come, (act.come + lands!) / 2, lasts];
  // Nobody moves before the new one stands beside the row.
  expect(pose("4", come * 0.9).side).toBe(1);
  expect(pose("4", come * 0.9).seen).toBe(1);
  for (const [i, id] of ["1", "2", "3"].entries()) expect(pose(id, come * 0.9).x).toBe(i);
  expect(pose("1", half).x).toBeLessThan(0);
  expect(1 - pose("2", half).x).toBeGreaterThan(2 - pose("3", half).x);
  expect(pose("4", half).side).toBe(1);
  expect(pose("1", end).seen).toBe(0);
  for (const [i, id] of ["2", "3", "4"].entries()) expect(Math.abs(pose(id, end).x + pose(id, end).side - i) < 0.02).toBe(true);
  // One that was there already jumps in its place, and nothing else stirs.
  const hit = course(["1", "2", "3"], ["1", "2", "3"], "2");
  expect(hit.pose("2", act.hop / 2).up).toBeGreaterThan(0.2);
  expect(hit.pose("2", hit.lasts).up).toBe(0);
  expect(hit.pose("1", act.hop / 2).up).toBe(0);
  // In a stack the last one goes, and the rest have no reason to move.
  expect(course(["1", "2"], ["1"]).pose("1", 200).x).toBe(0);
  expect(course(["1", "2"], ["1"]).pose("2", 300).up).toBeGreaterThan(0);
});

test("两排并着时先演命中的，缺页的次数等新块落位才加", async () => {
  const app = await start("whole");
  const notes = () => ["belady-frames3-note", "belady-frames4-note"].map((id) => app.texts(id).join(""));
  const bar = app.layout("belady-steps-bar-scrub")!;
  const to = (u: number) => app.drag("belady-steps-bar-scrub", { x: ((u - 3) * (bar.width - 24)) / 6, y: 0 });
  await to(1.08);
  expect(notes()).toEqual(["缺页，共缺 7 次", "缺页，共缺 5 次"]);
  await to(1.4);
  expect(notes()).toEqual(["命中，共缺 7 次", "缺页，共缺 5 次"]);
  await to(1.95);
  expect(notes()).toEqual(["命中，共缺 7 次", "缺页，共缺 6 次"]);
});

test("进度条能停在一步的半路，再按下一步先把这一步走完，播放从这里接着走", async () => {
  const app = await start("whole");
  const told = () => app.texts("fifo-steps-label")[0];
  const step = app.layout("fifo-steps-bar-scrub")!;
  const to = (u: number) => app.drag("fifo-steps-bar-scrub", { x: ((u - 5.5) * (step.width - 24)) / 11, y: 0 });
  await to(3.55);
  expect(told()).toBe("读 1，缺页，换出最早装入的 2");
  await app.press("fifo-steps-next");
  expect(told()).toBe("读 1，缺页，换出最早装入的 2");
  await app.press("fifo-steps-next");
  expect(told()).toBe("读 2，缺页，换出最早装入的 3");
  await app.press("fifo-steps-prev");
  await app.press("fifo-steps-prev");
  expect(told()).toBe("读 4，缺页，换出最早装入的 1");
  for (let i = 0; i < 4; i++) await app.press("fifo-steps-next");
  await app.waitUntil(() => app.texts("fifo-blocks-note").join("") === "命中，共缺 7 次");
  expect(told()).toBe("读 1，已经在内存里，先后不变");
  await app.press("fifo-steps-play");
  await app.waitFor("读 2，已经在内存里，先后不变");
  await app.press("fifo-steps-play");
  expect(app.accessibility("fifo-steps-play")?.name).toBe("播放");
  await app.press("fifo-visits-4");
  await app.waitUntil(() => told() === "读 4，缺页，换出最早装入的 1");
});

for (const width of [1120, 320])
  test(`${width} 宽时公式、插图和出处都在，出处就地打开，两道题做得对`, async () => {
    const app = await start("paging", width);
    const said = lessons.paging.manifest;
    const count = (id: string) => app.layout(id) !== undefined;
    for (const node of ["drawing", "larger", "unknown"]) expect(count(node) || count("paging-" + node)).toBe(true);
    // A formula is read as words, and keeps to the column.
    expect(app.texts("paging").join("")).not.toContain("$");
    await app.press("cite-2");
    await app.waitFor("cite-note");
    expect(app.texts("cite-note").join("")).toContain("快表的基本做法");
    expect(right(app.layout("cite-note")!)).toBeLessThanOrEqual(width);
    await app.keyboard.press("Escape");
    await app.waitUntil(() => !app.texts().join("").includes("快表的基本做法"));
    const [larger, unknown] = said.questions;
    for (const [i, blank] of larger.blanks!.entries()) await app.type("larger-blank-" + i, blank.answer);
    await app.press("larger-check");
    expect(app.texts("larger-status")).toEqual([larger.right]);
    await app.press("unknown-option-1");
    await app.press("unknown-check");
    expect(app.texts("unknown-status")).toEqual([unknown.right]);
  });

test("正文里的图、教具和小节各留各的空", async () => {
  const app = await start("whole");
  // A long lesson comes from the top down.
  await app.waitFor("多给一个页框，反而更糟");
  const box = (id: string) => app.layout(id)!;
  const under = (a: string, b: string) => box(b).y - box(a).y - box(a).height;
  // The space around a tool is the same wherever two of them are looked at.
  const [figure, tool, section] = [t.gap.block, t.pilot.gap.tool, t.pilot.gap.section];
  expect(figure < tool && tool < section).toBe(true);
  const heading = app.layout("多给一个页框，反而更糟")!;
  expect(heading.y - box("victim").y - box("victim").height).toBeGreaterThanOrEqual(section);
  const before = app.layout(even("给程序 3 个页框，前三次正好填满。从第 4 次开始，每装入一页都要先换出一页。"))!;
  expect(box("fifo").y - before.y - before.height).toBe(tool);
  expect(under("fifo", "victim")).toBeGreaterThan(tool * 2);
});

test("文字选项、写一写和填错的反馈，放进讲义里也能用，还能再试一次", async () => {
  const app = await open("./Asked.fixture.tsx", { locale: "zh-CN", width: 800, height: 3000 });
  await app.press("belady-any-option-0");
  await app.press("belady-any-check");
  await app.waitFor("讲义里那串访问就变多了。");
  // Trying again would mean nothing if the answer were shown now.
  expect(app.accessibility("belady-any-option-2")?.name).not.toContain("正确");
  await app.press("belady-any-check");
  await app.press("belady-any-option-2");
  await app.press("belady-any-check");
  await app.waitFor("多数访问序列会因为页框变多而少缺页，但 FIFO 不保证这一点。");
  await app.type("tell-difference-text", "看的时间不一样");
  await app.press("tell-difference-check");
  expect(app.texts("tell-difference-status").join("")).toContain("参考说法");
  await app.type("lookup-blank-0", "12308");
  await app.press("lookup-check");
  expect(app.texts("lookup-status").join("")).toContain("应该换成页框号");
});
