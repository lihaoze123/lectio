import { expect, open, test, type App } from "nsh/test";
import { createFlow, isPick } from "../../playground/flow/course";
import { quizzes, type Pick } from "../../playground/flow/quizzes";
import { lessons } from "../../playground/compose/lessons.generated";
import { books, find, isPoint, sectionsOf, stepsOf, type Drill } from "../../playground/flow/outline";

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

test("题目的答案与重新推演的结果一致", () => {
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

test("每道题都有出处和逐项反馈，标识不重复", () => {
  const ids = books.flatMap(stepsOf).map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const quiz of Object.values(quizzes)) {
    expect(ids).toContain(quiz.point);
    if (isPick(quiz)) expect(quiz.feedback.length).toBe(quiz.options.length);
  }
});

test("知识点就是讲义里的一段：标题对得上，一段不漏，先后一致", () => {
  for (const section of books.flatMap(sectionsOf)) {
    const points = section.steps.filter(isPoint).filter((p) => p.lesson);
    if (!points.length) continue;
    expect(new Set(points.map((p) => p.lesson)).size).toBe(1);
    const { headings } = lessons[points[0].lesson!].manifest;
    expect(points.map((p) => p.part)).toEqual(headings.filter((h) => h.level <= 2).map((h) => h.text));
  }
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
  expect(f.next()?.id).toBe("compare");
  f.finish("compare");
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

test("讲义里的题不进学习记录，练习只出学完的知识点的题", () => {
  const f = createFlow();
  expect(f.reached()).not.toContain("fifo-hit");
  f.leavePoint(f.step("fifo") as Parameters<typeof f.leavePoint>[0]);
  expect(f.reached()).toContain("fifo-hit");
  expect(f.reached()).not.toContain("lru-hit");
  expect(f.owed(f.step("fifo")!)).toEqual([]);
  // Every question can be asked under its own name only.
  for (const { manifest } of Object.values(lessons)) for (const q of manifest.questions) expect(q.name in quizzes).toBe(false);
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

async function enter(app: App, id: string) {
  await app.press("step-" + id);
  await app.press("bubble-start");
  await app.waitFor("paper");
  await app.wait(60);
}

for (const [name, size] of [
  ["手机", phone],
  ["桌面", desktop],
] as const)
  test(name + "学 FIFO：只看讲义里的那一段，读完接下一段，回地图已打勾", async () => {
    const app = await open("../../playground/Flow.tsx", size);
    await enter(app, "fifo");
    expect(app.shows("tab-learn")).toBe(false);
    expect(app.texts("reading").join("")).toContain("谁先来，");
    expect(app.shows("lesson-victim-1") || app.shows("victim")).toBe(true);
    expect(app.shows("belady")).toBe(false);
    expect(app.texts("reading").join("")).not.toContain("最佳置换（");
    await app.press("proceed");
    await app.waitFor("belady");
    expect(app.shows("victim")).toBe(false);
    await app.press("point-back");
    await app.waitFor("learn");
    expect(app.accessibility("step-fifo")?.name).toContain("已完成");
    expect(app.accessibility("step-belady")?.name).toContain("现在学这里");
  });

test("讲义里做到哪，离开再回来还在，清空记录才没有", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "lru");
  await app.press("unused-table-1-1");
  await app.press("unused-check");
  await app.waitFor("这是 FIFO 的选法。1 最早装入，可是第 5 次刚用过。");
  await app.press("point-back");
  await app.waitFor("learn");
  expect(app.texts("continue").join("")).toContain("LRU");
  await app.press("continue");
  await app.waitFor("paper");
  expect(app.texts("paper").join("")).toContain("这是 FIFO 的选法");
  await app.press("point-back");
  await app.waitFor("learn");
  await app.press("tab-mine");
  await app.press("clear");
  await app.press("clear-sure");
  await app.press("tab-learn");
  await app.press("open-search");
  await app.type("search-field", "lru");
  await app.press("hit-lru");
  await app.waitFor("paper");
  expect(app.texts("paper").join("")).not.toContain("这是 FIFO 的选法");
});

test("最后一段可以先不做小节练习", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await enter(app, "compare");
  expect(app.texts("proceed")).toEqual(["做小节练习"]);
  await app.press("later");
  await app.waitFor("learn");
  expect(app.accessibility("step-compare")?.name).toContain("已完成");
});

test("别的小节和另一本书也从讲义取", async () => {
  const app = await open("../../playground/Flow.tsx", phone);
  await app.press("where");
  await app.press("section-os-3-2");
  await app.waitFor("step-translation");
  await enter(app, "translation");
  await app.waitFor("physical");
  await app.press("point-back");
  await app.press("book-name");
  await app.press("二进制入门");
  await app.waitFor("step-weights");
  await enter(app, "weights");
  expect(app.texts("paper").join("")).toContain("位权");
  expect(app.texts("paper").join("")).not.toContain("16 个数");
  await app.press("proceed");
  await app.waitUntil(() => app.texts("paper").join("").includes("16 个数"));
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

test("键盘能退出知识点页", async () => {
  const app = await open("../../playground/Flow.tsx", desktop);
  await enter(app, "fifo");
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

test("窄到 320、矮到 400，图和主按钮不越界", async () => {
  for (const [width, height] of [
    [320, 640],
    [844, 400],
  ] as const) {
    const app = await open("../../playground/Flow.tsx", { ...phone, width, height });
    for (const [id, part] of [
      ["fifo", "victim"],
      ["opt", "next"],
      ["lru", "unused"],
      ["clock", "clock"],
    ] as const) {
      await enter(app, id);
      for (const it of [part, "proceed"]) {
        const box = app.layout(it)!;
        expect(box.x >= 0 && box.x + box.width <= width).toBe(true);
      }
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
