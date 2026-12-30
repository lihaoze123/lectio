import { expect, open, test, type App } from "nsh/test";
import { setLocale } from "nsh/i18n";
import { readBack, written } from "../../src/flow/backup";
import type { Backup } from "../../src/flow/course";
import { onward } from "../../src/flow/drill";
import { dayOf, review } from "../../src/flow/memory";
import { books, quizzes, further, sampleFlow as createFlow, starter } from "../../playground/flow/samples";
import { astray } from "../../src/compose/judge";
import { lessons } from "../../playground/compose/lessons.generated";
import { named, said } from "../../src/flow/find";
import { isPoint, isTold, sectionsOf, stepsOf, teaches, type Drill, type Point } from "../../src/flow/outline";

// The rules are asked for their words too, without a window.
setLocale("zh-CN");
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
  // Worked out here with a queue of its own, and gone through as a reader would.
  const visits = [2, 5, 3, 2, 6, 5, 2, 5];
  const steps = visits.map((page, i): string => {
    const { queue } = replay("fifo", 3, visits.slice(0, i));
    return queue.includes(page) ? "stay" : queue.length < 3 ? "free" : "swap";
  });
  const { path } = quizzes["walk-fifo"].task;
  expect(astray(path!, steps)).toBe(undefined);
  expect(astray(path!, steps.with(3, "last"))?.at).toBe(3);
  expect(astray(path!, steps.slice(0, 5))?.at).toBe(5);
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
  is("pieces", 20 / 4, 64 / 4);
  is("table-walk", 10 + 100 + 100, 0.8 * 110 + 0.2 * 210);
  is("first-read", replay("fifo", 9, [1, 4, 1, 6, 4]).faults);
  is("effective", 1e7 / 2e5, 100 + 1e7 / 2e5);
  const circle = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3];
  is("loop", replay("fifo", 2, circle).faults, replay("fifo", 3, circle).faults);
  is("window", new Set([2, 1, 3, 2, 4]).size);
  is("decimal", parseInt("1101", 2));
  is("count", 2 ** 5);
  // The most guesses it takes, always in the middle and always unlucky.
  const guesses = (n: number): number => (n < 1 ? 0 : 1 + guesses(Math.floor(n / 2)));
  expect([15, 100].map(guesses)).toEqual([4, 7]);
  is("halve-count", guesses(200));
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
  for (const id of ["allotment", "working-set", "thrashing"]) {
    expect(f.next()?.id).toBe(id);
    f.finish(id);
  }
  f.skip(f.next()!);
  expect(f.next()?.id).toBe("why");
});

const noon = (day: number) => new Date(2026, 0, 5 + day, 12).getTime();
const at = (f: ReturnType<typeof createFlow>) => f.round()!.questions[f.round()!.index].id;
const learn = (f: ReturnType<typeof createFlow>, id: string) => f.leavePoint(f.step(id) as Point);

test("FSRS：隔得越久还记得，下次就排得越远，忘了就很快再问", () => {
  // Worked out with ts-fsrs 6.0.1, default weights, nine in ten.
  let m = review(undefined, true, 0);
  expect([m.stability.toFixed(4), m.due]).toEqual(["2.3065", 2]);
  m = review(m, true, 2);
  expect([m.stability.toFixed(4), m.due]).toEqual(["10.9643", 13]);
  m = review(m, true, 13);
  expect([m.stability.toFixed(4), m.due]).toEqual(["46.2802", 59]);
  m = review(m, false, 59);
  expect([m.stability.toFixed(4), m.due]).toEqual(["2.9326", 62]);
});

test("到时间的才复习，每个知识点一道，下次换一道题", () => {
  let day = 0;
  const f = createFlow("empty", () => noon(day));
  expect(f.due()).toEqual([]);
  learn(f, "fifo");
  expect(f.due()).toEqual([]);
  day = 2;
  expect(f.due().map((p) => p.id)).toEqual(["fifo"]);
  f.reviewDue();
  const first = at(f);
  f.know();
  expect(f.round()!.finished).toBe(true);
  expect(f.due()).toEqual([]);
  day = 30;
  f.reviewDue();
  expect(at(f)).not.toBe(first);
  // Forgotten: still learnt on the map, but asked again within days, not weeks.
  f.giveUp();
  expect(f.isDone(f.step("fifo")!)).toBe(true);
  expect(f.due()).toEqual([]);
  day = 33;
  expect(f.due().map((p) => p.id)).toEqual(["fifo"]);
});

test("有基础的人整章过一遍：会的打勾并跳过，不会的留在地图上", () => {
  const f = createFlow("empty");
  f.passChapter(2);
  const points = f.round()!.questions.map((q) => f.owner(q.id)!.id);
  expect(new Set(points).size).toBe(points.length);
  for (const id of points) if (["lru", "clock"].includes(id)) (f.giveUp(), f.advance()); else f.know();
  expect(f.unknown(f.round()!).map((p) => p.id)).toEqual(["lru", "clock"]);
  expect(f.isDone(f.step("fifo")!)).toBe(true);
  expect(f.isDone(f.step("lru")!)).toBe(false);
  // Neither what is known nor a set about nothing else stands in the way.
  expect(f.next()?.id).toBe("lru");
  f.open(f.step("lru")!);
  expect(f.following(f.step("lru")!)?.id).toBe("clock");
});

test("判错了可以改：读者说会就是会，记录按改过的算", () => {
  const f = createFlow("empty");
  f.passSection(books[0].chapters[2].sections[1]);
  f.answer({ given: ["1"] });
  f.check();
  expect(f.round()!.answers[0].knew).toBe(false);
  expect(f.isDone(f.step("pages")!)).toBe(false);
  f.know();
  expect(f.isDone(f.step("pages")!)).toBe(true);
  const g = createFlow("empty", () => noon(0));
  g.passChapter(2);
  g.know();
  // Pressed too fast. Back, and it is as if it had never been said.
  g.goBack();
  g.giveUp();
  expect(g.isDone(g.step("pages")!)).toBe(false);
  expect(g.own().memory.pages).toBe(undefined);
});

test("一道题只记一份：在练习页做完，地图上的小节练习也算做完", () => {
  const f = createFlow();
  const drill = f.steps().find((s) => s.id === "os-3-4-drill") as Drill;
  for (const id of drill.questions) f.record(id, true);
  expect(f.isDone(drill)).toBe(true);
  f.record("oldest", false);
  expect(f.own().said[f.owner("oldest")!.id]).toBe("unknown");
  expect(f.owed(drill)).toEqual(["oldest"]);
  f.drill(drill, "owed");
  expect(f.round()!.questions.map((q) => q.id)).toEqual(["oldest"]);
  f.answer({ given: answerTo("oldest") });
  f.check();
  f.advance();
  expect(f.owed(drill)).toEqual([]);
});

