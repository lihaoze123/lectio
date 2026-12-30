import { expect, open, test } from "nsh/test";

test("FIFO 换出队首，命中时仅标记访问页，后退可撤销标记", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1280, height: 980, platform: "linux" });
  await app.waitFor("fifo-demo");
  expect(app.texts("fifo-step")).toEqual(["第 6 / 12 步"]);
  expect(app.accessibility("fifo-queue")?.name).toBe("队首到队尾为4、1、2，待访问第5页");

  await app.press("fifo-next");
  expect(app.texts("fifo-result")).toEqual(["缺页，换出第 4 页，装入第 5 页。"]);
  expect(app.accessibility("fifo-queue")?.name).toBe("队首到队尾为1、2、5，待访问第1页");
  expect(app.texts("fifo-misses")).toEqual(["缺页 7 次"]);
  expect(app.shows("fifo-bookmark")).toBe(false);

  await app.press("fifo-next");
  expect(app.shows("id:fifo-page-1 >> id:fifo-bookmark")).toBe(true);
  expect(app.accessibility("fifo-queue")?.name).toBe("队首到队尾为1、2、5，待访问第2页");
  expect(app.texts("fifo-misses")).toEqual(["缺页 7 次"]);
  await app.press("fifo-prev");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  expect(app.shows("fifo-bookmark")).toBe(false);
});

test("FIFO 结束时切换页框保留步数，重置清空队列并恢复前进", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1280, height: 980, platform: "linux" });
  await app.waitFor("fifo-demo");
  for (let step = 6; step < 12; step++) await app.press("fifo-next");
  expect(app.enabled("fifo-next")).toBe(false);
  expect(app.texts("fifo-misses")).toEqual(["缺页 9 次"]);
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 10 次"]);
  expect(app.shows("id:fifo-page-5 >> id:fifo-bookmark")).toBe(true);

  await app.press("fifo-capacity-4");
  expect(app.accessibility("fifo-capacity-4")?.checked).toBe("true");
  expect(app.texts("fifo-step")).toEqual(["第 12 / 12 步"]);
  expect(app.accessibility("fifo-queue")?.name).toBe("队首到队尾为2、3、4、5，推演结束");
  expect(app.texts("fifo-misses")).toEqual(["缺页 10 次"]);
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 9 次"]);
  expect(app.shows("fifo-bookmark")).toBe(false);

  await app.press("fifo-reset");
  expect(app.accessibility("fifo-queue")?.name).toBe("内存为空，待访问第1页");
  expect(app.texts("fifo-misses")).toEqual(["缺页 0 次"]);
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 0 次"]);
  expect(app.enabled("fifo-prev")).toBe(false);
  expect(app.enabled("fifo-reset")).toBe(false);
  expect(app.enabled("fifo-next")).toBe(true);
});

test("FIFO 窄窗可对照同一步的命中与换出，队尾只标在已占用的页框上", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 920, platform: "linux" });
  await app.waitFor("fifo-demo");
  const anchor = app.layout("fifo-next");
  expect(app.layout("fifo-sequence")?.height).toBe(48);
  expect(app.texts("fifo-upcoming").join("")).toContain("第 5 页");
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 4 次"]);
  await app.press("fifo-next");
  await app.press("fifo-next");
  expect(app.texts("fifo-result").join("")).toContain("命中第 1 页");
  expect(app.texts("fifo-contrast").join("")).toContain("刚换出第 1 页");
  expect(app.layout("fifo-next")).toEqual(anchor);
  expect(app.texts("fifo-contrast").join("")).toContain("换出第 2 页");
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 6 次"]);
  await app.press("fifo-capacity-4");
  expect(app.texts("fifo-result").join("")).toContain("换出第 2 页");
  expect(app.texts("fifo-contrast").join("")).toContain("命中");
  expect(app.texts("fifo-other-misses")).toEqual(["缺页 7 次"]);
  expect(app.layout("fifo-next")).toEqual(anchor);
  await app.press("fifo-reset");
  await app.press("fifo-next");
  expect(app.texts("fifo-position-0")).toEqual(["队首"]);
  expect(app.texts("fifo-position-3").join("")).toBe("");
  await app.press("fifo-next");
  expect(app.texts("fifo-position-1")).toEqual(["队尾"]);
  expect(app.layout("fifo-next")).toEqual(anchor);
});

test("同步对比共享游标，命中只在对应队列落书签，展开收起后步进按钮留在原位", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1280, height: 980, platform: "linux" });
  await app.waitFor("fifo-demo");
  expect(app.shows("fifo-pair")).toBe(false);
  const anchor = app.layout("fifo-next");
  await app.press("fifo-capacity-4");
  await app.press("fifo-compare");
  expect(app.accessibility("fifo-compare")?.expanded).toBe(true);
  expect(app.layout("fifo-next")).toEqual(anchor);
  expect(app.layout("fifo-queue-3")?.y).toBe(app.layout("fifo-queue-4")?.y);
  expect(app.shows("fifo-bookmark-4")).toBe(true);
  expect(app.shows("fifo-bookmark-3")).toBe(false);
  await app.press("fifo-next");
  expect(app.texts("fifo-outcome-3").join("")).toContain("换出第 4 页");
  expect(app.texts("fifo-outcome-4").join("")).toContain("换出第 1 页");
  await app.press("fifo-next");
  expect(app.shows("id:fifo-page-1-3 >> id:fifo-bookmark-3")).toBe(true);
  expect(app.shows("fifo-bookmark-4")).toBe(false);
  expect(app.accessibility("fifo-queue-3")?.name).toContain("1、2、5");
  expect(app.accessibility("fifo-queue-4")?.name).toContain("3、4、5、1");
  expect(app.texts("fifo-total-3").join("")).toBe("缺页 7 次");
  expect(app.texts("fifo-total-4").join("")).toBe("缺页 6 次");
  await app.press("fifo-compare");
  expect(app.accessibility("fifo-capacity-4")?.checked).toBe("true");
  expect(app.texts("fifo-step")).toEqual(["第 8 / 12 步"]);
  expect(app.layout("fifo-next")).toEqual(anchor);
});

