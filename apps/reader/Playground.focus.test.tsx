import { expect, open, test } from "nsh/test";

// Headless only: under --target linux the test keyboard does not move focus on Tab.
test("焦点环空出间隙并保留选中边，选中不改变字重", async () => {
  const app = await open("./Playground.tsx", { width: 1200, height: 920, platform: "linux" });
  await app.press("nav-single");
  await app.press("single-0");
  const layers = () => app.viewStyle("single-0")!.boxShadow ?? [];
  const edge = () => layers().find((layer) => layer.inset)?.spread;
  const ring = () => layers().filter((layer) => !layer.inset).map((layer) => layer.spread);
  expect(edge()).toBe(2);
  expect(ring()).toEqual([]);
  for (let i = 0; i < 40 && !ring().length; i++) await app.keyboard.press("tab");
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