test("一个知识点只有一种说法：最近一次说的，地图、清单、没做完的复习都照它", () => {
  const f = createFlow("midway", () => noon(0));
  f.wait(3);
  const lru = f.step("lru")!;
  f.record("lru-hit", true);
  expect(f.again(lru)).toBe(undefined);
  f.record("oldest", false);
  // Learnt, and not known: no check on the map, and on the chapter's list.
  expect(f.isDone(lru)).toBe(true);
  expect(f.again(lru)).toBe("unknown");
  expect(f.unsure(2).map((p) => p.id)).toEqual(["translation", "lru"]);
  // Reading it again is not yet knowing it.
  f.leavePoint(lru as Point);
  expect(f.again(lru)).toBe("reread");
  const drill = f.steps().find((s) => s.id === "os-3-4-drill")!;
  expect(f.owed(drill)).toEqual(["oldest"]);
  f.record("lru-hit", true);
  expect(f.owed(drill)).toEqual([]);
  expect(f.unsure(2).map((p) => p.id)).toEqual(["translation"]);
  // A review left open does not ask again what was answered elsewhere.
  f.reviewDue();
  const asked = f.round()!.questions.map((q) => q.id);
  const last = asked.at(-1)!;
  expect(asked.length).toBe(7);
  f.leave();
  for (const id of asked.slice(0, -1)) f.record(id, true);
  f.reviewDue();
  expect(f.round()!.questions.map((q) => q.id)).toEqual([last]);
  f.leave();
  f.record(last, true);
  expect(f.pending("review")).toBe(undefined);
});

test("从清单学：下一个是清单里的下一个，看完回清单，再做一次说会才划掉", () => {
  const f = createFlow("empty");
  f.passChapter(2);
  const points = f.round()!.questions.map((q) => f.owner(q.id)!.id);
  for (const id of points) if (["translation", "lru", "clock"].includes(id)) (f.giveUp(), f.advance()); else f.know();
  const back = { page: "chapter", index: 2 } as const;
  const trail = { points: f.unsure(2).map((p) => p.id), back };
  f.open(f.step("translation")!, trail);
  for (const id of ["translation", "lru", "clock"]) {
    expect(f.route()).toEqual({ page: "point", id, trail });
    f.leavePoint(f.step(id) as Point, trail);
  }
  expect(f.route()).toEqual(back);
  expect(f.unsure(2).length).toBe(3);
  f.retest(f.unsure(2), back);
  while (!f.round()!.finished) f.know();
  expect(f.unsure(2)).toEqual([]);
  // A point whose lesson is not written can still be asked again, or it would never leave.
  f.record("absent", false);
  onward(f, f.unsure(2).map((p) => ({ ...p, lesson: undefined })), back, back)!.go();
  f.know();
  expect(f.unsure(2)).toEqual([]);
});

test("讲义里的题不进学习记录", () => {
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
  f.record("oldest", true);
  f.drill(drill);
  expect(at(f)).toBe("empty");
});

test("题集交卷前不判题，成绩留得住", () => {
  const f = createFlow();
  const [set] = f.book().sets;
  const before = { ...f.own().knew };
  f.openSet(set);
  f.answer({ given: ["24576"] });
  f.advance();
  f.leave();
  expect(f.own().knew).toEqual(before);
  f.openSet(set);
  expect(f.round()!.index).toBe(1);
  while (!f.round()!.finished) f.advance();
  expect(f.own().results[set.id]).toEqual({ right: 0, total: 6 });
});

test("搜索先给知识点再给小节，也认别名", () => {
  const book = books[0];
  expect(named(book, "lru")[0].id).toBe("lru");
  expect(named(book, "二次机会")[0].id).toBe("clock");
  expect(named(book, "页面置换").some((h) => h.id === "os-3-4" && !h.point)).toBe(true);
  expect(named(book, "没有这个词")).toEqual([]);
  expect(sectionsOf(book).length > 15).toBe(true);
});

// As a reader does: what lies under the dock is scrolled up first.
async function reach(app: App, id: string) {
  const at = app.layout(id)!, over = app.layout("continue")!;
  if (at.y + at.height > over.y - 8) await app.scroll("path", at.y + at.height - over.y + 100);
}
// A point counts as learnt once its end was in sight. A short one shows it from the start.
async function readOn(app: App) {
  await app.scroll("reading", 5000).catch(() => {});
  await app.wait(60);
  await app.press("proceed");
}
async function enter(app: App, id: string) {
  await reach(app, "step-" + id);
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
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
    await enter(app, "fifo");
    expect(app.shows("tab-learn")).toBe(false);
    expect(app.texts("reading").join("")).toContain("谁先来，");
    expect(app.shows("lesson-victim-1") || app.shows("victim")).toBe(true);
    expect(app.shows("belady")).toBe(false);
    expect(app.texts("reading").join("")).not.toContain("最佳置换（");
    await readOn(app);
    await app.waitFor("belady");
    expect(app.shows("victim")).toBe(false);
    await app.press("point-back");
    await app.waitFor("learn");
    expect(app.accessibility("step-fifo")?.name).toContain("已完成");
    expect(app.accessibility("step-belady")?.name).toContain("现在学这里");
  });

test("讲义里做到哪，离开再回来还在，清空记录才没有", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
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
  await app.press("tab-shelf");
  await app.press("more-os");
  await app.press("clear");
  await app.press("ask-yes");
  await app.press("tab-learn");
  await app.press("open-search");
  await app.type("search-field", "lru");
  await app.press("hit-lru");
  await app.waitFor("paper");
  expect(app.texts("paper").join("")).not.toContain("这是 FIFO 的选法");
});

test("最后一段可以先不做小节练习", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await enter(app, "compare");
  expect(app.texts("proceed")).toEqual(["做小节练习"]);
  await app.press("later");
  await app.waitFor("learn");
  expect(app.accessibility("step-compare")?.name).toContain("已完成");
});

test("别的小节和另一本书也从讲义取", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("where");
  await app.press("section-os-3-2");
  await app.waitFor("step-translation");
  await enter(app, "translation");
  await app.waitFor("larger");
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
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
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
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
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
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("open-search");
  await app.type("search-field", "银行家");
  await app.press("hit-os-2-5-3");
  await app.waitFor("bubble");
  expect(app.shows("bubble-start")).toBe(false);
  expect(app.texts("bubble").join("")).toContain("还没写");
});

