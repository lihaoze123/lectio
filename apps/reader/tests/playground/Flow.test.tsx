import { expect, open, test, type App } from "nsh/test";
import { createFlow, isPick } from "../../playground/flow/course";
import { lessons, quizzes, terms, type Pick } from "../../playground/flow/lessons";
import { books, find, sectionsOf, stepsOf, type Drill } from "../../playground/flow/outline";

const phone = { width: 390, height: 844, platform: "linux", reducedMotion: true } as const;
const desktop = { ...phone, width: 1280, height: 860 } as const;

// Reads pages into a fixed number of frames and says who leaves, and when.
function replay(rule: "fifo" | "lru", frames: number, pages: number[]) {
  const queue: number[] = [];
  const left: number[] = [];
  let faults = 0;
  for (const page of pages) {
    const at = queue.indexOf(page);
    if (at >= 0) {
      if (rule === "lru") queue.push(...queue.splice(at, 1));
      continue;
    }
    faults++;
    if (queue.length === frames) left.push(queue.shift()!);
    queue.push(page);
  }
  return { queue, left, faults };
}
const farthest = (held: number[], next: number[]) =>
  [...held].sort((a, b) => (next.indexOf(b) + 1 || 99) - (next.indexOf(a) + 1 || 99))[0];
const chosen = (id: string) => {
  const quiz = quizzes[id] as Pick;
  return quiz.options[quiz.correct];
};

test("讲义和题目的答案与重新推演的结果一致", () => {
  const act = (id: string, kind: string) => lessons[id].parts.find((p) => p.kind === kind) as any;
  const reads = [1, 2, 3, 4, 2, 1];
  expect(act("fifo", "order").answer).toEqual(replay("fifo", 4, reads).queue);
  expect(act("lru", "order").answer).toEqual(replay("lru", 4, reads).queue);
  const mark = act("opt", "mark");
  expect(mark.answer).toEqual(mark.held.map((p: number) => mark.next.indexOf(p)).sort((a: number, b: number) => a - b));
  expect(mark.out).toBe(farthest(mark.held, mark.next));
  const belady = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
  expect([3, 4].map((n) => replay("fifo", n, belady).faults)).toEqual([9, 10]);
  expect([3, 4].map((n) => replay("fifo", n, belady.slice(0, 7)).queue)).toEqual([[1, 2, 5], [2, 3, 4, 5]]);

  const page = (n: number) => "第 " + n + " 页";
  expect(chosen("fifo-hit")).toBe(page(replay("fifo", 3, [2, 5, 3, 2, 6]).left[0]));
  expect(chosen("lru-hit")).toBe(page(replay("lru", 3, [2, 5, 3, 2, 6]).left[0]));
  expect(chosen("fifo-victim")).toBe(page(replay("fifo", 3, [4, 1, 2, 5]).left[0]));
  expect(chosen("oldest")).toBe(page(replay("lru", 3, [1, 2, 3, 1, 2, 4]).left[0]));
  expect(chosen("empty")).toBe(replay("fifo", 3, [1, 2, 1, 3]).left.length + " 次");
  expect(chosen("opt-last")).toBe(page(farthest([1, 2, 3], [1, 3, 1, 2])));
  expect(chosen("future")).toBe(page(farthest([1, 2, 3], [3, 1, 3, 1])));
  expect(chosen("translate")).toBe(String(5 * 1024 + (2100 % 1024)));
  expect(chosen("lookup")).toBe(String(6 * 4096 + 20));
  expect(chosen("decimal")).toBe(String(parseInt("1101", 2)));
});