test("窄窗把对比上下排列，正文跳步与从头开始同步，Escape 先关目录再关对比", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 1100, platform: "linux" });
  await app.waitFor("fifo-compare");
  expect(app.layout("fifo-compare")!.height >= 48).toBe(true);
  expect(app.layout("fifo-reset")!.x + app.layout("fifo-reset")!.width <= 304).toBe(true);
  await app.press("fifo-compare");
  const top = app.layout("fifo-queue-3")!;
  expect(top.y + top.height < app.layout("fifo-queue-4")!.y).toBe(true);
  expect(top.x).toBe(app.layout("fifo-queue-4")!.x);
  expect(app.texts("fifo-direction")).toEqual(["队首在左"]);
  await app.press("answer-1");
  await app.press("answer-commit");
  await app.press("answer-why");
  expect(app.texts("fifo-total-3").join("")).toBe("缺页 9 次");
  expect(app.texts("fifo-total-4").join("")).toBe("缺页 10 次");
  expect(app.enabled("fifo-next")).toBe(false);
  await app.press("fifo-reset");
  expect(app.accessibility("fifo-queue-3")?.name).toContain("内存为空");
  expect(app.accessibility("fifo-queue-4")?.name).toContain("内存为空");
  await app.press("nav-open");
  await app.waitFor("nav-hide");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("design-nav"));
  expect(app.shows("fifo-pair")).toBe(true);
  await app.keyboard.press("escape");
  expect(app.shows("fifo-pair")).toBe(false);
  expect(app.enabled("fifo-prev")).toBe(false);
  await app.press("fifo-compare");
  await app.press("id:lecture-four >> text:四个页框");
  expect(app.shows("fifo-pair")).toBe(false);
  expect(app.accessibility("fifo-capacity-4")?.checked).toBe("true");
});

test("主题与预览宽度保留推演现场，窄屏目录不改变桌面偏好", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1280, height: 980, platform: "linux" });
  await app.waitFor("design-nav");
  expect(app.layout("design-nav")?.width).toBe(264);
  expect(app.shows("design-location")).toBe(false);
  expect(app.spanStyle("id:lecture-title >> text:页框越多").fontSize).toBe(28);
  const light = app.spanStyle("id:lecture-title >> text:页框越多").color;
  await app.press("fifo-next");
  await app.press("theme-dark");
  expect(app.spanStyle("id:lecture-title >> text:页框越多").color === light).toBe(false);
  expect(app.accessibility("theme-dark")?.checked).toBe("true");
  expect(app.accessibility("width-toggle")?.name).toBe("窄屏预览");
  const previewControl = app.layout("width-toggle");
  await app.press("width-toggle");
  expect(app.accessibility("width-toggle")?.name).toBe("退出预览");
  expect(app.shows("appearance-group")).toBe(true);
  expect(app.shows("design-location")).toBe(false);
  expect(app.layout("width-toggle")).toEqual(previewControl);
  expect(app.layout("specimen")?.width).toBe(390);
  expect(app.spanStyle("id:lecture-title >> text:页框越多").fontSize).toBe(24);
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  await app.press("width-toggle");
  await app.press("nav-hide");
  await app.setViewport(390, 844);
  expect(app.shows("design-nav")).toBe(false);
  expect(app.texts("design-location")).toEqual(["虚拟内存"]);
  await app.press("nav-open");
  await app.waitFor("nav-choice");
  await app.press("nav-choice");
  await app.waitUntil(() => !app.shows("design-nav"));
  expect(app.shows("answer-commit")).toBe(true);
  await app.setViewport(1280, 980);
  expect(app.shows("design-nav")).toBe(false);
  expect(app.texts("design-location")).toEqual(["选择与反馈"]);
  expect(app.accessibility("theme-dark")?.checked).toBe("true");
  await app.press("nav-open");
  expect(app.accessibility("nav-choice")?.selected).toBe(true);
  expect(app.shows("design-location")).toBe(false);
});

