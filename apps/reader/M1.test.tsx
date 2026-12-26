import { expect, open, test } from "nsh/test";
import { sample } from "./src/lab/sample.generated";

const entry = "./M1.tsx";

test("两种容量的 FIFO 轨迹、边界与重置", async () => {
  const app = await open(entry, { width: 360, height: 760, reducedMotion: true });
  await app.press("outline-toggle");
  await app.waitFor("demo");
  await app.press("demo");
  await app.waitUntil(() => app.layout("inline-panel")?.clipped === false);
  expect(app.texts()).toContain("第 3 步");
  expect(app.storage()).toEqual({});
  await app.press("inline-reset");
  expect(app.enabled("inline-back")).toBe(false);
  expect(app.accessibility("inline-next")?.name).toBe("下一步");
  for (let i = 0; i < 12; i++) await app.press("inline-next");
  expect(app.texts()).toContain("缺页 9 次");
  expect(app.enabled("inline-next")).toBe(false);
  await app.press("inline-frames");
  expect(app.texts()).toContain("缺页 10 次");
  await app.press("inline-reset");
  expect(app.texts()).toContain("缺页 0 次");
  for (let i = 0; i < 12; i++) await app.press("inline-next");
  expect(app.texts()).toContain("缺页 10 次");
  await app.press("inline-back");
  expect(app.texts()).toContain("缺页 9 次");
  await app.press("inline-reset");
  expect(app.enabled("inline-reset")).toBe(false);
  expect(app.texts()).toContain("缺页 0 次");
  expect(Object.keys(app.storage()).length).toBe(1);
});

test("弹层与正文共用状态，恢复时只读实验游标", async () => {
  const app = await open(entry, { platform: "linux", width: 900, height: 720, reducedMotion: true });
  await app.press("outline-toggle");
  await app.waitFor("demo");
  await app.press("demo");
  await app.waitUntil(() => app.layout("inline-panel")?.clipped === false);
  const before = app.layout("inline-panel")!.y;
  await app.press("inline-frames");
  await app.press("inline-reset");
  await app.press("inline-next");
  await app.press("inline-toggle");
  await app.waitFor("full-next");
  await app.press("full-next");
  await app.press("full-toggle");
  await app.waitUntil(() => !app.shows("full-panel"));
  expect(app.texts()).toContain("第 2 步");
  expect(app.layout("inline-panel")!.y).toBeCloseTo(before, 0);
  await app.press("inline-toggle");
  await app.waitFor("full-panel");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("full-panel"));
  const storage = app.storage();
  expect(Object.keys(storage).length).toBe(1);
  const restored = await open(entry, { storage });
  await restored.waitFor("第 2 步");
  expect(restored.accessibility("inline-frames")?.name).toBe("改用 3 个页框");
  expect(restored.texts()).toContain("缺页 2 次");
  const damaged = await open(entry, {
    storage: { [Object.keys(storage)[0]]: '{"capacity":4,"step":300}' },
  });
  await damaged.waitFor("上次的演示记录无法读取，已从头开始。");
  expect(damaged.texts()).toContain("缺页 0 次");
});

test("正文窄屏重排，锚点和测评预览不产生学习记录", async () => {
  const app = await open(entry, {
    platform: "linux",
    width: 1000,
    height: 720,
    colorScheme: "light",
    reducedMotion: true,
  });
  expect(app.layout("pane-1")!.x).toBeGreaterThan(app.layout("pane-0")!.x);
  await app.setColorScheme("dark");
  await app.setViewport(360, 740);
  await app.waitUntil(() => app.layout("pane-1")!.y > app.layout("pane-0")!.y);
  for (const id of ["column", "inline-panel", "pane-0", "pane-1", "queue-image", "jump-quiz"]) {
    const box = app.layout(id)!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
  await app.press("jump-quiz");
  await app.waitUntil(() => app.layout("quiz-title")?.clipped === false);
  await app.press("outline-toggle");
  await app.waitFor("top");
  await app.press("top");
  await app.waitUntil(() => app.layout("section-title")?.clipped === false);
  expect(app.storage()).toEqual({});
  expect(app.requests()).toEqual([]);
});

test("定位第七步，切换容量，展开后两种队列同步前进与回退", async () => {
  const app = await open(entry, { platform: "linux", width: 1100, height: 800, reducedMotion: true });
  await app.press("outline-toggle");
  await app.waitFor("demo");
  await app.press("demo");
  await app.waitFor("inline-seek-7");
  await app.press("inline-seek-7");
  expect(app.accessibility("inline-seek-7")?.selected).toBe(true);
  expect(app.texts("inline-queue")).toEqual(["125"]);
  expect(app.texts()).toContain("缺页 7 次");
  await app.press("inline-frames");
  expect(app.texts("inline-queue")).toEqual(["2345"]);
  expect(app.texts()).toContain("缺页 5 次");
  expect(app.accessibility("inline-seek-7")?.selected).toBe(true);
  await app.press("inline-toggle");
  await app.waitFor("full-next");
  await app.press("full-next");
  expect(app.texts("full-queue-3")).toEqual(["125"]);
  expect(app.texts("full-queue-4")).toEqual(["3451"]);
  expect(app.texts()).toContain("命中页面 1，队列顺序不变。");
  expect(app.texts()).toContain("换出队首的 2，装入页面 1。");
  await app.press("full-back");
  expect(app.texts("full-queue-4")).toEqual(["2345"]);
  await app.press("full-toggle");
  await app.waitUntil(() => !app.shows("full-panel"));
  expect(app.texts("inline-queue")).toEqual(["2345"]);
  expect(app.texts()).toContain("第 7 步");
});

test("同级小节、段落和演示统一间距，窄窗保持对齐", async () => {
  const app = await open(entry, { width: 1120, height: 850, platform: "linux", reducedMotion: true });
  const blocks = sample.blocks.map((b) => "block-" + b.line);
  function gap(a: string, b: string) {
    const previous = app.layout(a)!;
    return app.layout(b)!.y - previous.y - previous.height;
  }
  for (const width of [1120, 360]) {
    await app.setViewport(width, 820);
    await app.waitUntil(() => app.layout("column")?.width === Math.min(width, 752));
    expect(gap("section-title", blocks[0])).toBeCloseTo(8, 0);
    const left = app.layout("section-title")!.x;
    for (const [i, b] of sample.blocks.entries()) {
      expect(app.layout(blocks[i])!.x).toBe(left);
      if (b.kind === "markdown" && b.value.startsWith("## ")) {
        expect(gap(blocks[i - 1], blocks[i])).toBeCloseTo(32, 0);
        expect(gap(blocks[i], blocks[i + 1])).toBeCloseTo(12, 0);
      }
      if (b.kind === "fifo") {
        expect(gap(blocks[i - 2], blocks[i - 1])).toBeCloseTo(16, 0);
        expect(gap(blocks[i - 1], "inline-panel")).toBeCloseTo(24, 0);
      }
    }
    const a = app.layout("pane-0")!;
    const b = app.layout("pane-1")!;
    expect(a.width).toBeCloseTo(b.width, 0);
    expect(width === 360 ? b.y - a.y - a.height : b.x - a.x - a.width).toBeCloseTo(24, 0);
  }
});