test("每道题都有出处和逐项反馈，讲义里的词都有解释，标识不重复", () => {
  const ids = books.flatMap(stepsOf).map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const quiz of Object.values(quizzes)) {
    expect(ids).toContain(quiz.point);
    if (isPick(quiz)) expect(quiz.feedback.length).toBe(quiz.options.length);
  }
  for (const lesson of Object.values(lessons))
    for (const part of lesson.parts)
      if (part.kind === "text")
        for (const [, id] of part.markdown.matchAll(/\(#([^)]+)\)/g)) expect(Object.keys(terms)).toContain(id);
  // One main act a lesson, at most.
  const acts = ["order", "frames", "mark", "clock", "build"];
  for (const lesson of Object.values(lessons))
    expect(lesson.parts.filter((p) => acts.includes(p.kind)).length <= 1).toBe(true);
});

test("继续回到没学完的那一个，学完后接着往下，不拉回开头", () => {
  const f = createFlow();
  expect(f.next()?.id).toBe("why");
  f.open(f.step("lru")!);
  f.go("learn");
  expect(f.next()?.id).toBe("lru");
  f.finish("lru");
  expect(f.next()?.id).toBe("clock");
  f.finish("clock");
  const drill = f.next()!;
  expect(drill.kind).toBe("drill");
  f.skip(drill);
  expect(f.next()?.id).toBe("why");
});

test("一道题只记一份：在练习页做完，地图上的小节练习也算做完", () => {
  const f = createFlow();
  const drill = f.steps().find((s) => s.id === "os-3-4-drill") as Drill;
  for (const id of ["why", "fifo", "opt", "lru"]) f.finish(id);
  f.drill(drill);
  const first = f.round()!.questions[0] as Pick;
  f.answer({ value: first.correct });
  f.check();
  f.leave();
  // Nothing answered right comes back while something new is left.
  expect(f.mix()).not.toContain(first.id);
  for (const id of drill.questions.filter((q) => isPick(quizzes[q]) && q !== first.id)) f.record(id, "right");
  expect(f.isDone(drill)).toBe(true);
  f.record("oldest", "wrong");
  expect(f.owed(drill)).toEqual(["oldest"]);
  f.drill(drill, "owed");
  expect(f.round()!.questions.map((q) => q.id)).toEqual(["oldest"]);
  f.answer({ value: (quizzes.oldest as Pick).correct });
  f.check();
  f.advance();
  expect(f.owed(drill)).toEqual([]);
});

test("做到一半的小节练习，回来停在第一道没做的题", () => {
  const f = createFlow();
  const drill = f.steps().find((s) => s.id === "os-3-4-drill") as Drill;
  f.drill(drill);
  f.answer({ value: 1 });
  f.check();
  f.leave();
  f.record("oldest", "right");
  f.drill(drill);
  expect(f.round()!.questions[f.round()!.index].id).toBe("empty");
});

test("测验交卷前不判题，成绩留得住", () => {
  const f = createFlow();
  const before = { ...f.own().outcomes };
  f.exam();
  f.answer({ value: 0 });
  f.advance();
  f.leave();
  expect(f.own().outcomes).toEqual(before);
  f.exam();
  expect(f.round()!.index).toBe(1);
  while (!f.round()!.finished) f.advance();
  expect(f.own().exam?.total).toBe(6);
});

test("搜索先给知识点再给小节，也认别名", () => {
  const book = books[0];
  expect(find(book, "lru")[0].id).toBe("lru");
  expect(find(book, "二次机会")[0].id).toBe("clock");
  expect(find(book, "页面置换").some((h) => h.id === "os-3-4" && !h.step)).toBe(true);
  expect(find(book, "没有这个词")).toEqual([]);
  expect(sectionsOf(book).length > 15).toBe(true);
});

// Presses the main button until the part waiting for an answer is in view.
async function ahead(app: App) {
  for (let i = 0; i < 6 && app.shows("往下看"); i++) {
    await app.press("proceed");
    await app.wait(60);
  }
}
async function enter(app: App, id: string) {
  await app.press("step-" + id);
  await app.press("bubble-start");
  await app.waitFor("reading");
  await app.wait(60);
}

for (const [name, size] of [
  ["手机", phone],
  ["桌面", desktop],
] as const)
  test(name + "学完 FIFO：先猜，再排，做错可再试，答完接下一个", async () => {
    const app = await open("../../playground/Flow.tsx", size);
    await enter(app, "fifo");
    expect(app.shows("tab-learn")).toBe(false);
    expect(app.enabled("proceed")).toBe(false);
    expect(app.shows("act-order")).toBe(false);
    await app.press("guess-1");
    await app.press("proceed");
    await app.waitFor("act-order");
    await ahead(app);
    await app.press("order-page-3");
    await app.press("order-page-2");
    await app.press("proceed");
    expect(app.texts("act-order-note").join("")).toContain("装入的先后");
    await app.press("proceed");
    // 1 4 2 3 is now on the board. Two moves put it right.
    await app.press("order-page-4");
    await app.press("order-page-3");
    await app.press("proceed");
    expect(app.texts("act-order-note").join("")).toContain("先后没有变");
    expect(app.shows("check")).toBe(false);
    await app.press("proceed");
    await app.waitFor("check");
    await ahead(app);
    await app.press("option-1");
    await app.press("proceed");
    expect(app.texts("reason").join("")).toContain("更早装入");
    await app.press("proceed");
    await app.waitFor("页框越多，缺页就越少吗？");
    await app.press("point-back");
    await app.waitFor("learn");
    expect(app.accessibility("step-fifo")?.name).toContain("再练练");
    expect(app.accessibility("step-belady")?.name).toContain("现在学这里");
  });

test("新出现的内容自动滚到眼前，之前的留在上面", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "fifo");
  const before = app.layout("part-0")!.y;
  await app.press("guess-0");
  await app.press("proceed");
  await app.waitFor("part-1");
  await app.waitUntil(() => app.layout("part-0")!.y < before - 100);
  expect(app.layout("part-1")!.y > 0 && app.layout("part-1")!.y < 500).toBe(true);
});