test("顶栏外观跨断点保留选择，窄窗大字完整显示标题与菜单", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 600, height: 810, platform: "linux", fontScale: 1.35 });
  await app.waitFor("appearance-group");
  await app.keyboard.press("mod+4");
  await app.press("theme-dark");
  await app.setViewport(599, 810);
  await app.waitFor("appearance");
  expect(app.shows("width-toggle")).toBe(false);
  expect(app.shows("appearance-group")).toBe(false);
  await app.setViewport(320, 810);
  expect(app.texts("design-location")).toEqual(["间距与圆角"]);
  const title = app.layout("design-location")!;
  const trigger = app.layout("appearance")!;
  expect(title.x + title.width + 16 <= trigger.x).toBe(true);
  expect(trigger.height >= 48 && trigger.x + trigger.width <= 320).toBe(true);
  expect(app.accessibility("appearance")?.name).toBe("外观，深色");
  await app.press("appearance");
  await app.waitFor("theme-light");
  expect(app.accessibility("theme-dark")?.role).toBe("menuitemradio");
  expect(app.accessibility("theme-dark")?.checked).toBe("true");
  expect(app.layout("theme-light")!.height >= 48).toBe(true);
  await app.press("theme-system");
  await app.waitUntil(() => !app.shows("theme-light"));
  expect(app.accessibility("appearance")?.name).toBe("外观，跟随系统");
  await app.setViewport(600, 810);
  await app.waitFor("theme-system");
  expect(app.accessibility("theme-system")?.checked).toBe("true");
  expect(app.accessibility("theme-dark")?.checked).toBe("false");
  expect(app.shows("width-toggle")).toBe(true);
});

test("顶栏外观归焦后方向键不改选答案，点击正文恢复练习快捷键", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 390, height: 850, platform: "linux" });
  await app.keyboard.press("mod+7");
  await app.waitFor("answer-0");
  await app.press("appearance");
  await app.waitFor("theme-light");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("theme-light"));
  // The focus comes back a moment after the menu is gone.
  await app.waitUntil(() => !!app.viewStyle("appearance")?.boxShadow?.some((s) => !s.inset));
  await app.keyboard.press("down");
  expect(app.enabled("answer-commit")).toBe(false);
  if (app.shows("theme-light")) {
    await app.keyboard.press("escape");
    await app.waitUntil(() => !app.shows("theme-light"));
  }
  await app.press("answer-0");
  expect(app.viewStyle("appearance")?.boxShadow?.some((s) => !s.inset) ?? false).toBe(false);
  await app.keyboard.press("down");
  expect(app.accessibility("answer-1")?.checked).toBe("true");
});

test("顶栏外观菜单先响应 Escape，保留讲义对比", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 390, height: 920, platform: "linux" });
  await app.waitFor("fifo-compare");
  await app.press("fifo-compare");
  await app.press("appearance");
  await app.waitFor("theme-light");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("theme-light"));
  expect(app.shows("fifo-pair")).toBe(true);
  await app.keyboard.press("escape");
  expect(app.shows("fifo-pair")).toBe(false);
});

test("单选可用方向键改选，确认后锁定，重试清空", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 880, platform: "linux" });
  await app.press("nav-choice");
  expect(app.enabled("answer-commit")).toBe(false);
  await app.press("answer-0");
  await app.keyboard.press("down");
  expect(app.accessibility("answer-1")?.checked).toBe("true");
  await app.keyboard.press("enter");
  expect(app.accessibility("answer-1")?.name).toContain("答对了");
  expect(app.shows("answer-1-animated")).toBe(true);
  expect(app.shows("answer-0-animated")).toBe(false);
  expect(app.shows("answer-proof")).toBe(false);
  expect(app.accessibility("answer-why")?.expanded).toBe(false);
  await app.keyboard.press("right");
  expect(app.accessibility("answer-why")?.expanded).toBe(true);
  expect(app.shows("answer-proof")).toBe(true);
  await app.keyboard.press("left");
  expect(app.shows("answer-proof")).toBe(false);
  expect(app.enabled("answer-1")).toBe(false);
  await app.press("answer-commit");
  expect(app.enabled("answer-1")).toBe(true);
  expect(app.shows("answer-feedback")).toBe(false);
  expect(app.enabled("answer-commit")).toBe(false);
});

test("短窗口答错后能对照选择和正确答案，主动展开才滚动到反例", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 340, height: 510, platform: "linux" });
  await app.keyboard.press("mod+7");
  await app.press("answer-0");
  const choice = app.layout("answer-0");
  const other = app.layout("answer-1");
  expect(app.shows("answer-why")).toBe(false);
  expect(app.texts("answer-1").join("").includes("正确答案")).toBe(false);
  await app.press("answer-commit");
  expect(app.layout("answer-0")).toEqual(choice);
  expect(app.layout("answer-1")).toEqual(other);
  expect(app.accessibility("answer-0")?.checked).toBe("true");
  expect(app.accessibility("answer-1")?.checked).toBe("false");
  expect(app.accessibility("answer-0")?.name).toContain("你选的，不对");
  expect(app.shows("answer-0-animated")).toBe(true);
  expect(app.shows("answer-1-static")).toBe(true);
  expect(app.shows("answer-1-animated")).toBe(false);
  expect(app.shows("answer-proof")).toBe(false);
  expect(app.accessibility("answer-1")?.name).toContain("正确答案");
  expect(app.accessibility("answer-why")?.expanded).toBe(false);
  expect(app.layout("answer-why")!.y + app.layout("answer-why")!.height <= 510).toBe(true);
  await app.press("answer-why");
  await app.waitUntil(() => {
    const proof = app.layout("answer-proof");
    return !!proof && proof.y + proof.height <= 511;
  });
  const totals = app.texts("answer-proof").join("").replace(/\s/g, "");
  expect(totals).toContain("9次");
  expect(totals).toContain("10次");
  expect(app.texts("answer-legend").join("")).toBe("缺页命中");
  expect(app.texts("answer-why").join("")).toContain("缺页");
  expect(app.layout("answer-question")!.y >= app.layout("specimen-scroll")!.y).toBe(true);
  await app.press("answer-why");
  expect(app.shows("answer-proof")).toBe(false);
  expect(app.accessibility("answer-0")?.checked).toBe("true");
});

