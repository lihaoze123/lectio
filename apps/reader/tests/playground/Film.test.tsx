import { expect, open, test } from "nsh/test";
import { act } from "../../src/ui/design/motion";
import { cut } from "../../playground/compose/film";

test("一步里的几张图依次演，连着变的按时间排开，没有图的一步不动", () => {
  const all = Array.from({ length: 25 }, (_, i) => i + 2);
  const [first, two, none, runs] = cut([{ frames: [0] }, { frames: [1, 2] }, { frames: [] }, { frames: all, smooth: true }]);
  expect(first.lasts).toBe(0);
  expect(two.turns.map(({ from, to }) => [from, to])).toEqual([[0, 1], [1, 2]]);
  expect(two.turns[1].begins - two.turns[0].ends).toBe(act.between);
  expect(none.lasts).toBe(0);
  // It begins where the last picture stands, so nothing comes first.
  expect(runs.turns.length).toBe(24);
  expect(runs.lasts).toBe(act.flow);
  expect(Math.round(runs.turns[11].ends)).toBe(act.flow / 2);
  // Slow at both ends.
  const long = runs.turns.map((turn) => turn.ends - turn.begins);
  expect(long[0]).toBeGreaterThan(2 * long[12]);
  runs.turns.slice(1).forEach((turn, i) => expect(turn.begins).toBe(runs.turns[i].ends));
  // Another picture stands there: it turns into the beginning first.
  expect(cut([{ frames: [0] }, { frames: [1, 2, 3], smooth: true }])[1].turns.map((turn) => turn.from)).toEqual([0, 1, 2]);
});

const page = async (nav: string, board: string, width = 1120) => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 1100, platform: "linux" });
  await app.waitFor("playground");
  if (width < 1048) {
    await app.keyboard.press("mod+b");
    await app.waitFor("nav-" + nav);
  }
  await app.press("nav-" + nav);
  await app.waitFor(board);
  await app.scroll("specimen-scroll", app.layout(board)!.y - 120);
  return app;
};

for (const width of [1120, 390])
  test(`${width} 宽时连着变的图跟着进度条走，能停在半路，也能往回拖`, async () => {
    const app = await page("demand", "wait", width);
    const said = () => app.accessibility("wait-wait")!.name!;
    const time = () => Number(/一次 (\d+) 纳秒/.exec(said())![1]);
    const bar = app.layout("wait-steps-bar-scrub")!;
    const to = (u: number) => app.drag("wait-steps-bar-scrub", { x: (u - 0.5) * (bar.width - 24), y: 0 });
    expect(time()).toBe(100);
    await to(0.6);
    await app.waitUntil(() => time() > 5500 && time() < 8500);
    await to(0.25);
    await app.waitUntil(() => time() > 100 && time() < 3000);
    await app.press("wait-steps-next");
    await app.waitUntil(() => time() === 10100);
    await app.press("wait-steps-prev");
    await app.waitUntil(() => time() === 100);
  });

test("一步里先后演两拍，点着的部位一直亮着", async () => {
  const app = await page("moving", "turn");
  const root = () => app.accessibility("turn-tree")?.name;
  await app.waitUntil(() => !!root()?.includes("根是 20"));
  await app.press("turn-steps-next");
  await app.waitUntil(() => !!root()?.includes("根是 40"));
  await app.waitFor("30 先改挂到 20 下面，40 再上来");
  expect(app.accessibility("turn-tree-n30")?.selected).toBe(true);
  await app.press("turn-steps-prev");
  await app.waitUntil(() => !!root()?.includes("根是 20"));
});

test("走到不动的一步，时间线只往前走，不跳回开头", async () => {
  const app = await open("./Clock.fixture.tsx", { locale: "zh-CN", width: 400, height: 300 });
  const been = () => app.texts("been")[0].split(" ").map(Number);
  for (const step of [1, 2, 3]) {
    await app.press("next");
    await app.waitUntil(() => been().at(-1) === step);
  }
  const all = been();
  expect(all.filter(Number.isNaN)).toEqual([]);
  expect(all).toEqual([...all].sort((a, b) => a - b));
});
