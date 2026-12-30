import { expect, open, test } from "nsh/test";

const start = async (width: number, fontScale = 1) => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 1500, fontScale, platform: "linux" });
  await app.waitFor("playground");
  if (width < 1048) {
    await app.keyboard.press("mod+b");
    await app.waitFor("讲义内容");
  }
  await app.press("讲义内容");
  await app.waitFor("content");
  return app;
};
const right = (box: { x: number; width: number }) => box.x + box.width;

test("正文能指到代码的某一行，一次只突出一行，再点收起", async () => {
  const app = await start(1120);
  const on = (id: string) => app.accessibility("content-code-" + id)?.selected;
  await app.press("第\u00a06\u00a0行");
  expect(on("walk")).toBe(true);
  await app.press("第\u00a07\u00a0行");
  expect(on("walk")).toBe(false);
  expect(on("keep")).toBe(true);
  await app.press("第\u00a07\u00a0行");
  expect(on("keep")).toBe(false);
});

test("宽窗里表格整张放下，插图按原大，不出现放大", async () => {
  const app = await start(1120);
  expect(app.shows("content-compare-head")).toBe(true);
  expect(app.shows("content-lookup-head")).toBe(true);
  expect(app.shows("content-compare-scroll")).toBe(false);
  expect(app.layout("content-figure-picture")!.width).toBe(400);
  expect(app.shows("content-figure-enlarge")).toBe(false);
});

for (const width of [390, 320]) {
  test(`${width} 宽时代码折行、公式在加号前断开，查的表分组，比的表仍整张放下`, async () => {
    const app = await start(width);
    const line = app.layout("content-code-enter")!.height;
    expect(app.layout("content-code-read")!.height).toBeGreaterThan(line);
    for (const id of ["read", "walk"]) expect(right(app.layout("content-code-" + id)!)).toBeLessThanOrEqual(width);

    const [hit, miss] = ["hit", "miss"].map((id) => app.layout("content-formula-" + id)!);
    expect(right(miss)).toBeLessThanOrEqual(width - 16);
    if (width === 320) {
      expect(miss.y).toBeGreaterThan(hit.y);
      expect(miss.x).toBe(hit.x);
    }
    expect(app.shows("content-figure-enlarge")).toBe(width === 320);

    await app.scroll("specimen-scroll", 9999);
    expect(app.shows("content-lookup-head")).toBe(false);
    expect(app.layout("content-lookup-used-writer")!.y).toBeGreaterThan(app.layout("content-lookup-used-means")!.y);

    expect(app.shows("content-compare-scroll")).toBe(false);
    expect(right(app.layout("content-compare-small-waste")!)).toBeLessThanOrEqual(width - 16);
    // A value never folds, so every row is as tall as the first.
    expect(app.layout("content-compare-huge")!.height).toBe(app.layout("content-compare-small")!.height);
  });
}

test("缩得太小的插图可以放大看，关掉回到原处", async () => {
  const app = await start(320);
  await app.scroll("specimen-scroll", 500);
  await app.press("content-figure-enlarge");
  await app.waitFor("content-figure-large");
  await app.press("panel-close");
  await app.waitFor("content-figure-large", { state: "gone" });
  expect(app.shows("content-figure-enlarge")).toBe(true);
});

test("大字窄屏放不下时，比的表固定首列，其余横移到最后一列", async () => {
  const app = await start(320, 1.35);
  await app.scroll("specimen-scroll", 9999);
  await app.waitFor("content-compare-scroll");
  expect(app.shows("左右滑动，看其余 3 列")).toBe(true);
  const name = app.layout("content-compare-small-size")!;
  const cell = app.layout("content-compare-small-offset")!;
  expect(name.y).toBe(cell.y);
  expect(name.height).toBe(cell.height);
  await app.scroll("content-compare-scroll", 9999);
  expect(right(app.layout("content-compare-small-waste")!)).toBeLessThanOrEqual(320 - 15);
  expect(app.layout("content-compare-small-size")!.x).toBe(name.x);
});