test("练习取消不判题，减少动态时保留静态判定和反例", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1120, height: 840, platform: "linux" });
  await app.keyboard.press("mod+6");
  await app.press("motion-1");
  await app.keyboard.press("mod+7");
  await app.press("answer-0");
  expect(app.viewStyle("answer-0-dot")?.opacity).toBe(1);
  await app.drag("answer-commit", { x: -160, y: 0 });
  expect(app.shows("answer-why")).toBe(false);
  expect(app.enabled("answer-1")).toBe(true);
  await app.keyboard.press("enter");
  expect(app.accessibility("answer-0")?.name).toContain("你选的，不对");
  expect(app.accessibility("answer-1")?.name).toContain("正确答案");
  expect(app.shows("answer-0-animated")).toBe(false);
  expect(app.shows("answer-0-static")).toBe(true);
  expect(app.shows("answer-1-static")).toBe(true);
  expect(app.shows("answer-1-animated")).toBe(false);
  expect(app.accessibility("answer-why")?.expanded).toBe(false);
  await app.press("answer-why");
  expect(app.shows("answer-legend")).toBe(true);
  await app.press("answer-commit");
  expect(app.shows("answer-proof")).toBe(false);
  await app.press("answer-1");
  await app.press("answer-commit");
  expect(app.accessibility("answer-1")?.name).toContain("答对了");
  expect(app.shows("answer-1-animated")).toBe(false);
  expect(app.shows("answer-proof")).toBe(false);
});

test("移出按钮松手取消，减少动态不影响单步前进", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 880, platform: "linux" });
  await app.press("nav-actions");
  const initial = app.texts("press-result");
  await app.drag("press-next", { x: 160, y: 0 });
  expect(app.texts("press-result")).toEqual(initial);
  await app.press("motion-1");
  await app.press("press-next");
  expect(app.texts("press-result")).toEqual(["第 2 步，访问页面 2。"]);
  await app.press("press-reset");
  expect(app.texts("press-result")).toEqual(initial);
});

test("样例联动字重、主题色、同心圆角与图标", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 960, platform: "linux" });
  await app.press("nav-type");
  await app.press("weight-2");
  expect(app.spanStyle("id:type-example >> text:页面大小").fontWeight).toBe(600);
  await app.press("nav-colors");
  const original = app.accessibility("color-canvas")?.name;
  await app.press("theme-dark");
  expect(app.accessibility("color-canvas")?.name === original).toBe(false);
  await app.press("nav-space");
  await app.press("inset-2");
  expect(app.texts("inner-radius")).toEqual(["12 px"]);
  await app.press("inset-3");
  expect(app.texts("inner-radius")).toEqual(["8 px"]);
  await app.press("nav-icons");
  await app.press("icon-type");
  expect(app.accessibility("icon-type")?.selected).toBe(true);
});

test("讲义正文和三步推演共用起点，标题和问题按可用宽度排版", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1180, height: 960, platform: "linux" });
  await app.waitFor("lecture-title");
  expect(app.accessibility("lecture-title")?.name).toBe("页框越多，缺页越少吗？");
  expect(app.shows("lecture-art")).toBe(true);
  // Emphasis stands out from the text around it and never outweighs a heading.
  expect(app.spanStyle("id:lecture-intro >> text:读到已有的页").fontWeight).toBe(400);
  expect(app.spanStyle("id:lecture-intro >> text:装入顺序").fontWeight).toBe(500);
  expect(app.spanStyle("text:页框越多").fontWeight).toBe(500);
  expect(app.spanStyle("id:lecture-guide >> text:第 6 步").underline).toBe(true);
  expect(app.shows("lecture-finish")).toBe(false);
  const steps = app
    .texts("linked-steps")
    .join("")
    .match(/第 \d+ 步/g);
  expect(steps).toEqual(["第 7 步", "第 8 步", "第 9 步"]);
  for (const width of [1180, 1048, 1047, 784, 783, 600, 390, 320]) {
    await app.setViewport(width, 960);
    const start = app.layout("lecture-title")!.x;
    for (const id of [
      "lecture-intro",
      "lecture-guide",
      "lecture-three",
      "lecture-four",
      "linked-steps",
      "observation-label-7",
      "lecture-reversal",
      "queues-11",
      "lecture-total",
      "lecture-exercise",
    ]) {
      expect(app.layout(id)!.x).toBe(start);
    }
    // The panel reaches past a full text column, so its content shares the text's edge.
    const demo = app.layout("fifo-demo")!;
    const column = app.layout("lecture-three")!.width;
    const outset = width >= 784 ? 24 : 0;
    expect(demo.x).toBe(start - outset);
    expect(demo.width).toBe(column + 2 * outset);
    if (width >= 736) expect(column).toBe(688);
    if (outset) expect(width - demo.x - demo.width >= 24).toBe(true);
    expect(app.layout("fifo-capacity-3")!.x).toBe(start - outset + (demo.width < 576 ? 16 : 24));
    expect(app.layout("lecture-title")!.height).toBe(width < 600 ? 34 : 40);
    expect(app.shows("lecture-art")).toBe(width >= 736);
    const first = app.layout("prompt-7")!.x;
    for (const step of [7, 8, 9]) {
      const prompt = app.layout("prompt-" + step)!;
      expect(prompt.x).toBe(first);
      const target = app.layout("observation-" + step)!;
      expect(target.height >= 48).toBe(true);
      expect(prompt.y >= target.y && prompt.y + prompt.height <= target.y + target.height).toBe(true);
      expect(prompt.x + prompt.width <= width).toBe(true);
    }
  }
});

