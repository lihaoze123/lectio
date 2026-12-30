import { expect, open, test, type App } from "nsh/test";

async function page(id: string, size = { width: 1280, height: 1000 }) {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", ...size, platform: "linux" });
  await app.waitFor("fifo-demo");
  if (size.width < 840) await app.press("nav-open");
  await app.press("nav-" + id);
  await app.waitFor("primitive-title");
  return app;
}
const center = (app: App, id: string) => {
  const b = app.layout(id)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
// Headless layout leaves animated transforms out, so distances come from fixed
// parts (bins, rows) and hold on the GTK host too.
const between = (app: App, a: string, b: string) => {
  const from = center(app, a);
  const to = center(app, b);
  return { x: to.x - from.x, y: to.y - from.y };
};
const settle = (app: App) => app.wait(450);
async function dragTo(app: App, id: string, target: string) {
  await settle(app);
  const a = center(app, id);
  const b = center(app, target);
  await app.drag(id, { x: b.x - a.x, y: b.y - a.y });
}
const label = (app: App, id: string) => app.accessibility(id)?.name ?? "";

test("排序可拖动、点选和用方向键完成，Escape 还原", async () => {
  const app = await page("order");
  expect(app.enabled("order-check")).toBe(false);
  await settle(app);
  await app.drag("order-0", { x: 0, y: -(app.layout("order-0")!.height + 8) });
  expect(label(app, "order-0")).toContain("第 1 步");
  // A drag is not also a press.
  expect(app.accessibility("order-0")?.selected).toBe(false);
  await app.press("order-1");
  await app.keyboard.press("up");
  expect(label(app, "order-1")).toContain("第 3 步");
  await app.keyboard.press("escape");
  expect(label(app, "order-1")).toContain("第 4 步");
  await app.press("order-1");
  await app.press("order-2");
  expect(label(app, "order-1")).toContain("第 2 步");
  await app.press("order-check");
  expect(app.texts("order-status")).toEqual(["顺序全对。"]);
  await app.press("order-check");
  expect(app.enabled("order-0")).toBe(true);
});

test("分类后方块只出现在框里，可改可撤，填满才检查", async () => {
  const app = await page("classify");
  expect(app.enabled("classify-check")).toBe(false);
  await app.press("classify-item-0");
  await app.press("classify-bin-0");
  expect(label(app, "classify-item-0")).toContain("在处理器");
  await app.press("classify-item-1");
  await app.press("classify-bin-0");
  expect(label(app, "classify-item-1")).toContain("在处理器");
  await settle(app);
  await app.drag("classify-item-1", between(app, "classify-bin-0", "classify-bin-1"));
  expect(label(app, "classify-item-1")).toContain("在操作系统");
  await settle(app);
  await app.drag("classify-item-0", { x: 0, y: -240 });
  expect(label(app, "classify-item-0")).toContain("未放");
  for (const [item, bin] of [[0, 1], [2, 0], [3, 1], [4, 0]]) {
    await app.press("classify-item-" + item);
    // The caption is never under a piece.
    await app.press("classify-bin-" + bin, { position: { x: 20, y: 16 } });
  }
  await app.press("classify-check");
  expect(app.texts("classify-status")).toEqual(["放对了 4 块，共 5 块。"]);
  expect(label(app, "classify-item-0")).toContain("不对");
});

test("放置时占用的位置会交换，多余的页可以留在外面", async () => {
  const app = await page("place");
  for (const [item, bin] of [[0, 0], [2, 2]]) {
    await app.press("place-item-" + item);
    await app.press("place-bin-" + bin);
  }
  await settle(app);
  await app.drag("place-item-2", between(app, "place-bin-2", "place-bin-0"));
  expect(label(app, "place-item-2")).toContain("在队首");
  expect(label(app, "place-item-0")).toContain("在队尾");
  await app.press("place-item-3");
  await app.press("place-bin-1");
  await app.press("place-check");
  expect(app.texts("place-status").join("")).toContain("全对");
});

test("配对可拉线也可点两端，改连会让出原来的一端", async () => {
  const app = await page("match");
  await dragTo(app, "match-left-0", "match-right-2");
  expect(label(app, "match-left-0")).toContain("连到查页表的哪一行");
  await app.press("match-left-1");
  await app.press("match-right-2");
  expect(label(app, "match-left-0")).toContain("未连接");
  for (const [a, b] of [[1, 3], [0, 2], [2, 0], [3, 1]]) {
    await app.press("match-left-" + a);
    await app.press("match-right-" + b);
  }
  // The right end can start too, by a press or a drag.
  await app.press("match-right-2");
  await app.press("match-left-0");
  expect(label(app, "match-left-0")).toContain("未连接");
  await dragTo(app, "match-right-2", "match-left-0");
  expect(label(app, "match-left-0")).toContain("连到查页表的哪一行");
  await app.press("match-check");
  expect(app.texts("match-status").join("")).toContain("全对");
});

test("连线允许空着一端，再点已连的一端就断开", async () => {
  const app = await page("connect");
  await dragTo(app, "connect-left-2", "connect-right-2");
  await app.press("connect-left-2");
  await app.press("connect-right-2");
  expect(label(app, "connect-left-2")).toContain("未连接");
  await dragTo(app, "connect-left-0", "connect-right-2");
  await dragTo(app, "connect-left-1", "connect-right-0");
  await dragTo(app, "connect-left-3", "connect-right-1");
  await app.press("connect-check");
  expect(app.texts("connect-status").join("")).toContain("全对");
});

test("拼装点一下进出，拖动可以插到中间，交换乘数也算对", async () => {
  const app = await page("assemble");
  for (const id of [5, 1, 3, 0]) await app.press("assemble-word-" + id);
  await settle(app);
  // From the end of the line back over the third block.
  await app.press("assemble-word-2");
  await settle(app);
  const wide = (id: number) => app.layout("assemble-word-" + id)!.width + 8;
  await app.drag("assemble-word-2", {
    x: -(wide(3) + wide(0) + wide(2) / 2 - 12),
    y: 0,
  });
  expect(label(app, "assemble-line")).toBe("算式：页大小 × 页框号 + 页内偏移");
  await app.press("assemble-word-4");
  await app.press("assemble-word-4");
  expect(label(app, "assemble-word-4")).toContain("未用");
  await app.press("assemble-check");
  expect(app.texts("assemble-status").join("")).toContain("全对");
});

test("调节同步更新缺页数，到 4 个页框时发现异常", async () => {
  const app = await page("adjust");
  await app.press("adjust-more");
  expect(app.texts("adjust-total")).toEqual(["9"]);
  await app.press("adjust-more");
  expect(app.texts("adjust-total")).toEqual(["10"]);
  expect(app.texts("adjust-status").join("")).toContain("找到了");
});

test("标记可横划多处，从已标处再划就擦掉", async () => {
  const app = await page("mark");
  await settle(app);
  const a = center(app, "mark-0");
  const b = center(app, "mark-1");
  await app.drag("mark-0", { x: b.x - a.x, y: 0 });
  expect(app.accessibility("mark-0")?.selected).toBe(true);
  expect(app.accessibility("mark-1")?.selected).toBe(true);
  await app.drag("mark-0", { x: b.x - a.x, y: 0 });
  expect(app.accessibility("mark-1")?.selected).toBe(false);
  for (const i of [6, 7, 8]) await app.press("mark-" + i);
  await app.press("mark-check");
  expect(app.texts("mark-status").join("")).toContain("全对");
});

test("填空接受全角数字，两空都填才检查", async () => {
  const app = await page("fill");
  await app.type("fill-0", "２");
  expect(app.enabled("fill-check")).toBe(false);
  await app.type("fill-1", "13");
  await app.press("fill-check");
  expect(app.texts("fill-status").join("")).toContain("全对");
});

test("判断可点可拖，拖得不够远不算作答", async () => {
  const app = await page("judge");
  expect(app.enabled("judge-check")).toBe(false);
  await app.drag("judge-claim", { x: -30, y: 0 });
  expect(app.enabled("judge-check")).toBe(false);
  await app.drag("judge-claim", { x: -120, y: 0 });
  expect(app.accessibility("judge-0")?.checked).toBe("true");
  await settle(app);
  await app.drag("judge-claim", { x: 120, y: 0 });
  expect(app.accessibility("judge-1")?.checked).toBe("true");
  await app.press("judge-0");
  await app.press("judge-check");
  expect(app.texts("judge-status").join("")).toContain("判断错了");
  expect(label(app, "judge-1")).toContain("正确答案");
  await app.press("judge-check");
  expect(app.accessibility("judge-0")?.checked).toBe("false");
});

test("单选可改选，检查后指出正确项", async () => {
  const app = await page("single");
  await app.press("single-0");
  await app.press("single-2");
  expect(app.accessibility("single-0")?.checked).toBe("false");
  await app.press("single-check");
  expect(label(app, "single-2")).toContain("你的选择");
  expect(label(app, "single-1")).toContain("正确答案");
  await app.press("single-check");
  await app.press("single-1");
  await app.press("single-check");
  expect(app.texts("single-status").join("")).toContain("答对了");
});

test("多选可取消，分别报告漏选和多选", async () => {
  const app = await page("multiple");
  for (const i of [0, 1, 2, 3]) await app.press("multiple-" + i);
  await app.press("multiple-3");
  await app.press("multiple-check");
  expect(app.texts("multiple-status")).toEqual(["漏了 1 项，多了 1 项。"]);
  expect(label(app, "multiple-4")).toContain("漏选");
  await app.press("multiple-check");
  await app.press("multiple-1");
  await app.press("multiple-4");
  await app.press("multiple-check");
  expect(app.texts("multiple-status").join("")).toContain("全对");
});

test("回忆先写后看，合上再写保留原稿", async () => {
  const app = await page("recall");
  expect(app.enabled("recall-check")).toBe(false);
  expect(label(app, "recall-reference")).toContain("写好后才能打开");
  await app.type("recall-text", "换出的先后变了");
  await app.press("recall-check");
  expect(label(app, "recall-reference")).toContain("FIFO 只看谁先进来");
  await app.press("recall-check");
  expect(label(app, "recall-reference")).toContain("写好后才能打开");
  expect(app.enabled("recall-check")).toBe(true);
});

test("揭示可逐行看，遮纸可拉开也可推回", async () => {
  const app = await page("reveal");
  await app.press("reveal-check");
  expect(app.texts("reveal-status").join("")).toContain("已看 1 行");
  await settle(app);
  const row = app.layout("reveal-line-0")!.height;
  await app.drag("reveal-handle", { x: 0, y: 2 * row });
  expect(app.texts("reveal-status").join("")).toContain("已看 3 行");
  await settle(app);
  await app.drag("reveal-handle", { x: 0, y: -row });
  expect(app.texts("reveal-status").join("")).toContain("已看 2 行");
  await app.press("reveal-check");
  await app.press("reveal-check");
  expect(app.texts("reveal-check").join("")).toContain("重新遮上");
  await app.press("reveal-check");
  expect(app.texts("reveal-status").join("")).toContain("遮纸");
});

test("自评可点可拖，记下后给建议而不判对错", async () => {
  const app = await page("rate");
  await app.drag("rate-0", between(app, "rate-0", "rate-2"));
  expect(app.accessibility("rate-2")?.checked).toBe("true");
  await app.press("rate-1");
  expect(app.accessibility("rate-1")?.checked).toBe("true");
  await app.press("rate-check");
  expect(app.texts("rate-status").join("")).toContain("合上图");
  expect(app.enabled("rate-0")).toBe(false);
  await app.press("rate-check");
  expect(app.accessibility("rate-1")?.checked).toBe("true");
});

test("评价要点中都没做到与其他项互斥，接着改保留勾选", async () => {
  const app = await page("rubric");
  expect(app.enabled("rubric-check")).toBe(false);
  await app.press("rubric-none");
  expect(app.enabled("rubric-check")).toBe(true);
  await app.press("rubric-0");
  expect(app.accessibility("rubric-none")?.checked).toBe("false");
  await app.press("rubric-check");
  expect(app.texts("rubric-status").join("")).toContain("还差 2 条");
  expect(label(app, "rubric-1")).toContain("还差");
  await app.press("rubric-check");
  expect(app.accessibility("rubric-0")?.checked).toBe("true");
});

for (const width of [390, 320])
  test("原语在 " + width + " 宽窗内不越界", async () => {
    const app = await page("order", { width, height: 844 });
    for (const [id, parts] of [
      ["order", ["order-0", "order-check"]],
      ["classify", ["classify-item-1", "classify-bin-1", "classify-check"]],
      ["place", ["place-item-3", "place-bin-2", "place-check"]],
      ["match", ["match-left-1", "match-right-3"]],
      ["connect", ["connect-left-3", "connect-right-2"]],
      ["assemble", ["assemble-word-5", "assemble-check"]],
      ["adjust", ["adjust-slider", "adjust-more"]],
      ["fill", ["fill-1", "fill-check"]],
      ["judge", ["judge-0", "judge-1", "judge-check"]],
      ["single", ["single-3", "single-check"]],
      ["multiple", ["multiple-4", "multiple-check"]],
      ["recall", ["recall-text", "recall-reference", "recall-check"]],
      ["reveal", ["reveal-board", "reveal-check"]],
      ["rate", ["rate-0", "rate-2", "rate-check"]],
      ["rubric", ["rubric-text", "rubric-none", "rubric-check"]],
    ] as const) {
      if (id !== "order") {
        await app.press("nav-open");
        await app.press("nav-" + id);
        await app.waitFor(id + "-task");
      }
      // Four cards and their gaps stay on the board.
      if (id === "place") {
        const card = app.layout("place-item-0")!.width;
        expect(4 * card + 24 <= app.layout("place-task")!.width).toBe(true);
      }
      for (const part of parts) {
        const b = app.layout(part)!;
        expect(b.x >= 0 && b.x + b.width <= width).toBe(true);
      }
    }
  });