test("小节练习：可以作答，可以直接说会，做完列出还不会的知识点", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await drilling(app);
  expect(app.accessibility("proceed")?.name).toBe("会，下一题");
  // Once something is pressed, the same button checks it.
  await app.press("ask-1");
  expect(app.accessibility("proceed")?.name).toBe("检查");
  await app.press("proceed");
  await app.waitFor("1 比 4 晚装入。");
  expect(app.accessibility("ask-1")?.name).toContain("不对");
  expect(app.accessibility("ask-4")?.name).toContain("正确");
  await app.press("proceed");
  await app.press("ask-1");
  await app.press("proceed");
  await app.press("knew");
  await app.type("ask-blank-0", "3");
  await app.type("ask-blank-1", "0");
  await app.press("proceed");
  expect(app.shows("answers")).toBe(false);
  expect(app.shows("knew")).toBe(false);
  await app.press("proceed");
  await app.press("give-up");
  expect(app.accessibility("ask-2")?.name).toContain("正确");
  await app.press("explain");
  await app.waitFor("explained");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("explained"));
  await app.press("proceed");
  // Words of one's own are laid beside the model, then the reader says.
  await app.type("ask-text", "看的时间不一样");
  await app.press("proceed");
  await app.waitFor("参考说法");
  expect(app.shows("give-up")).toBe(true);
  await app.press("proceed");
  await app.waitFor("result");
  expect(app.shows("learn-fifo") && app.shows("learn-opt")).toBe(true);
  await app.press("result-leave");
  await app.waitFor("learn");
  expect(app.accessibility("step-os-3-4-drill")?.name).toContain("2 题不会");
});

// Says "known" to all that is left.
async function through(app: App) {
  for (let i = 0; i < 40 && !app.shows("result"); i++) {
    await app.press("proceed");
    await app.wait(20);
  }
}
test("练习首页三块：该复习的、按章做题、题集。没有要复习的就不提", async () => {
  for (const size of [phone, desktop]) {
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
    await app.press("tab-practice");
    await app.waitFor("review-names");
    expect(app.texts("review-names")).toEqual(["页与页框地址转换快表缺页处理"]);
    // A wrong number says what went wrong, and the right one is shown.
    await app.press("review-start");
    await app.waitFor("1 / 7");
    await app.press("proceed");
    await app.press("proceed");
    await app.waitFor("2 / 7");
    await app.type("ask-blank-0", "5120");
    await app.keyboard.press("enter");
    await app.waitFor("这是页框 5 的起点，还没加偏移。");
    expect(app.texts("answers")).toEqual(["正确答案：5172"]);
    await app.press("proceed");
    await app.press("previous");
    expect(app.shows("answers")).toBe(true);
    await through(app);
    await app.waitFor("会 6 个，还有 1 个不会");
    await app.press("result-next");
    await app.waitFor("页号查表，");
    // From a list, and back to it.
    expect(app.texts("proceed")).toEqual(["看完了"]);
    await readOn(app);
    await app.waitFor("看过了");
    await app.press("result-leave");
    await app.waitFor("chapter-2");
    expect(app.shows("review")).toBe(false);
    // With nothing due, what is not known takes its place.
    expect(app.texts("unsure-names")).toEqual(["地址转换"]);
    // The list stays with its chapter until the point is known.
    await app.press("chapter-2");
    await app.waitFor("learn-translation");
    await app.press("unsure-next");
    await app.press("proceed");
    await app.waitFor("自己说会 1 题");
    await app.press("result-next");
    await app.waitFor("chapter-start");
    expect(app.shows("unsure")).toBe(false);
    expect(app.accessibility("learn-translation")?.name).toBe("地址转换，会");
  }
});

test("复习先看答案再说会不会，点错了两边都能改", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("tab-practice");
  await app.press("review-start");
  await app.waitFor("ask-blank-0");
  expect(app.texts("proceed")).toEqual(["看答案"]);
  expect(app.shows("give-up")).toBe(false);
  await app.press("proceed");
  await app.waitUntil(() => app.texts("proceed")[0] === "会，下一题");
  expect(app.shows("knew")).toBe(false);
  await app.press("give-up");
  await app.press("previous");
  expect(app.texts("knew")).toEqual(["其实我会"]);
  await app.press("knew");
  await app.press("previous");
  expect(app.texts("knew")).toEqual(["其实不会"]);
  await app.press("knew");
  await through(app);
  await app.waitFor("会 6 个，还有 1 个不会");
});

test("整章闪过：全说会，一路点完，回来全打勾", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("tab-practice");
  await app.press("chapter-0");
  await app.waitFor("这一章没有练习题");
  await app.press("chapter-back");
  await app.press("chapter-2");
  await app.press("chapter-start");
  await through(app);
  await app.waitFor("自己说会 17 题");
  expect(app.shows("都会了")).toBe(false);
  await app.press("result-next");
  await app.waitFor("chapter-start");
  await app.press("chapter-back");
  await app.press("tab-learn");
  await app.waitFor("step-clock");
  expect(app.accessibility("step-clock")?.name).toContain("已完成");
});

test("题集里各种作答都能先填着，320 宽时填空和图不越出底板", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone, width: 320, height: 640 });
  await app.press("tab-practice");
  await app.press("set-chapter-3");
  await app.press("set-start");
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
  expect(app.shows("give-up")).toBe(false);
  for (let i = 0; i < 5; i++) await app.press("proceed");
  inside("ask-blank-0");
  await app.press("proceed");
  await app.waitFor("答对 2 题，共 6 题");
  // It opens at the first one that went wrong. Any other is one press away.
  expect(app.texts("answer")[0]).toContain("三个页框一开始是空的");
  // Left out is not wrong, and what belongs there is never put down as the reader's.
  expect(app.accessibility("answer-2")?.name).toBe("第 3 题，没答");
  expect(app.texts("answer")[0]).toContain("这题没答。正确答案：3，0");
  expect(app.accessibility("answer-shown-blank-0")?.name).toBe("第 1 处空");
  await app.press("answer-0");
  await app.waitUntil(() => app.texts("answer")[0].includes("每页 4096 字节"));
  await app.press("answer-explain");
  await app.waitFor("explained");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("explained"));
  await app.press("result-leave");
  // It opens with what came of it, and can be done again from there.
  await app.press("set-chapter-3");
  await app.waitFor("答对 2 题，共 6 题");
  await app.press("set-again");
  await app.waitFor("set-start");
});
async function drilling(app: App) {
  await app.press("where");
  await app.press("section-os-3-4");
  await app.wait(60);
  await reach(app, "step-os-3-4-drill");
  await app.press("step-os-3-4-drill");
  await app.press("bubble-start");
  await app.waitFor("question");
}

test("键盘能退出知识点页", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...desktop });
  await enter(app, "fifo");
  await app.keyboard.press("escape");
  await app.waitFor("learn");
});

test("地图节点的悬停只落在节点上，整行不变灰", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...desktop });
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
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone, width, height });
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
  const app = await open("../../Playground.tsx", { locale: "zh-CN", ...desktop, height: 1000 });
  await app.press("nav-flow");
  await app.waitFor("learn");
  await app.press("tab-shelf");
  await app.press("settings");
  await app.press("flow-exit");
  await app.waitFor("playground");
});

