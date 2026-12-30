import { expect, open, test } from "nsh/test";
import { hurried, replacement, slowMotion, sprung, teaching, wave } from "../../src/ui/design/motion";
import { installDesign } from "../../src/ui/design/theme";

test("换页三拍在 300 ms 内收完，连点压到 100 ms，正式阅读器保持原时长", () => {
  const end = (c: { delay: number; duration: number }) => c.delay + c.duration;
  installDesign();
  expect(replacement(true, false).shift.duration).toBe(180);
  expect(replacement(true, false).leave.fade.duration).toBe(64);
  expect(hurried(0)).toBe(false);
  installDesign({ pilot: true });
  const beats = replacement(true, false);
  expect([end(beats.leave.move), end(beats.shift), end(beats.arrive.move)]).toEqual([100, 220, 300]);
  expect(beats.leave.move.delay < beats.shift.delay && beats.shift.delay < beats.arrive.move.delay).toBe(true);
  expect(end(replacement(true, true).arrive.move)).toBe(100);
  expect(end(replacement(false, false).arrive.move)).toBe(180);
  expect([hurried(299), hurried(300)]).toEqual([true, false]);
  for (const n of [2, 4, 5, 9]) expect(wave(n - 1, n) + teaching().duration <= 300).toBe(true);
  expect(wave(0, 1)).toBe(0);
  slowMotion.set(true);
  expect(end(replacement(true, false).arrive.move)).toBe(1500);
  slowMotion.set(false);
  installDesign();
});

for (const quiet of [false, true])
  test("动效总览里就位、落定、讲解和出入都能操作" + (quiet ? "，减少动态时结果相同" : ""), async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 940, platform: "linux", reducedMotion: quiet });
    await app.press("nav-motion");
    await app.press("stop-3");
    expect(app.accessibility("stop-3")?.checked).toBe("true");
    const from = app.accessibility("loose")?.name;
    await app.press("loose");
    expect(app.accessibility("loose")?.name === from).toBe(false);
    await app.press("beats-next");
    expect(app.texts("beats-label").join("")).toBe("读 4，最早装入的 1 离开");
    await app.waitUntil(() => app.accessibility("beats-row")?.name === "从左到右：第 2 页、第 3 页、第 4 页");
    for (let i = 0; i < 2; i++) await app.press("beats-next");
    await app.press("beats-prev");
    expect(app.texts("beats-label").join("")).toBe("读 1，2 离开");
    await app.press("praise-check");
    expect(app.accessibility("praise-3")?.name).toContain("正确");
    expect(app.shows("praise-3-mark-animated")).toBe(!quiet);
    await app.press("praise-check");
    expect(app.accessibility("praise-3")?.name.includes("正确")).toBe(false);
    await app.press("praise-finish");
    expect(app.shows("praise-done")).toBe(true);
    await app.press("kind-menu");
    await app.press("kind-item-第 9 步");
    await app.waitFor("菜单，第 9 步");
    const below = app.layout("kind-below")!.y;
    await app.press("kind-expand");
    expect(app.layout("kind-below")!.y > below).toBe(true);
    await app.press("kind-expand");
    expect(app.shows("kind-detail")).toBe(false);
  });

test("320 px 下动效总览不溢出", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 900, platform: "linux" });
  await app.keyboard.press("mod+b");
  await app.waitFor("nav-motion");
  await app.press("nav-motion");
  await app.waitFor("kind-place");
  for (const id of ["kind-place", "kind-settle", "kind-teach", "kind-praise", "kind-enter", "beats-next", "stop-3", "pace-1"]) {
    const box = app.layout(id)!;
    expect(box.x >= 0 && box.x + box.width <= 320).toBe(true);
  }
});

test("连着换滑块、放下、答对和学完一个，都走得到头", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 940 });
  await app.press("nav-motion");
  await app.press("lively-tab-shelf");
  const from = app.accessibility("loose")?.name;
  await app.press("loose");
  expect(app.accessibility("loose")?.name === from).toBe(false);
  await app.press("lively-choice-0");
  await app.press("lively-check");
  await app.waitFor("再试一次");
  await app.press("lively-finish");
});

test("弹簧从多远的地方来，冲过头都不超过 8", () => {
  installDesign({ pilot: true });
  for (const far of [40, 160, 640, 1600]) {
    let most = 0;
    for (let time = 0; time < 1200; time += 4) most = Math.max(most, (sprung(time, 460, "lively", far) - 1) * far);
    expect(most > 1 && most <= 8.01).toBe(true);
  }
  installDesign();
});

for (const quiet of [false, true])
  test("答错后解释当即写好，重试收起，再错还会出现" + (quiet ? "，减少动态时相同" : ""), async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1100, height: 900, reducedMotion: quiet });
    await app.press("nav-single");
    for (const wrong of ["single-0", "single-3"]) {
      await app.press(wrong);
      await app.press("single-check");
      expect(app.accessibility(wrong)?.name?.includes("你的选择")).toBe(true);
      expect(app.texts("single-status").join("").startsWith("检查前")).toBe(false);
      await app.press("single-check");
      expect(app.accessibility(wrong)?.name?.includes("你的选择")).toBe(false);
    }
  });
