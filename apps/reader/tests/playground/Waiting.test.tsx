// 等待和空状态：快的什么都不说，慢的才说；空的地方有一件能做的事。
import { expect, open, test } from "nsh/test";

const phone = { locale: "zh-CN", width: 390, height: 844, platform: "linux", reducedMotion: true } as const;

test("很快就好的什么都不说，慢的才说在等，按钮宽度不变，再按没有用", async () => {
  const app = await open("../../Playground.tsx", { ...phone, width: 1280, height: 2400 });
  await app.waitFor("nav-controls");
  await app.press("nav-controls");
  await app.waitFor("control-slow");
  const wide = app.layout("control-slow")!.width;
  await app.press("control-quick");
  for (let i = 0; i < 8; i++) {
    expect(app.shows("正在导入")).toBe(false);
    await app.wait(60);
  }
  await app.press("control-slow");
  await app.wait(150);
  expect(app.shows("正在导入")).toBe(false);
  await app.waitFor("正在导入");
  expect(app.layout("control-slow")!.width).toBe(wide);
  expect(app.accessibility("control-slow")?.name).toBe("正在导入");
  await app.press("control-slow");
  await app.waitUntil(() => !app.shows("正在导入"), { timeout: 4000 });
});

test("没有题的一章说清楚，按一下去地图上的那一章", async () => {
  const app = await open("../../playground/Handheld.tsx", phone);
  await app.waitFor("path");
  await app.press("tab-practice");
  await app.press("chapter-0");
  await app.waitFor("chapter-back");
  if (!app.shows("这一章没有练习题")) {
    await app.press("chapter-back");
    await app.press("chapter-1");
  }
  await app.waitFor("这一章没有练习题");
  await app.press("chapter-learn");
  await app.waitFor("path");
});

test("书都移除后，每一页都说清楚，按空位里的那一块和按钮一样能导入", async () => {
  const app = await open("../../playground/Handheld.tsx", phone);
  await app.waitFor("path");
  await app.press("tab-shelf");
  for (const id of ["os", "binary"]) {
    await app.press("more-" + id);
    await app.press("remove");
    await app.press("ask-yes");
    await app.waitUntil(() => !app.shows("line-" + id) && !app.shows("ask-yes"));
  }
  await app.waitFor("no-books");
  await app.press("tab-practice");
  await app.waitFor("import-first");
  await app.press("tab-learn");
  await app.waitFor("import-first");
  await app.press("import-first-place");
  await app.waitFor("file-os");
  await app.press("file-os");
  await app.waitFor("path");
});

test("震动可以关，电脑上没有这一项", async () => {
  const app = await open("../../playground/Handheld.tsx", { ...phone, height: 1400, platform: "android" });
  await app.waitFor("path");
  await app.press("tab-shelf");
  expect(app.accessibility("buzz-0")?.selected).toBe(true);
  await app.press("buzz-1");
  await app.waitUntil(() => app.accessibility("buzz-1")?.selected === true);
  const desk = await open("../../playground/Flow.tsx", { ...phone, width: 1280, height: 1400 });
  await desk.press("settings");
  await desk.waitFor("motion-0");
  expect(desk.shows("buzz-0")).toBe(false);
});