for (const [name, size] of [["手机", phone], ["桌面", desktop]] as const)
  test(name + "第一次打开：一步一件事，选了当场变，能退回，最后进示例的讲义，猜得中", async () => {
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
    await app.press(size === phone ? "tab-shelf" : "settings");
    await app.press("anew");
    await app.waitFor("welcome");
    expect(app.shows("dock") || app.shows("flow-rail")).toBe(false);
    await app.waitFor("欢迎使用 Lectio");
    expect(app.shows("welcome-back")).toBe(false);
    await app.press("welcome-next");
    await app.waitFor("选择外观");
    await app.press("welcome-back");
    await app.waitFor("欢迎使用 Lectio");
    await app.press("welcome-next");
    await app.waitFor("选择外观");
    await app.press("welcome-next");
    await app.waitFor("选择文字大小");
    const before = app.layout("looks-sample")!.height;
    await app.press("size-2");
    await app.waitUntil(() => app.layout("looks-sample")!.height > before);
    await app.press("size-0");
    await app.press("welcome-next");
    await app.waitFor("选择第一门课");
    expect(app.shows("welcome-next")).toBe(false);
    await app.press("begin");
    await app.waitFor("怎样最快猜中一个数？");
    await app.waitFor("点一个数，猜它");
    // Always the middle: four guesses, and each says which way to go.
    for (const [n, says] of [[8, "8 小了，还剩 7 个"], [12, "12 大了，还剩 3 个"], [10, "10 小了，还剩 1 个"], [11, "猜中了，用了 4 次"]] as const) {
      await app.press("guess-" + n);
      await app.waitFor(says);
    }
    await app.press("再来一次");
    await app.waitFor("点一个数，猜它");
  });

test("示例学完而手上没有别的书，主按钮是导入，导入后就学那一本", () => {
  const f = createFlow("first");
  expect(f.route()).toEqual({ page: "welcome" });
  expect(f.shelf()).toEqual([starter]);
  f.tryOut();
  expect(f.route().page).toBe("point");
  expect(f.wantsBook()).toBe(false);
  for (const s of f.steps().filter(isPoint)) f.finish(s.id);
  expect(f.next()?.kind).toBe("drill");
  f.drill(f.next() as Drill);
  f.know();
  f.know();
  expect(f.wantsBook()).toBe(true);
  f.bring(books[0]);
  f.switchTo(books[0]);
  expect([f.book(), f.wantsBook()]).toEqual([books[0], false]);
  // A book like any other.
  f.remove(starter);
  expect(f.shelf()).toEqual([books[0]]);
});

test("书架记得每本书学到哪，最近打开的在前，清除和移除只管这一本", () => {
  const f = createFlow();
  const [os, binary] = books;
  const ids = () => f.shelf().map((b) => b.id);
  expect([f.place(os), f.place(binary)]).toEqual(["3.4 页面置换", undefined]);
  f.switchTo(binary);
  expect(ids()).toEqual([binary.id, os.id]);
  expect([f.place(os), f.place(binary)]).toEqual(["3.4 页面置换", undefined]);
  f.open(f.step("weights")!);
  expect(f.place(binary)).toBe("1.1 位权");
  // Another book's record goes, this one's stays.
  f.clear(os);
  expect([f.place(os), f.place(binary)]).toEqual([undefined, "1.1 位权"]);
  // Taken off the shelf, not forgotten.
  f.remove(binary);
  expect(f.book()).toBe(os);
  expect(ids()).toEqual([os.id]);
  f.bring(binary);
  expect(ids()).toEqual([os.id, binary.id]);
  expect(f.place(binary)).toBe("1.1 位权");
});

// What the window of the system would do.
async function pick(app: App, file: string, from = "import") {
  await app.press(from);
  await app.waitFor("file-" + file);
  await app.press("file-" + file);
  await app.waitUntil(() => !app.shows("file-" + file));
}
for (const [name, size] of [
  ["手机", phone],
  ["桌面", desktop],
] as const)
  test(name + "的书和设置：点封面接着学，先问清楚再移除，空了能再导入，设置哪页都打得开", async () => {
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
    await app.press("tab-shelf");
    await app.waitFor("shelf");
    expect(app.accessibility("open-os")?.name).toBe("操作系统，正在学，3.4 页面置换");
    expect(app.accessibility("open-binary")?.name).toBe("二进制入门，还没开始");
    // Another book comes in. The one being read keeps the top.
    await pick(app, "structures");
    await app.waitFor("open-structures");
    const y = (id: string) => app.layout("open-" + id)!.y;
    expect(y("os") < y("structures") && y("structures") < y("binary")).toBe(true);
    // Saying no changes nothing.
    await app.press("more-structures");
    await app.press("remove");
    await app.waitFor("移除《数据结构与算法分析》？");
    await app.press("ask-no");
    await app.waitUntil(() => !app.shows("ask-no"));
    expect(app.shows("open-structures")).toBe(true);
    // The menu speaks of the book it was opened on.
    await app.press("more-binary");
    await app.press("export-pdf");
    await app.waitUntil(() => !!app.accessibility("open-binary")?.name.includes("已导出 PDF"));
    await app.press("open-binary");
    await app.waitFor("step-weights");
    await app.press("tab-shelf");
    for (const id of ["os", "binary", "structures"]) {
      await app.press("more-" + id);
      await app.press("remove");
      await app.press("ask-yes");
      await app.waitUntil(() => !app.shows("open-" + id) && !app.shows("ask-yes"));
    }
    await app.press("tab-practice");
    await app.waitFor("no-books");
    await app.press("tab-learn");
    await pick(app, "os", "import-first");
    await app.waitFor("step-why");
    await app.press("book-name");
    await pick(app, "binary");
    await app.waitFor("book-binary");
    await app.press(size === phone ? "panel-close" : "book-name");
    await app.waitUntil(() => !app.shows("book-binary"));
    // On a page of their own beside a side bar, under the books without one.
    await app.press(size === phone ? "tab-shelf" : "settings");
    await app.waitFor(size === phone ? "settings-part" : "settings-page");
    // Larger letters, and every choice still fits the page.
    const line = app.layout("size-0")!.height;
    await app.press("size-2");
    await app.waitUntil(() => app.accessibility("size-2")?.checked === "true");
    for (const id of ["scheme-0", "scheme-2", "size-0", "size-2", "motion-1"]) {
      const box = app.layout(id)!;
      expect(box.height >= line && box.x >= 0 && box.x + box.width <= size.width).toBe(true);
    }
    await app.press("size-0");
    if (size === desktop) expect(app.accessibility("settings")?.selected).toBe(true);
  });