test("讲义字号放大时标题按分句重排，步号与提示不被挤出视口", async () => {
  const app = await open("../../Playground.tsx", {
   locale: "zh-CN",
    width: 350,
    height: 1320,
    platform: "linux",
    fontScale: 1.35,
  });
  await app.waitFor("lecture-guide");
  const title = app.layout("lecture-title")!;
  const left = app.layout("id:lecture-title >> text:页框越多，")!;
  const right = app.layout("id:lecture-title >> text:缺页越少吗？")!;
  expect(left.x).toBe(title.x);
  // Headless text measurement is approximate. Native CJK glyphs are wider.
  if (right.y > left.y) expect(right.x).toBe(left.x);
  else expect(right.x >= left.x + left.width).toBe(true);
  expect(Math.abs(left.height - right.height) <= 1).toBe(true);
  const demo = app.layout("fifo-demo")!;
  for (const id of ["fifo-step", "fifo-upcoming"]) {
    const item = app.layout(id)!;
    expect(item.x >= demo.x && item.x + item.width <= demo.x + demo.width).toBe(true);
  }
  expect(app.layout("prompt-7")!.x).toBe(app.layout("prompt-8")!.x);
  expect(app.spanStyle("id:lecture-three >> text:三个页框").underline).toBe(true);
  expect(app.spanStyle("id:lecture-four >> text:四个页框").underline).toBe(true);
});

test("讲义中的选步、切换页框数和查看完整轨迹都能接回上方推演", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1280, height: 980, platform: "linux" });
  await app.press("observation-7");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  await app.press("id:lecture-four >> text:四个页框");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  expect(app.texts("fifo-misses")).toEqual(["缺页 5 次"]);
  await app.press("observation-8");
  expect(app.texts("fifo-misses")).toEqual(["缺页 6 次"]);
  await app.press("answer-1");
  await app.press("answer-commit");
  await app.press("answer-why");
  expect(app.texts("fifo-misses")).toEqual(["缺页 10 次"]);
  await app.press("id:lecture-three >> text:三个页框");
  expect(app.texts("fifo-misses")).toEqual(["缺页 9 次"]);
  await app.press("fifo-prev");
  expect(app.texts("fifo-step")).toEqual(["第 11 / 12 步"]);
  await app.press("text:第 6 步");
  expect(app.texts("fifo-step")).toEqual(["第 6 / 12 步"]);
  expect(app.accessibility("fifo-capacity-3")?.checked).toBe("true");
});

test("手机展开相邻步骤就地对照，独立保留每一步的队列和计数", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 740, platform: "linux" });
  await app.waitFor("observation-7");
  await app.scroll("specimen-scroll", app.layout("observation-7")!.y - 112);
  const start = app.layout("observation-7")!.y;
  for (const step of [7, 8, 9]) {
    await app.press("observation-" + step);
    await app.waitFor("queues-" + step);
    expect(app.accessibility("observation-" + step)?.expanded).toBe(true);
    expect(app.texts("fifo-step")).toEqual(["第 " + step + " / 12 步"]);
    expect(app.texts("snapshot-total-" + step + "-3")).toEqual(["缺页 7 次"]);
    expect(app.texts("snapshot-total-" + step + "-4")).toEqual(["缺页 " + (step - 2) + " 次"]);
    const first = app.layout("outcome-" + step + "-3")!;
    const second = app.layout("outcome-" + step + "-4")!;
    expect(first.x).toBe(second.x);
    expect(second.x + second.width <= 304).toBe(true);
  }
  expect(app.layout("observation-7")!.y).toBe(start);
  expect(app.accessibility("snapshot-7-3")?.name).toContain("1、2、5");
  expect(app.accessibility("snapshot-9-4")?.name).toContain("4、5、1、2");
  await app.press("observation-8");
  expect(app.shows("queues-8")).toBe(false);
  expect(app.shows("queues-7")).toBe(true);
  expect(app.shows("queues-9")).toBe(true);
  expect(app.texts("fifo-step")).toEqual(["第 9 / 12 步"]);
});