test("中途退出回来，展开到哪一步、摆成什么样都还在", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "opt");
  await ahead(app);
  await app.press("mark-next-0");
  await app.press("mark-next-3");
  await app.press("point-back");
  await app.waitFor("learn");
  expect(app.shows("bubble-start")).toBe(false);
  expect(app.texts("continue").join("")).toContain("OPT");
  await app.press("continue");
  await app.waitFor("reading");
  expect(app.accessibility("mark-next-3")?.selected).toBe(true);
  await ahead(app);
  await app.press("proceed");
  await app.press("proceed");
  for (const i of [3, 1, 5]) await app.press("mark-next-" + i);
  await app.press("proceed");
  expect(app.texts("act-mark-note").join("")).toContain("第 3 页最晚");
});

test("主按钮带着加页框和转指针，不用另外检查", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "belady");
  await ahead(app);
  await app.press("proceed");
  expect(app.texts("frames-total")).toEqual(["9"]);
  await app.press("proceed");
  expect(app.texts("frames-total")).toEqual(["10"]);
  expect(app.texts("proceed")).toEqual(["继续"]);
  await app.press("point-back");
  await enter(app, "clock");
  await ahead(app);
  for (let i = 0; i < 3; i++) await app.press("proceed");
  expect(app.accessibility("clock-frame-2")?.name).toBe("第 5 页，访问位 1");
  expect(app.accessibility("clock-frame-3")?.name).toContain("指针停在这里");
});

test("没有值得问的就不问，学过的再打开是完整一页，可以重做", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "why");
  await ahead(app);
  expect(app.shows("check")).toBe(false);
  await app.press("proceed");
  await app.waitFor("刚刚用过的页，会先被换出吗？");
  await app.press("point-back");
  await app.press("where");
  await app.press("section-os-3-2");
  await app.waitFor("step-translation");
  await enter(app, "translation");
  expect(app.shows("check")).toBe(true);
  expect(app.enabled("proceed")).toBe(true);
  await app.press("redo-2");
  for (const i of [5, 1, 2, 3, 0]) await app.press("build-word-" + i);
  await app.press("proceed");
  expect(app.texts("act-build-note").join("")).toContain("28685");
});

for (const [name, size] of [
  ["手机", phone],
  ["桌面", desktop],
] as const)
  test(name + "从目录跳到别的章，再回到正在学的地方", async () => {
    const app = await open("../../playground/Flow.tsx", size);
    await app.waitFor("step-why");
    expect(app.shows("recall")).toBe(false);
    expect(app.texts("where-section")).toEqual(["3.4 页面置换"]);
    await app.press("where");
    await app.waitFor("contents");
    await app.press("chapter-1");
    await app.press("section-os-2-4");
    await app.waitUntil(() => app.texts("where-section")[0] === "2.4 同步与互斥");
    await app.press("recall");
    await app.waitUntil(() => app.texts("where-section")[0] === "3.4 页面置换");
    expect(app.shows("recall")).toBe(false);
  });