test("移除时可以一起清除记录，没学过的书没有记录可清", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("tab-shelf");
  await app.press("more-binary");
  await app.waitFor("remove");
  expect(app.shows("clear")).toBe(false);
  await app.press("remove");
  await app.waitFor("ask-yes");
  expect(app.shows("ask-also")).toBe(false);
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  // Left alone, the record stays. The box is empty again each time.
  const remove = async (also: boolean) => {
    await app.press("more-os");
    await app.press("remove");
    await app.waitFor("ask-also");
    expect(app.accessibility("ask-also")?.checked).toBe("false");
    expect(app.texts("ask").join("")).toContain("学习记录会留着");
    if (also) {
      await app.press("ask-also");
      await app.waitUntil(() => app.texts("ask").join("").includes("不能恢复"));
      expect(app.texts("ask").join("")).not.toContain("会留着");
    }
    await app.press("ask-yes");
    await app.waitUntil(() => !app.shows("open-os") && !app.shows("ask-yes"));
    await pick(app, "os");
    await app.waitFor("open-os");
  };
  await app.press("more-os");
  await app.press("remove");
  await app.press("ask-also");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  await remove(false);
  expect(app.accessibility("open-os")?.name).toBe("操作系统，3.4 页面置换");
  await remove(true);
  expect(app.accessibility("open-os")?.name).toBe("操作系统，还没开始");
});

const names = (q: string) => named(books[0], q).map((h) => h.title);
const lines = (q: string) => said(books[0], q, named(books[0], q)).map((l) => [l.point.id, l.pieces.map((p) => (p.lit ? "[" + p.text + "]" : p.text)).join("")]);
test("查找认编号、章名、全角和空格", () => {
  expect(names("ＬＲＵ")[0]).toBe("最近最久未使用 LRU");
  expect(names("lru算法")[0]).toBe("最近最久未使用 LRU");
  expect(names("tlb")).toEqual(["快表"]);
  for (const q of ["第3章", "第 3 章", "第三章", "内存管理"]) expect(names(q)[0]).toBe("第 3 章 内存管理");
  expect(names("3.4")).toEqual(["3.4 页面置换"]);
  expect(names("3").slice(0, 2)).toEqual(["第 3 章 内存管理", "3.1 装入与分配"]);
  expect(names("3.4页面置换")[0]).toBe("3.4 页面置换");
  expect(names("   ")).toEqual([]);
});
test("查找讲义正文：每个知识点一条，名字命中的不重复，题目查不到", () => {
  expect(lines("先写回磁盘")).toEqual([["clock", "改过的页，换出之前得[先写回磁盘]，没改过的可以直接丢掉。所以有的系统会在没用过的页里，先挑没改过的。"]]);
  const fifo = lines("fifo");
  expect(fifo.length > 0).toBe(true);
  expect(fifo.some(([id]) => id === "fifo")).toBe(false);
  expect(new Set(fifo.map(([id]) => id)).size).toBe(fifo.length);
  // Two words may stand apart, the full width does not matter.
  expect(lines("硬件 记号").map(([id]) => id)).toEqual(["clock"]);
  // The words of a question, one of its answers, and what a set asks.
  for (const q of ["四个页框里依次装入", "只看装入的先后", "页框越多缺页越多"]) expect(lines(q)).toEqual([]);
});
for (const [name, size] of [["手机", phone], ["桌面", desktop]] as const)
  test(name + "点讲义里的一句，翻到那一段，返回还是刚才的结果，学到哪不变", async () => {
    const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...size });
    await app.waitFor("learn");
    const before = app.texts("continue");
    await app.press("open-search");
    await app.type("search-field", "写回磁盘");
    await app.waitFor("line-clock");
    expect(app.accessibility("line-clock")?.name).toContain("时钟算法");
    await app.press("line-clock");
    await app.waitFor("found");
    expect(app.texts("found").join("")).toContain("得先写回磁盘");
    await app.waitUntil(() => {
      const at = app.layout("found")!, page = app.layout("reading")!;
      return at.y >= page.y && at.y + at.height <= page.y + page.height;
    });
    await app.press("point-back");
    await app.waitFor("line-clock");
    expect(app.value("search-field")).toBe("写回磁盘");
    await app.press("search-back");
    await app.waitFor("learn");
    expect(app.texts("continue")).toEqual(before);
    // Looked for anew, the field is empty.
    await app.press("open-search");
    expect(app.value("search-field")).toBe("");
  });
test("在教具里找到的，翻到那个教具", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  await app.press("open-search");
  await app.type("search-field", "两边打平");
  await app.press("line-belady");
  await app.waitFor("found");
  expect(app.texts("found").join("")).toContain("看领先是怎么丢掉的");
});

// A tablet on a desk: the same entry tells the app it is held in the hands.
const held = (width: number, height: number) =>
  open("../../playground/Handheld.tsx", { locale: "zh-CN", width, height, platform: "linux", reducedMotion: true, safeArea: { top: 40, right: 0, bottom: 24, left: 0 } });
