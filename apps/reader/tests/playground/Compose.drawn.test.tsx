import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";
import { along } from "../../src/ui/design/motion";
import { hold, match, places, strung, type Held } from "../../src/compose/tween";
import { start, even, right } from "./compose";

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
    await app.waitUntil(() => cells() === "123412512345");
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
