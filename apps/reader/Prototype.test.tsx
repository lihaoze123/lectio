import { expect, open, test } from "nsh/test";

test("早期阅读器可以阅读讲义，进入自测前不计分", async () => {
  const app = await open("./Prototype.tsx", {
    width: 1000,
    height: 820,
    platform: "linux",
    reducedMotion: true,
  });
  await app.waitFor("section-title");
  await app.press("jump-quiz");
  await app.waitUntil(() => app.layout("quiz-notice")?.clipped === false);
  expect(app.texts()).toContain("正式测评，提交后会在本机记录答案和得分。");
  expect(app.requests()).toEqual([]);
  const title = app.layout("quiz-title")!;
  const notice = app.layout("quiz-notice")!;
  const prompt = app.layout("quiz-prompt")!;
  expect(notice.y - title.y - title.height).toBeCloseTo(4, 0);
  expect(prompt.y - notice.y - notice.height).toBeCloseTo(24, 0);
  expect(prompt.x).toBe(title.x);
});

test("宽窗按需双栏，缩窄后只显示最后打开的面板，关闭后回到原文", async () => {
  const app = await open("./Prototype.tsx", {
    width: 1360,
    height: 900,
    platform: "linux",
    reducedMotion: true,
  });
  expect(app.shows("outline")).toBe(false);
  expect(app.shows("preferences")).toBe(false);
  const column = app.layout("column")!;
  expect(column.x * 2 + column.width).toBe(1360);
  await app.press("outline-toggle");
  await app.waitFor("outline");
  await app.press("settings-toggle");
  await app.waitFor("preferences");
  expect(app.shows("outline")).toBe(true);
  expect(app.layout("outline")!.x).toBeLessThan(app.layout("column")!.x);
  expect(app.layout("preferences")!.x).toBeGreaterThan(app.layout("column")!.x);
  const height = app.layout("block-5")!.height;
  await app.press("size-1");
  await app.waitUntil(() => app.layout("block-5")!.height > height);
  await app.press("scheme-dark");
  await app.waitUntil(() => app.accessibility("scheme-dark")?.checked === "true");
  await app.setViewport(390, 840);
  await app.waitUntil(() => !app.shows("outline") && app.shows("preferences"));
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("preferences"));
  expect(app.shows("outline")).toBe(false);
  await app.press("settings-toggle");
  await app.waitFor("preferences");
  expect(app.accessibility("size-1")?.checked).toBe("true");
  await app.press("size--1");
  await app.press("scheme-light");
  await app.press("size-0");
  await app.press("scheme-system");
  await app.press("close-right");
  await app.waitUntil(() => !app.shows("preferences"));
  expect(app.storage()).toEqual({});
});

test("目录跳到真实小节，切换阅读字号保持当前位置，测评与推演独立", async () => {
  const app = await open("./Prototype.tsx", {
    platform: "linux",
    width: 1120,
    height: 800,
    reducedMotion: true,
  });
  await app.press("outline-toggle");
  await app.waitFor("four");
  await app.press("four");
  await app.waitUntil(() => app.layout("block-9")?.clipped === false);
  await app.press("compare");
  await app.waitUntil(() => app.layout("pane-1")?.clipped === false);
  const y = app.layout("block-17")!.y;
  await app.press("settings-toggle");
  await app.waitFor("preferences");
  expect(app.shows("outline")).toBe(false);
  await app.press("size-1");
  await app.waitUntil(() => app.accessibility("size-1")?.checked === "true");
  await app.waitUntil(() => Math.abs(app.layout("block-17")!.y - y) < 2);
  await app.press("outline-toggle");
  await app.press("belady");
  await app.waitUntil(() => app.layout("block-42")?.clipped === false);
  expect(app.accessibility("belady")?.selected).toBe(true);
  await app.press("quiz");
  await app.waitUntil(() => app.layout("quiz-title")?.clipped === false);
  expect(app.accessibility("quiz")?.selected).toBe(true);
  expect(app.storage()).toEqual({});
});