test("手机、竖着的平板和小平板用底栏，横着的大平板和电脑一样用侧栏", async () => {
  for (const [width, height, wide] of [[390, 844, false], [820, 1180, false], [960, 600, false], [1180, 820, true]] as const) {
    const app = await held(width, height);
    await app.waitFor("learn");
    expect([app.shows("bottom-tabs"), app.shows("flow-rail")]).toEqual([!wide, wide]);
    expect(app.texts("tab-shelf")).toEqual([wide ? "课程" : "我的"]);
    const box = app.layout("tab-learn")!;
    expect(box.height >= 48 && box.width >= 48).toBe(true);
    // Clear of the system's own bar.
    if (!wide) expect(app.layout("bottom-tabs")!.y + app.layout("bottom-tabs")!.height).toBe(height - 24);
    await app.press(wide ? "settings" : "tab-shelf");
    await app.waitFor(wide ? "settings-page" : "settings-part");
  }
});
test("地图往下滚，底栏缩成图标和“继续”并成一行，往回滚或点图标展开", async () => {
  const app = await held(390, 844);
  await app.waitFor("learn");
  expect(app.shows("tabs-open")).toBe(false);
  await app.scroll("path", 200);
  await app.waitFor("tabs-open");
  const icon = app.layout("tabs-open")!, main = app.layout("continue")!;
  expect(icon.x + icon.width < main.x && Math.abs(icon.y - main.y) < 1).toBe(true);
  await app.press("tabs-open");
  await app.waitFor("tab-practice");
  await app.scroll("path", 200);
  await app.waitFor("tabs-open");
  await app.scroll("path", -100);
  await app.waitFor("tab-practice");
});
test("讲义的底栏往下读时退出，往回滚和读到末尾时在", async () => {
  const app = await held(390, 844);
  await enter(app, "fifo");
  const gone = () => app.shows("tools-away");
  expect(gone()).toBe(false);
  await app.scroll("reading", 200);
  await app.waitUntil(gone);
  await app.scroll("reading", -100);
  await app.waitUntil(() => !gone());
  await app.scroll("reading", 200);
  await app.scroll("reading", 400);
  await app.waitUntil(() => !gone());
  await app.press("point-looks");
  await app.press("scheme-2");
  await app.waitUntil(() => app.accessibility("scheme-2")?.checked === "true");
  await app.press("scheme-0");
  await app.press("panel-close");
  await app.waitUntil(() => !app.shows("panel-close"));
  await app.press("proceed");
  await app.waitUntil(() => app.texts("paper").join("").includes("Belady"));
});
test("横着的平板读讲义：目录默认收起，点一下展开，文字随手能调", async () => {
  const app = await held(1180, 820);
  await enter(app, "fifo");
  expect(app.shows("point-rail")).toBe(false);
  await app.press("point-looks");
  await app.waitFor("panel-close");
  await app.press("panel-close");
  await app.waitUntil(() => !app.shows("panel-close"));
  await app.press("point-contents");
  await app.waitFor("near-lru");
  await app.press("rail-hide");
  await app.waitUntil(() => !app.shows("point-rail"));
  await app.press("proceed");
  await app.waitUntil(() => app.texts("paper").join("").includes("Belady"));
});
test("横着的平板能在设置里换成窄栏：当场就换，选项还在眼前，讲义的工具也在窄栏上，竖过来仍是底栏", async () => {
  const app = await held(1180, 820);
  await app.press("settings");
  await app.press("nav-1");
  await app.waitFor("rail");
  expect(app.shows("flow-rail")).toBe(false);
  expect(app.shows("nav-0")).toBe(true);
  expect(app.accessibility("tab-shelf")?.selected).toBe(true);
  expect(["tab-learn", "tab-practice", "tab-shelf"].map((id) => app.accessibility(id)?.name)).toEqual(["学习", "练习", "我的"]);
  await app.press("tab-learn");
  await enter(app, "fifo");
  expect(app.shows("rail")).toBe(true);
  await app.press("next");
  await app.waitUntil(() => app.texts("paper").join("").includes("Belady"));
  await app.press("point-back");
  await app.waitFor("learn");
  // Among the books the settings follow, and the side bar has them elsewhere: they stay in sight.
  await app.press("tab-shelf");
  await app.waitFor("settings-part");
  await app.press("nav-0");
  await app.waitFor("flow-rail");
  expect(app.shows("settings-page") && app.shows("nav-1")).toBe(true);
  for (const [width, height] of [[820, 1180], [390, 844]] as const) {
    const other = await held(width, height);
    await other.press("tab-shelf");
    await other.waitFor("settings-part");
    expect(other.shows("nav-0")).toBe(false);
  }
});
test("软键盘出来时，做题的按钮在它上面", async () => {
  const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width: 390, height: 844, platform: "android", keyboardHeight: 300, reducedMotion: true, safeArea: { top: 40, right: 0, bottom: 24, left: 0 } });
  await app.press("tab-practice");
  await app.press("chapter-2");
  await app.press("chapter-start");
  await app.waitFor("proceed");
  const box = app.layout("proceed")!;
  expect(box.y + box.height <= 844 - 300 && box.y > 400).toBe(true);
});
test("导入和导出要等时说在等，能取消，出错时说原因和下一步", async () => {
  const app = await held(390, 844);
  await app.press("tab-shelf");
  await app.scroll("shelf", 400);
  await app.press("files-2");
  await app.scroll("shelf", -400);
  await app.press("more-os");
  await app.press("export-pdf");
  await app.waitFor("没能导出《操作系统》");
  // Tried again, and it fails again.
  await app.press("ask-yes");
  await app.wait(600);
  await app.waitFor("没能导出《操作系统》");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  await app.scroll("shelf", 400);
  await app.press("files-1");
  await app.scroll("shelf", -400);
  await pick(app, "structures");
  await app.waitUntil(() => app.texts("import").join("") === "正在导入");
  await app.waitFor("open-structures");
  expect(app.texts("import")).toEqual(["导入课程"]);
  await app.press("more-os");
  await app.press("export-pdf");
  await app.waitFor("正在导出《操作系统》");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  await app.wait(2700);
  expect(app.shows("ask-no")).toBe(false);
});
test("导入同一门课：新版直接换，同一版说不用，旧版先问，记录都留着", async () => {
  const app = await held(390, 844);
  await app.press("tab-shelf");
  const line = () => app.accessibility("open-os")?.name;
  await pick(app, "same");
  await app.waitUntil(() => !!line()?.includes("已经是这一版"));
  await pick(app, "newer");
  await app.waitUntil(() => !!line()?.includes("已更新到 1.2.0"));
  await pick(app, "older");
  await app.waitFor("把《操作系统》换成旧版？");
  expect(app.texts("ask").join("")).toContain("现在用的是 1.2.0，这个文件是 1.1.0");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  expect(line()).toBe("操作系统，正在学，3.4 页面置换");
  await pick(app, "older");
  await app.press("ask-yes");
  await app.waitUntil(() => !!line()?.includes("已换回 1.1.0"));
  // Told once.
  await app.press("tab-learn");
  await app.press("tab-shelf");
  await app.waitFor("shelf");
  expect(line()).toBe("操作系统，正在学，3.4 页面置换");
  // From the map the list comes back with the answer.
  await app.press("tab-learn");
  await app.press("book-name");
  await pick(app, "newer");
  await app.waitUntil(() => !!app.accessibility("book-os")?.name?.includes("已更新到 1.2.0"));
});
test("文件不能用时说清原因，能换文件的直接再选", async () => {
  const app = await held(390, 844);
  await app.press("tab-shelf");
  for (const [file, title, again] of [
    ["broken", "这门课程打不开", true],
    ["alien", "这不是课程文件", true],
    ["ahead", "需要更新 Lectio", false],
    ["behind", "这个文件太旧了", false],
    ["full", "设备空间不够", true],
  ] as const) {
    await pick(app, file);
    await app.waitFor(title);
    expect(app.shows("ask-yes")).toBe(again);
    await app.press(again ? "ask-yes" : "ask-no");
    await app.waitUntil(() => !app.shows("ask-no"));
    if (!again) continue;
    await app.waitFor("file-" + file);
    await app.press("panel-close");
    await app.waitUntil(() => !app.shows("file-" + file));
  }
  expect(app.shows("open-structures")).toBe(false);
});
test("系统的返回键和左上角的返回一样，在地图上才离开", async () => {
  const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width: 390, height: 844, platform: "android", reducedMotion: true });
  await enter(app, "why");
  await app.back();
  await app.waitFor("learn");
  await app.press("tab-practice");
  await app.press("chapter-2");
  await app.waitFor("chapter");
  await app.back();
  await app.waitFor("practice");
  await app.back();
  await app.waitFor("learn");
});
test("没读到末尾就往后翻，不算学完", async () => {
  const app = await held(390, 844);
  await enter(app, "fifo");
  await app.press("proceed");
  await app.waitUntil(() => app.texts("reading").join("").includes("Belady"));
  await app.press("point-back");
  await app.waitFor("learn");
  expect(app.accessibility("step-fifo")?.name).not.toContain("已完成");
});
test("小屏上看答案，讲解滚到看得见的地方", async () => {
  const app = await held(320, 480);
  await app.press("tab-practice");
  await app.press("chapter-2");
  await app.press("chapter-start");
  await app.press("give-up");
  await app.waitUntil(() => {
    const said = app.layout("reason"), room = app.layout("question-scroll")!;
    return !!said && said.y >= room.y - 1 && said.y + said.height <= room.y + room.height + 1;
  });
});
test("结果把答对的和自己说会的分开数，改口说会的算自己说的", () => {
  const f = createFlow();
  f.passChapter(2);
  const at = () => f.round()!.answers[f.round()!.index];
  // Right, wrong but known after all, and known at a glance.
  const q = f.round()!.questions[0];
  f.answer({ given: q.task.blanks!.map((x) => x.answer) });
  f.check();
  expect(at().knew).toBe(true);
  f.advance();
  f.answer({ given: ["0"] });
  f.check();
  f.know();
  f.know();
  expect(f.tally(f.round()!)).toEqual({ right: 1, claimed: 2 });
});
test("小节练习全会，一步进下一节的讲义", async () => {
  const app = await held(390, 844);
  await reach(app, "step-os-3-4-drill");
  await app.press("step-os-3-4-drill");
  await app.press("bubble-start");
  await app.waitFor("drill");
  await through(app);
  await app.waitUntil(() => app.texts("result-next")[0] === "下一节：页框分配与抖动");
  expect(app.texts("result-leave")).toEqual(["回地图"]);
  await app.press("result-next");
  await app.waitFor("paper");
  expect(app.texts("reading").join("")).toContain("页框分配与抖动");
});
test("快快点一下也看得见按下去", async () => {
  const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width: 390, height: 844, platform: "linux", reducedMotion: true, clock: {} });
  // A press here goes down and up in the same instant, as a quick tap does on a page that
  // scrolls. The clock stands still, so the look does not depend on how busy the machine is.
  const seen = async (id: string, face: string, after = async () => {}) => {
    const rest = app.viewStyle(face)!.backgroundColor;
    await app.clock!.pause();
    await app.press(id);
    expect(app.viewStyle(face)!.backgroundColor === rest).toBe(false);
    await app.clock!.runFor(1000);
    await app.clock!.resume();
    await app.waitUntil(() => app.viewStyle(face)?.backgroundColor === rest);
    await after();
  };
  const close = async () => { await app.keyboard.press("escape"); await app.wait(300); };
  await seen("step-fifo", "node-fifo", close);
  await seen("where", "where", close);
  await enter(app, "fifo");
  await app.scroll("reading", 200);
  await seen("label:下一步", "label:下一步");
});
test("学完一节回到地图，走过的那一段变蓝，只演一次", () => {
  const f = createFlow("midway");
  f.finish("why");
  expect(f.fresh()).toBe("why");
  f.fresh.set(undefined);
  // Read again, it is nothing new.
  f.finish("why");
  expect(f.fresh()).toBe(undefined);
});
test("底栏标出现在这一页", async () => {
  const app = await held(390, 844);
  const lit = () => ["learn", "practice", "shelf"].filter((x) => app.accessibility("tab-" + x)?.selected);
  // One blue ground lies under all three, and slides to where the reader is.
  await app.waitFor("here");
  expect(app.count("here")).toBe(1);
  await app.waitUntil(() => lit().join() === "learn");
  await app.press("tab-practice");
  await app.waitUntil(() => lit().join() === "practice");
});
test("恢复只换备份里的课，别的课不动，地图跟着变", () => {
  const f = createFlow();
  const [os, binary] = books;
  expect(f.recorded().map((b) => b.id)).toEqual([os.id]);
  const kept = readBack(written(f.backup())) as Backup;
  f.switchTo(binary);
  f.finish(f.steps().filter(isPoint)[0].id);
  f.clear(os);
  expect(f.recorded().map((b) => b.id)).toEqual([binary.id]);
  f.restore(kept);
  expect(f.recorded().map((b) => b.id).sort()).toEqual([binary.id, os.id].sort());
  expect(f.place(os)).not.toBe(undefined);
  expect(f.count(binary).done).toBe(1);
  f.switchTo(os);
  expect(f.next()?.id).toBe("why");
  f.restore(further(dayOf(Date.now())));
  expect(f.next()?.id).not.toBe("why");
});
test("备份文件认得出坏的、别的和更新的", () => {
  const text = written(createFlow().backup());
  expect((readBack(text) as Backup).books.length).toBe(1);
  expect(readBack(text.slice(0, -20))).toBe("broken");
  expect(readBack("")).toBe("broken");
  expect(readBack("PK\u0003")).toBe("alien");
  expect(readBack("[]")).toBe("alien");
  expect(readBack(text.replace('"format":1', '"format":2'))).toBe("ahead");
  expect(readBack(text.replace('"done":[', '"done":[3,'))).toBe("broken");
  expect(readBack(text.replace(/"memory":\{/, '"memory":0,"x":{'))).toBe("broken");
});
test("备份和恢复：结果写在按过的那一行，会换掉记录时先问，坏文件说清原因", async () => {
  const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width: 390, height: 1500, platform: "linux", reducedMotion: true });
  await app.press("tab-shelf");
  const line = (id: string) => app.accessibility(id)?.name ?? "";
  const pick = async (id: string) => {
    await app.press("restore");
    await app.waitFor("backup-" + id);
    await app.press("backup-" + id);
    await app.waitUntil(() => !app.shows("backup-" + id));
  };
  await app.press("backup");
  await app.waitUntil(() => line("backup").includes("已备份《操作系统》的记录"));
  await pick("other");
  await app.waitFor("ask-yes");
  expect(app.texts("ask").join("")).toContain("《操作系统》现在的学习记录会换成备份里的，不能撤销");
  await app.press("ask-yes");
  await app.waitUntil(() => line("restore").includes("已恢复《操作系统》、《二进制入门》的记录"));
  expect(line("open-binary")).not.toContain("还没开始");
  for (const [id, title, again] of [["broken", "这份备份打不开", true], ["alien", "这不是备份文件", true], ["ahead", "需要更新 Lectio", false]] as const) {
    await pick(id);
    await app.waitFor(title);
    expect(app.shows("ask-yes")).toBe(again);
    await app.press("ask-no");
    await app.waitUntil(() => !app.shows("ask-no"));
  }
  // Nothing there to replace: nothing to ask. The course itself has to come back by hand.
  for (const id of ["os", "binary"]) {
    await app.press("more-" + id);
    await app.press("remove");
    await app.press("ask-also");
    await app.press("ask-yes");
    await app.waitUntil(() => !app.shows("open-" + id) && !app.shows("ask-yes"));
  }
  await app.press("backup");
  await app.waitFor("还没有学习记录");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  await pick("mine");
  await app.waitUntil(() => line("restore").includes("导入《操作系统》后就能接着学"));
});
test("关于：反馈带上版本和系统，许可能点开，没有浏览器时能复制网址", async () => {
  const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width: 390, height: 1900, platform: "linux", reducedMotion: true });
  await app.press("tab-shelf");
  expect(app.accessibility("version")?.name).toMatch(/^版本，\d/);
  await app.press("feedback");
  await app.waitUntil(() => app.openedUrls().length === 1);
  const sent = decodeURIComponent(app.openedUrls()[0]);
  expect(sent).toContain("https://github.com/lihaoze123/lectio/issues/new?body=");
  expect(sent).toMatch(/Lectio \d+\.\d+\.\d+.*linux/);
  await app.press("licenses");
  await app.waitFor("license-nsh");
  await app.press("license-nsh");
  await app.waitUntil(() => app.openedUrls().length === 2);
  await app.press("licenses-all");
  await app.press("work-adler2");
  await app.waitUntil(() => app.texts("terms").join("").includes("Apache License"));
  await app.failOpenUrls("https://github.com/*");
  await app.press("panel-close");
  await app.press("panel-close");
  await app.press("license-geist");
  await app.waitFor("没能打开浏览器");
  expect(app.shows("license-geist")).toBe(false);
  await app.press("ask-yes");
  await app.waitUntil(() => app.clipboard() === "https://github.com/vercel/geist-font");
});
const launch = async (app: App, kind: string) => {
  await app.press(app.shows("settings") ? "settings" : "tab-shelf");
  await app.press("launch");
  await app.waitFor("launch-" + kind);
  await app.press("launch-" + kind);
  await app.waitFor("learn");
};
test("更新：只在设置最上面多一行，看过就没了，点了才下载，断了能接着下，装好后是新版本", async () => {
  const app = await open("../../playground/Handheld.tsx", { ...{ locale: "zh-CN", platform: "linux", reducedMotion: true }, width: 390, height: 2600 });
  await launch(app, "breaks");
  // Nothing lies over the page.
  expect(app.shows("flow-panel")).toBe(false);
  await app.press("tab-shelf");
  await app.press("update-news");
  await app.waitFor("update-load");
  expect(app.shows("update-news")).toBe(false);
  await app.press("update-load");
  await app.press("update-stop");
  expect(app.shows("update-load")).toBe(true);
  await app.press("update-load");
  // It goes on behind the closed panel.
  await app.press("note-close");
  await app.waitUntil(() => (app.accessibility("update")?.name ?? "").includes("没下载完"), { timeout: 6000 });
  await app.press("update");
  await app.press("update-on");
  await app.waitFor("update-now", { timeout: 6000 });
  expect(app.shows("update-later")).toBe(false);
  await app.press("update-now");
  await app.waitFor("learn");
  await app.press("tab-shelf");
  expect(app.accessibility("version")?.name).toBe("版本，0.2.0");
  await app.press("update");
  await app.waitUntil(() => (app.accessibility("update")?.name ?? "").includes("已是最新"));
});
test("更新：没网和已是最新时不出声，按了才说；关掉自动检查就不找；桌面能退出时再装", async () => {
  const app = await open("../../playground/Flow.tsx", { ...desktop, locale: "zh-CN", height: 2000 });
  await launch(app, "offline");
  await app.press("settings");
  expect(app.shows("update-news")).toBe(false);
  await app.press("update");
  await app.waitUntil(() => (app.accessibility("update")?.name ?? "").includes("没连上"));
  await app.press("auto-1");
  await launch(app, "found");
  // Asked for by hand it is found all the same, and says so where it was asked.
  await app.press("settings");
  expect(app.shows("update-news")).toBe(false);
  await app.press("update");
  await app.waitUntil(() => (app.accessibility("update")?.name ?? "").includes("有新版本 0.2.0"));
  expect(app.shows("update-news")).toBe(false);
  await app.press("update");
  await app.press("update-load");
  await app.waitFor("update-later", { timeout: 7000 });
  await app.press("update-later");
  await app.waitUntil(() => (app.accessibility("update")?.name ?? "").includes("退出时安装"));
});
test("更新：不能自己装的去下载页，没有浏览器时能复制网址", async () => {
  const app = await open("../../playground/Flow.tsx", { ...desktop, locale: "zh-CN", height: 2000 });
  await launch(app, "elsewhere");
  await app.press("settings");
  await app.press("update-news");
  expect(app.shows("update-load")).toBe(false);
  await app.press("update-page");
  await app.waitUntil(() => app.openedUrls().length === 1);
  await app.failOpenUrls("https://github.com/*");
  await app.press("update-page");
  await app.waitFor("update-copy");
  await app.press("update-copy");
  await app.waitUntil(() => app.clipboard() === "https://github.com/lihaoze123/lectio/releases/latest");
});
async function trouble(app: App, i: number) {
  await app.press("tab-shelf");
  await app.press("lessons-" + i);
  await app.press("tab-learn");
}
const tall = { locale: "zh-CN", width: 390, height: 2400, platform: "linux", reducedMotion: true } as const;
test("教具停住时就在它下面说，能看原因，重新开始后照常", async () => {
  const app = await open("../../playground/Handheld.tsx", tall);
  await trouble(app, 1);
  await enter(app, "fifo");
  expect(app.shows("paper-broken")).toBe(false);
  await app.press("fifo-steps-next");
  await app.waitFor("这一节的教具停住了");
  const board = app.layout("fifo-steps-next")!;
  const said = app.layout("paper-broken")!;
  expect(said.y > board.y && said.y - board.y < 160).toBe(true);
  // The text is still there.
  expect(app.texts("paper").join("")).toContain("缺页和置换是两件事");
  expect(app.shows("paper-why")).toBe(false);
  await app.press("paper-reason");
  await app.waitFor("运行时间太长，已经停下");
  await app.press("paper-restart");
  await app.waitUntil(() => !app.shows("paper-broken"));
  expect(app.shows("fifo-steps-next")).toBe(true);
});
test("打不开的讲义不算学过，照样能去下一个", async () => {
  const app = await open("../../playground/Handheld.tsx", tall);
  await trouble(app, 2);
  await enter(app, "fifo");
  await app.waitFor("这份讲义打不开");
  await app.press("paper-restart");
  await app.waitFor("这份讲义打不开");
  await app.press("proceed");
  await app.waitFor("3.4 页面置换　Belady 异常");
  await app.press("point-contents");
  await app.waitFor("near-fifo");
  expect(app.accessibility("near-fifo")?.name).toBe("先进先出 FIFO");
});