test("路径绕着页面中线摆，小节名只写一次，放得下气泡时页面不动", async () => {
  for (const size of [phone, { ...phone, width: 765, height: 980 }, desktop]) {
    const app = await open("../../playground/Flow.tsx", size);
    await app.waitFor("step-why");
    const bar = app.layout("where")!;
    const middle = bar.x + bar.width / 2;
    const offs = ["why", "fifo", "belady", "opt", "lru", "clock"].map((id) => {
      const box = app.layout("node-" + id)!;
      return box.x + box.width / 2 - middle;
    });
    expect(Math.min(...offs) < -20 && Math.max(...offs) > 20).toBe(true);
    expect(app.texts("where-section")).toEqual(["3.4 页面置换"]);
    expect(app.layout("path-os-3-4")!.y < bar.y + bar.height).toBe(true);
    const before = app.layout("node-belady")!.y;
    await app.press("step-belady");
    await app.waitFor("bubble-start");
    expect(app.layout("node-belady")!.y).toBe(before);
  }
});

test("样张没写的节点说明白，不给开始按钮", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await app.press("open-search");
  await app.type("search-field", "银行家");
  await app.press("hit-os-2-5-3");
  await app.waitFor("bubble");
  expect(app.shows("bubble-start")).toBe(false);
  expect(app.texts("bubble").join("")).toContain("还没写");
});

test("小节练习做完看结果，回忆不计分，回地图写明还差几题", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await drilling(app);
  for (const value of [1, 0, 0]) {
    await app.press("option-" + value);
    await app.press("proceed");
    await app.press("proceed");
  }
  await app.press("give-up");
  await app.press("explain");
  await app.waitFor("explained");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("explained"));
  await app.press("proceed");
  await app.type("tell", "看的时间不一样");
  expect(app.shows("reference")).toBe(false);
  await app.press("proceed");
  await app.waitFor("reference");
  await app.press("proceed");
  await app.waitFor("答对 2 题，共 4 题");
  await app.press("result-next");
  await app.waitFor("learn");
  expect(app.accessibility("step-os-3-4-drill")?.name).toContain("2 题没掌握");
});
async function drilling(app: App) {
  await app.press("where");
  await app.press("section-os-3-4");
  await app.wait(60);
  await app.press("step-os-3-4-drill");
  await app.press("bubble-start");
  await app.waitFor("question");
}

test("键盘能走完：数字选，回车往下，Esc 先关浮层再退出", async () => {
  const app = await open("../../playground/Flow.tsx", desktop);
  await enter(app, "fifo");
  await app.keyboard.press("2");
  await app.keyboard.press("enter");
  await app.waitFor("act-order");
  await app.press("命中");
  await app.waitFor("term");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("term"));
  expect(app.shows("reading")).toBe(true);
  await app.keyboard.press("escape");
  await app.waitFor("learn");
});

test("地图节点的悬停只落在节点上，整行不变灰", async () => {
  const app = await open("../../playground/Flow.tsx", desktop);
  await app.waitFor("continue");
  const face = () => app.viewStyle("node-fifo")!.backgroundColor;
  const rest = face();
  const row = app.viewStyle("step-fifo")!.backgroundColor;
  await app.hover("step-fifo");
  await app.wait(200);
  expect(face() === rest).toBe(false);
  expect(app.viewStyle("step-fifo")!.backgroundColor).toBe(row);
});

test("窄到 320、矮到 400，动手的部分不越界，主按钮在屏幕里", async () => {
  for (const [width, height] of [
    [320, 640],
    [844, 400],
  ] as const) {
    const app = await open("../../playground/Flow.tsx", { ...phone, width, height });
    const inside = (id: string) => {
      const box = app.layout(id)!;
      return box.x >= 0 && box.x + box.width <= width;
    };
    for (const [id, parts] of [
      ["belady", ["act-frames", "frames-slider"]],
      ["opt", ["mark-next-0", "mark-next-5"]],
      ["lru", ["order-page-1", "order-page-4"]],
      ["clock", ["clock-frame-1", "clock-frame-3"]],
    ] as const) {
      await enter(app, id);
      for (const part of parts) expect(inside(part)).toBe(true);
      const button = app.layout("proceed")!;
      expect(inside("proceed") && button.y + button.height <= height).toBe(true);
      await app.press("point-back");
      await app.waitFor("learn");
    }
  }
});

test("Playground 能进入完整流程，再退回样张", async () => {
  const app = await open("../../Playground.tsx", { ...desktop, height: 1000 });
  await app.press("nav-flow");
  await app.waitFor("learn");
  await app.press("tab-mine");
  await app.press("flow-exit");
  await app.waitFor("playground");
});
