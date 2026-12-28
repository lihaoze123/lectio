import { expect, open, test } from "nsh/test";

for (const [platform, width, height] of [
  ["ios", 390, 844],
  ["android", 320, 640],
] as const) {
  test(`FIFO 在 ${platform} 上横拖选步，竖滑和取消不改步`, async () => {
    const app = await open("../../Playground.tsx", { width, height, platform });
    const strip = "fifo-scrub";
    const frame = () => app.layout(strip)!;
    await app.waitFor(strip);
    for (const paired of [false, true]) {
      if (paired) {
        await app.scroll("specimen-scroll", -height);
        await app.press("fifo-compare");
      }
      await app.scroll("specimen-scroll", frame().y - height / 2);
      expect(frame()).toEqual(app.layout("fifo-sequence"));
      const pitch = frame().width / 12;
      const position = { x: 2.5 * pitch, y: frame().height / 2 };
      const before = app.texts("fifo-step");
      await app.touch([{ id: 1, actions: [{ type: "down", target: strip, position }] }]);
      expect(app.texts("fifo-step")).toEqual(before);
      await app.touch([{ id: 1, actions: [{ type: "cancel" }] }]);
      expect(app.texts("fifo-step")).toEqual(before);

      await app.press(strip, { position });
      expect(app.texts("fifo-step")).toEqual(["第 3 / 12 步"]);
      const y = frame().y;
      await app.drag(strip, { x: 0, y: -138 }, { hold: 0 });
      expect(frame().y < y - 90).toBe(true);
      expect(app.texts("fifo-step")).toEqual(["第 3 / 12 步"]);
      const up = frame().y;
      await app.drag(strip, { x: -21, y: 138 });
      expect(frame().y > up + 90).toBe(true);
      expect(app.texts("fifo-step")).toEqual(["第 3 / 12 步"]);

      const start = frame().y;
      await app.dragAndHold(strip, { x: 3.5 * pitch, y: 13 });
      expect(app.texts("fifo-step")).toEqual(["第 10 / 12 步"]);
      await app.drop();
      expect(frame().y).toBe(start);
      expect(app.texts("fifo-step")).toEqual(["第 10 / 12 步"]);
      await app.drag(strip, { x: -frame().width / 2, y: 0 });
      expect(app.texts("fifo-step")).toEqual(["第 1 / 12 步"]);
      expect(frame().y).toBe(start);
    }
  });
}

test("访问序列保留原生滑块的读屏角色和键盘焦点", async () => {
  const app = await open("../../Playground.tsx", { width: 390, height: 844, platform: "linux" });
  await app.waitFor("fifo-scrub");
  expect(app.count("role:adjustable")).toBe(1);
  expect(app.accessibility("label:访问序列")?.role).toBe("adjustable");
  await app.press("fifo-scrub", { position: { x: 2, y: 24 } });
  expect(app.texts("fifo-step")).toEqual(["第 1 / 12 步"]);
  await app.keyboard.press("right");
  expect(app.texts("fifo-step")).toEqual(["第 2 / 12 步"]);
  await app.keyboard.press("end");
  expect(app.texts("fifo-step")).toEqual(["第 12 / 12 步"]);
});

test("知识点页里竖着滑过卡片是滚页，横着拖才是换位", async () => {
  const app = await open("../../playground/Flow.tsx", { width: 390, height: 560, platform: "ios", reducedMotion: true });
  await app.press("step-lru");
  await app.press("bubble-start");
  await app.waitFor("act-order");
  while (app.shows("往下看")) {
    await app.press("proceed");
    await app.wait(60);
  }
  const y = app.layout("act-order")!.y;
  const place = () => app.accessibility("order-page-1")!.name;
  const before = place();
  await app.drag("order-page-1", { x: 0, y: -80 });
  expect(place()).toBe(before);
  expect(Math.abs(app.layout("act-order")!.y - y) > 20).toBe(true);
  await app.drag("order-page-1", { x: 170, y: 0 });
  expect(place()).toContain("第 3 个换出");
});