test("直接阅读结论不产生作答，也不替读者提交已有选择", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 658, fontScale: 1.35, platform: "linux" });
  await app.waitFor("answer-peek");
  expect(app.layout("fifo-reset")!.x + app.layout("fifo-reset")!.width <= 304).toBe(true);
  await app.scroll("specimen-scroll", 4400);
  const button = app.layout("answer-peek")!;
  expect(button.height >= 48 && button.x + button.width <= app.layout("answer-commit")!.x).toBe(true);
  await app.press("answer-peek");
  expect(app.shows("lecture-finish")).toBe(true);
  expect(app.enabled("answer-commit")).toBe(false);
  expect(app.shows("answer-feedback")).toBe(false);
  expect(app.texts("fifo-step")).toEqual(["第 12 / 12 步"]);
  await app.press("answer-0");
  await app.press("answer-peek");
  expect(app.accessibility("answer-0")?.checked).toBe("true");
  expect(app.enabled("answer-1")).toBe(true);
  expect(app.shows("lecture-finish")).toBe(false);
  expect(app.shows("answer-why")).toBe(false);
});

test("讲义末题固定给出第 11 步，完成预测后揭示结论，重试不重置推演", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 390, height: 844, platform: "linux" });
  await app.waitFor("answer-0");
  await app.press("fifo-next");
  await app.scroll("specimen-scroll", 4000);
  expect(app.accessibility("snapshot-11-3")?.name).toContain("5、3、4");
  expect(app.accessibility("snapshot-11-4")?.name).toContain("1、2、3、4");
  expect(app.texts("answer-question").join("")).toContain("哪边会缺页");
  await app.press("answer-0");
  expect(app.shows("lecture-finish")).toBe(false);
  await app.press("answer-commit");
  expect(app.accessibility("answer-0")?.name).toContain("你选的，不对");
  expect(app.accessibility("answer-1")?.name).toContain("四个页框");
  expect(app.texts("lecture-finish").join("")).toContain("Belady");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  await app.press("answer-why");
  await app.waitFor("answer-proof");
  expect(app.texts("fifo-step")).toEqual(["第 12 / 12 步"]);
  await app.press("answer-commit");
  expect(app.shows("lecture-finish")).toBe(false);
  expect(app.enabled("answer-commit")).toBe(false);
  expect(app.texts("fifo-step")).toEqual(["第 12 / 12 步"]);
});

test("目录遮挡时不触发练习快捷键，Escape 收起后可作答", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 390, height: 844, platform: "linux" });
  await app.keyboard.press("mod+7");
  await app.waitFor("answer-0");
  await app.press("nav-open");
  await app.waitFor("nav-hide");
  await app.keyboard.press("down");
  await app.keyboard.press("enter");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("design-nav"));
  expect(app.enabled("answer-commit")).toBe(false);
  await app.keyboard.press("up");
  expect(app.accessibility("answer-1")?.checked).toBe("true");
});

test("栅格与侧栏按边界切换，短窗口也能访问目录", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 920, platform: "linux" });
  await app.press("nav-space");
  for (const [width, columns] of [
    [1048, 12],
    [1047, 8],
    [840, 8],
    [600, 8],
    [599, 4],
    [320, 4],
  ]) {
    await app.setViewport(width, 980);
    expect(app.shows("design-nav")).toBe(width >= 1048);
    expect(
      app
        .texts("grid-count")
        .join("")
        .startsWith(columns + " 列"),
    ).toBe(true);
    if (width < 600) expect(app.layout("nav-open")?.height).toBe(48);
  }
  await app.setViewport(1200, 440);
  expect(app.shows("design-nav")).toBe(false);
  await app.press("nav-open");
  await app.waitFor("nav-hide");
  await app.setViewport(1200, 880);
  expect(app.shows("design-nav")).toBe(true);
  await app.setViewport(320, 880);
  expect(app.shows("design-nav")).toBe(false);
});

test("主操作在原地按入，移出立即复位，减少动态仅改变颜色", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 920, platform: "linux" });
  await app.press("nav-actions");
  const id = "press-next";
  const bounds = app.layout(id);
  const depth = () => app.viewStyle(id)!.boxShadow?.find((layer) => layer.inset && layer.y < 0)?.y;
  const start = app.texts("press-result");
  const rest = app.viewStyle(id)!.backgroundColor;
  expect(depth()).toBe(-3);
  await app.dragAndHold(id, { x: 160, y: 0 });
  expect(app.texts("press-result")).toEqual(start);
  expect(depth()).toBe(-3);
  await app.drop();
  expect(app.texts("press-result")).toEqual(start);
  await app.dragAndHold(id, { x: 1, y: 0 });
  expect(app.texts("press-result")).toEqual(start);
  expect(app.layout(id)).toEqual(bounds);
  expect(depth()).toBe(-1);
  const pressed = app.viewStyle(id)!.backgroundColor;
  expect(pressed === rest).toBe(false);
  await app.drop();
  expect(depth()).toBe(-3);
  expect(app.texts("press-result")).toEqual(["第 2 步，访问页面 2。"]);
  await app.press("motion-1");
  await app.dragAndHold(id, { x: 1, y: 0 });
  expect(depth()).toBe(-3);
  expect(app.viewStyle(id)!.backgroundColor).toBe(pressed);
  expect(app.layout(id)).toEqual(bounds);
  await app.drop();
  expect(app.texts("press-result")).toEqual(["第 3 步，访问页面 3。"]);
});

