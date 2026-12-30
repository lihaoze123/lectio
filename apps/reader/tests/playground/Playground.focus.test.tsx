import { expect, open, test } from "nsh/test";

// Headless only: under --target linux the test keyboard does not move focus on Tab.
test("焦点环空出间隙并保留选中边，选中不改变字重", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 920, platform: "linux" });
  await app.press("nav-single");
  await app.press("single-0");
  const layers = () => app.viewStyle("single-0")!.boxShadow ?? [];
  const edge = () => layers().find((layer) => layer.inset)?.spread;
  const ring = () => layers().filter((layer) => !layer.inset).map((layer) => layer.spread);
  expect(edge()).toBe(2);
  expect(ring()).toEqual([]);
  for (let i = 0; i < 60 && !ring().length; i++) await app.keyboard.press("tab");
  expect(app.accessibility("single-0")?.checked).toBe("true");
  expect(ring()).toEqual([2, 4]);
  expect(edge()).toBe(2);
  await app.press("nav-actions");
  for (const pace of ["pace-1", "pace-0"]) {
    await app.press(pace);
    expect(app.spanStyle("id:pace-0 >> text:正常速度").fontWeight).toBe(500);
    expect(app.spanStyle("id:pace-1 >> text:放慢 5 倍").fontWeight).toBe(500);
  }
  // A disabled control changes ink. Nothing goes translucent.
  expect(app.enabled("press-reset")).toBe(false);
  expect(app.viewStyle("press-reset")!.effectiveOpacity).toBe(1);
});

test("讲义里的滑块能用键盘改", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1120, height: 3400, platform: "linux" });
  await app.press("nav-own");
  await app.waitFor("split-slider");
  await app.press("guess-7");
  const ringed = () => app.viewStyle("label:每页多大，4 KB")!.boxShadow?.some((layer) => layer.spread === 4);
  for (let i = 0; i < 90 && !ringed(); i++) await app.keyboard.press("tab");
  expect(ringed()).toBe(true);
  await app.keyboard.press("home");
  await app.waitFor("12388 ÷ 1024 = 12，余 100。页号是 12，页内偏移是 100。");
  await app.keyboard.press("right");
  await app.waitFor("12388 ÷ 2048 = 6，余 100。页号是 6，页内偏移是 100。");
});
