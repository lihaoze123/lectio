import { expect, open, test, type App } from "nsh/test";
import { createFlow } from "../../playground/flow/course";
import { isTold, quizzes } from "../../playground/flow/quizzes";
import { lessons } from "../../playground/compose/lessons.generated";
import { books, find, isPoint, sectionsOf, stepsOf, teaches, type Drill } from "../../playground/flow/outline";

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
// A right answer, as the page would hand it over.
const answerTo = (id: string): readonly string[] => {
  const { answer, blanks } = quizzes[id].task;
  return answer ?? blanks!.map((b) => b.answer);
};

test("题目的答案与重新推演的结果一致", () => {
  const is = (id: string, ...values: (string | number)[]) => expect(answerTo(id)).toEqual(values.map(String));
  is("fifo-hit", replay("fifo", 3, [2, 5, 3, 2, 6]).left[0]);
  is("lru-hit", replay("lru", 3, [2, 5, 3, 2, 6]).left[0]);
  is("fifo-victim", replay("fifo", 3, [4, 1, 2, 5]).left[0]);
  is("oldest", replay("lru", 3, [1, 2, 3, 1, 2, 4]).left[0]);
  const empty = replay("fifo", 3, [1, 2, 1, 3]);
  is("empty", empty.faults, empty.left.length);
  is("opt-last", farthest([1, 2, 3], [1, 3, 1, 2]));
  is("future", farthest([1, 2, 3], [3, 1, 3, 1]));
  is("clock-zero", [4, 5, 2, 7].find((page) => ![4, 5].includes(page))!);
  is("translate", 5 * 1024 + (2100 % 1024));
  is("offset", Math.log2(8 * 1024));
  is("lookup", 6 * 4096 + 20);
  is("window", new Set([2, 1, 3, 2, 4]).size);
  is("decimal", parseInt("1101", 2));
  is("count", 2 ** 5);
});

test("每道题都有出处，判对错的题都有提示和讲解，标识不重复", () => {
  const steps = books.flatMap(stepsOf);
  expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  const files = Object.entries(lessons).filter(([name]) => name.endsWith(".practice"));
  const all = files.flatMap(([, { manifest }]) => manifest.questions.map((q) => q.name));
  expect(new Set(all).size).toBe(all.length);
  for (const quiz of Object.values(quizzes)) {
    expect(steps.filter((s) => teaches(s, quiz)).length).toBe(1);
    expect(!!quiz.task.right).toBe(true);
    if (!isTold(quiz)) expect(!!quiz.task.hint && !!(quiz.task.wrong || quiz.task.notes)).toBe(true);
    // Every wrong choice said in words has its own answer.
    for (const { id } of quiz.task.options ?? []) expect(quiz.task.answer!.includes(id) || !!quiz.task.notes?.[id]).toBe(true);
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
  const first = f.round()!.questions[0];
  f.answer({ given: answerTo(first.id) });
  f.check();
  f.leave();
  // Nothing answered right comes back while something new is left.
  expect(f.mix()).not.toContain(first.id);
  for (const id of drill.questions.filter((q) => !isTold(quizzes[q]) && q !== first.id)) f.record(id, "right");
  expect(f.isDone(drill)).toBe(true);
  f.record("oldest", "wrong");
  expect(f.owed(drill)).toEqual(["oldest"]);
  f.drill(drill, "owed");
  expect(f.round()!.questions.map((q) => q.id)).toEqual(["oldest"]);
  f.answer({ given: answerTo("oldest") });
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
  // A question in a lesson never passes for one that is recorded.
  for (const [name, { manifest }] of Object.entries(lessons)) if (!name.endsWith(".practice")) for (const q of manifest.questions) expect(q.name in quizzes).toBe(false);
});

test("做到一半的小节练习，回来停在第一道没做的题", () => {
  const f = createFlow();
  const drill = f.steps().find((s) => s.id === "os-3-4-drill") as Drill;
  f.drill(drill);
  f.answer({ given: ["1"] });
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
  f.answer({ given: ["24576"] });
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
  // The part pressed is the answer, and there is no second try.
  await app.press("ask-1");
  await app.press("proceed");
  await app.waitFor("1 比 4 晚装入。");
  expect(app.accessibility("ask-1")?.name).toContain("不对");
  expect(app.accessibility("ask-4")?.name).toContain("正确");
  await app.press("proceed");
  await app.press("ask-3");
  await app.press("proceed");
  await app.press("proceed");
  await app.type("ask-blank-0", "3");
  await app.type("ask-blank-1", "0");
  await app.press("proceed");
  expect(app.shows("answers")).toBe(false);
  await app.press("proceed");
  await app.press("give-up");
  expect(app.accessibility("ask-2")?.name).toContain("正确");
  await app.press("explain");
  await app.waitFor("explained");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("explained"));
  await app.press("proceed");
  await app.type("ask-text", "看的时间不一样");
  await app.press("proceed");
  await app.waitFor("参考说法");
  await app.press("proceed");
  await app.waitFor("答对 2 题，共 4 题");
  await app.press("again-0");
  await app.waitFor("again-0-shown-4");
  expect(app.accessibility("again-0-shown-1")?.name).toContain("不对");
  await app.press("result-next");
  await app.waitFor("learn");
  expect(app.accessibility("step-os-3-4-drill")?.name).toContain("2 题没掌握");
});