test("教具和按钮样例统一左退右进，首尾禁用的主操作收平", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 940, platform: "linux" });
  const order = (prefix: string) => {
    const back = app.layout(prefix + "-prev")!;
    const next = app.layout(prefix + "-next")!;
    expect(back.x + back.width < next.x).toBe(true);
    expect(Math.abs(back.y + back.height / 2 - next.y - next.height / 2) < 1).toBe(true);
    expect(app.layout(prefix + "-reset")!.y < back.y).toBe(true);
  };
  for (const id of ["fifo", "press"]) {
    if (id === "press") await app.keyboard.press("mod+6");
    order(id);
    await app.setViewport(320, 900);
    order(id);
    expect(app.layout(id + "-next")!.height).toBe(48);
    await app.setViewport(1200, 940);
  }
  const active = app.viewStyle("press-next")!;
  const bounds = app.layout("press-next");
  await app.keyboard.press("right");
  const previous = app.layout("press-prev");
  const initialFill = app.viewStyle("press-prev")!.backgroundColor;
  await app.keyboard.press("home");
  for (let i = 0; i < 6; i++) await app.keyboard.press("right");
  expect(app.enabled("press-next")).toBe(false);
  expect(app.layout("press-next")).toEqual(bounds);
  expect(app.layout("press-prev")).toEqual(previous);
  expect(app.viewStyle("press-prev")!.backgroundColor === initialFill).toBe(false);
  const disabled = app.viewStyle("press-next")!;
  expect(disabled.backgroundColor === active.backgroundColor).toBe(false);
  expect(disabled.boxShadow?.length ?? 0).toBe(0);
  await app.keyboard.press("left");
  expect(app.enabled("press-next")).toBe(true);
  await app.keyboard.press("home");
  expect(app.enabled("press-reset")).toBe(false);
  expect(app.enabled("press-prev")).toBe(false);
});

test("320 px 下检查和重试共用热区，显示解析不推开入口", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 820, platform: "linux" });
  await app.keyboard.press("mod+7");
  const id = "answer-commit";
  const bounds = app.layout(id)!;
  expect(bounds.height).toBe(48);
  expect(app.viewStyle(id)!.boxShadow?.length ?? 0).toBe(0);
  for (const option of ["answer-0", "answer-1"]) {
    await app.press(option);
    expect(app.layout(id)).toEqual(bounds);
    await app.press(id);
    expect(app.accessibility(id)?.name).toBe("再试一次");
    expect(app.layout(id)).toEqual(bounds);
    const feedback = app.layout("answer-why")!;
    expect(feedback.height).toBe(48);
    expect(app.layout("answer-count")!.height).toBe(20);
    expect(feedback.x + feedback.width <= bounds.x).toBe(true);
    expect(feedback.y).toBe(bounds.y);
    expect(app.shows("answer-proof")).toBe(false);
    await app.press("answer-why");
    expect(app.accessibility("answer-why")?.expanded).toBe(true);
    expect(app.layout("answer-proof")!.y >= bounds.y + bounds.height).toBe(true);
    expect(app.layout(id)).toEqual(bounds);
    await app.press(id);
    expect(app.accessibility(id)?.name).toBe("检查");
    expect(app.shows("answer-proof")).toBe(false);
    expect(app.shows("answer-why")).toBe(false);
    expect(app.accessibility(option)?.checked).toBe("false");
    expect(app.enabled(id)).toBe(false);
  }
});

test("目录完全关闭后恢复键盘提示，指针步进清除旧焦点", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 805, platform: "linux" });
  const ring = () => app.viewStyle("nav-open")?.boxShadow?.some((s) => !s.inset) ?? false;
  await app.keyboard.press("mod+6");
  await app.waitFor("press-next");
  await app.press("nav-open");
  await app.waitFor("nav-hide");
  await app.keyboard.press("right");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("design-nav"));
  expect(app.enabled("press-prev")).toBe(false);
  expect(ring()).toBe(true);
  await app.press("press-next");
  expect(ring()).toBe(false);
  expect(app.enabled("press-prev")).toBe(true);
});

test("桌面收起按钮在品牌右侧，收起后左上角可重新展开", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1180, height: 760, platform: "linux" });
  await app.waitFor("nav-hide");
  const brand = app.layout("nav-brand")!;
  const button = app.layout("nav-hide")!;
  const rail = app.layout("design-nav")!;
  expect(brand.x + brand.width < button.x).toBe(true);
  expect(brand.y + brand.height / 2).toBe(button.y + button.height / 2);
  expect(rail.x + rail.width - button.x - button.width).toBe(16);
  expect(app.accessibility("nav-hide")?.expanded).toBe(true);
  await app.keyboard.press("mod+b");
  expect(app.shows("nav-brand")).toBe(false);
  expect(app.layout("nav-open")!.x).toBe(16);
  expect(app.layout("nav-open")!.y).toBe(button.y);
  expect(app.accessibility("nav-open")?.expanded).toBe(false);
  expect(app.texts("design-location")).toEqual(["虚拟内存"]);
  await app.keyboard.press("mod+b");
  expect(app.layout("nav-hide")).toEqual(button);
  expect(app.shows("design-location")).toBe(false);
  expect(app.shows("appearance-group")).toBe(true);
});

test("讲义选中只强调书名，重复选择保留阅读位置", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1180, height: 760, platform: "linux" });
  await app.waitFor("nav-lesson");
  const title = () => app.spanStyle("id:nav-lesson >> text:虚拟内存").color;
  const caption = () => app.spanStyle("id:nav-lesson >> text:交互讲义").color;
  const fill = (id: string) => app.viewStyle(id)!.backgroundColor;
  const selectedTitle = title();
  const subtitle = caption();
  expect(app.accessibility("nav-lesson")?.selected).toBe(true);
  expect(fill("nav-lesson")).toBe(fill("nav-type"));
  const start = app.layout("specimen")!.y;
  await app.scroll("specimen-scroll", 220);
  await app.wait(320);
  const y = app.layout("specimen")!.y;
  expect(y < start).toBe(true);
  await app.press("nav-lesson");
  expect(app.layout("specimen")!.y).toBe(y);
  await app.press("nav-choice");
  expect(app.layout("specimen")!.y).toBe(start);
  await app.wait(220);
  expect(app.accessibility("nav-lesson")?.selected).toBe(false);
  expect(title() === selectedTitle).toBe(false);
  expect(caption()).toBe(subtitle);
  // The row in use darkens its words. Only a hover fills it.
  const words = (id: string, text: string) => app.spanStyle("id:" + id + " >> text:" + text).color;
  expect(words("nav-choice", "选择与反馈") === words("nav-type", "字体排版")).toBe(false);
});

test("短窗目录保留触控热区，打开时当前项完整可见，收起回到原选择", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 320, height: 438, platform: "linux" });
  await app.keyboard.press("mod+7");
  await app.waitFor("answer-commit");
  await app.press("nav-open");
  await app.waitFor("nav-choice");
  await app.wait(300);
  for (const id of ["nav-lesson", "nav-choice"]) {
    const row = app.layout(id)!;
    expect(row.clipped).toBe(false);
    expect(row.height >= 48).toBe(true);
  }
  expect(app.accessibility("nav-choice")?.selected).toBe(true);
  await app.press("nav-choice");
  await app.waitUntil(() => !app.shows("design-nav"));
  await app.setViewport(568, 400);
  await app.keyboard.press("mod+1");
  await app.press("nav-open");
  await app.waitFor("nav-choice");
  await app.wait(300);
  expect(app.layout("nav-choice")!.clipped).toBe(false);
  expect(app.layout("nav-hide")!.width >= 48).toBe(true);
  expect(app.texts("design-nav").join("")).toContain("组件示例");
  await app.press("nav-choice");
  await app.waitUntil(() => !app.shows("design-nav"));
  await app.setViewport(320, 360);
  await app.press("nav-open");
  await app.waitFor("nav-choice");
  await app.wait(300);
  expect(app.layout("nav-choice")!.clipped).toBe(false);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("design-nav"));
  expect(app.shows("answer-commit")).toBe(true);
});

test("大字下轨迹列与页号和缺页次数对齐，窄屏保留全部 12 列", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 390, height: 880, platform: "linux", fontScale: 1.35 });
  await app.keyboard.press("mod+7");
  await app.keyboard.press("down");
  await app.keyboard.press("enter");
  await app.keyboard.press("right");
  await app.waitFor("answer-column-12");
  for (const width of [390, 350, 320, 390]) {
    await app.setViewport(width, 880);
    const heading = app.layout("页号")!;
    const total = app.layout("10 次")!;
    let end = heading.x + heading.width;
    for (let i = 1; i <= 12; i++) {
      const column = app.layout("answer-column-" + i)!;
      expect(column.y).toBe(heading.y);
      expect(column.y + column.height).toBe(total.y + total.height);
      const digit = app.layout("id:answer-column-" + i + " >> text:/^[1-5]$/")!;
      expect(digit.y).toBe(heading.y);
      expect(column.x > end && digit.x >= column.x && digit.x + digit.width <= column.x + column.width).toBe(
        true,
      );
      end = column.x + column.width;
    }
    expect(end < total.x && total.x + total.width <= width).toBe(true);
  }
});

test("内容滚到顶栏下才出现细线，换页后撤去，骨架示意按窗口切换导航", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1200, height: 760, platform: "linux" });
  await app.waitFor("toolbar-line");
  const line = () => app.viewStyle("toolbar-line")!.backgroundColor;
  const rest = line();
  await app.scroll("specimen-scroll", 200);
  await app.wait(320);
  expect(line() === rest).toBe(false);
  await app.press("nav-skeleton");
  await app.wait(320);
  expect(line()).toBe(rest);
  expect(app.shows("skeleton-tabs")).toBe(false);
  await app.press("skeleton-size-1");
  expect(app.shows("skeleton-drawer")).toBe(false);
  await app.press("skeleton-toggle");
  expect(app.shows("skeleton-drawer")).toBe(true);
  await app.press("skeleton-size-2");
  expect(app.shows("skeleton-drawer")).toBe(false);
  expect(app.shows("skeleton-tabs")).toBe(false);
  await app.press("skeleton-page-0");
  expect(app.shows("skeleton-tabs")).toBe(true);
  expect(app.enabled("skeleton-toggle")).toBe(false);
});