test("练习首页：一个按钮，下面按章列学过的小节，测验在本章末尾", async () => {
  for (const size of [phone, desktop]) {
    const app = await open("../../playground/Flow.tsx", size);
    await app.press("tab-practice");
    await app.waitFor("1 题，是上次没做对的。");
    expect(app.shows("mistakes")).toBe(false);
    expect(app.shows("第 3 章 内存管理")).toBe(true);
    expect(app.accessibility("practise-os-3-2")?.name).toContain("1 题没掌握");
    expect(app.shows("practise-os-3-4")).toBe(false);
    expect(app.layout("exam")!.y).toBeGreaterThan(app.layout("practise-os-3-2")!.y);
    // One wrong number says what went wrong, and the right one is shown.
    await app.press("practice-start");
    await app.type("ask-blank-0", "24576");
    await app.keyboard.press("enter");
    await app.waitFor("这是页框 6 的起点，还差偏移。");
    expect(app.texts("answers")).toEqual(["正确答案：24596"]);
    // The same key goes on from there.
    await app.keyboard.press("enter");
    await app.waitFor("result");
    await app.press("result-next");
    await app.press("practice-start");
    await app.press("give-up");
    expect(app.accessibility("ask-blank-0")?.name).toContain("正确");
    expect(app.shows("answers")).toBe(false);
    await app.press("drill-close");
    await app.waitFor("practice");
  }
});

test("首页说清这一轮的题从哪来，正在学的章排在最前", () => {
  const f = createFlow();
  f.leavePoint(f.step("fifo") as Parameters<typeof f.leavePoint>[0]);
  expect(f.makeup()).toBe("3 题：1 道上次没做对的，2 道没做过的。");
  f.record("fifo-hit", "hinted");
  f.record("fifo-victim", "right");
  expect(f.makeup()).toBe("2 题：1 道上次没做对的，1 道看过提示的。");
  for (const id of f.reached()) f.record(id, "right");
  expect(f.makeup()).toBe("学过的题都做对过了，挑最久没做的 " + f.mix().length + " 题。");
  expect(f.practicable().map((c) => c.index)).toEqual([2]);
  const none = createFlow("empty");
  expect(none.mix()).toEqual([]);
});

test("测验里各种作答都能先填着，320 宽时填空和图不越出底板", async () => {
  const app = await open("../../playground/Flow.tsx", { ...phone, width: 320, height: 640 });
  await app.press("tab-practice");
  await app.press("exam");
  await app.press("exam-start");
  const inside = (id: string) => {
    const [box, tray] = [app.layout(id)!, app.layout("ask-content")!];
    expect(tray.x >= 0 && tray.x + tray.width <= 320).toBe(true);
    expect(box.x >= tray.x && box.x + box.width <= tray.x + tray.width - 16).toBe(true);
  };
  await app.waitFor("ask-blank-0");
  inside("ask-blank-0");
  await app.type("ask-blank-0", "24596");
  await app.press("proceed");
  await app.press("ask-option-1");
  await app.press("proceed");
  await app.waitFor("ask-blank-1");
  inside("ask-blank-1");
  await app.press("previous");
  await app.press("previous");
  // Kept as it was, and not a word about whether it is right.
  expect(app.accessibility("ask-blank-0")?.name).not.toContain("正确");
  for (let i = 0; i < 5; i++) await app.press("proceed");
  inside("ask-blank-0");
  await app.press("proceed");
  await app.waitFor("答对 2 题，共 6 题");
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
