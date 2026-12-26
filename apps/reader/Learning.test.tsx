import { expect, open, test } from "nsh/test";
import { catalog, search } from "./src/learning/catalog";
import { books } from "./src/learning/content.generated";
import { createSession, mastery, planFor, chapterPlan, nodeKey } from "./src/learning/state";
import { submit, advance, makeDrill, validateDrill } from "./src/learning/drill-state";

const entry = "./Learning.tsx";
const modules = {
  "reader-native": { "Learning.learningLoad": '{"state":null,"evidence":[]}', "Learning.learningSave": "" },
};
function isolated(courses = books) {
  let state = "null";
  let events: unknown[] = [];
  let fail = false;
  const storage = {
    load: () => JSON.stringify({ state: JSON.parse(state), evidence: events }),
    save: (snapshot: string, additions: string) => {
      if (fail) throw Error("离线目录暂不可写");
      state = snapshot;
      events = events.concat(JSON.parse(additions));
    },
  };
  return {
    session: () => createSession(storage, courses),
    fault: (v: boolean) => {
      fail = v;
    },
    events: () => events,
  };
}

test("回顾不更改主位置，切书恢复三视图、练习草稿与侧栏偏好", () => {
  const data = isolated();
  const s = data.session();
  s.open(books[0]);
  s.tab("map");
  s.update(
    { expanded: false },
    { node: "fifo", scroll: { map: 392, read: 0, practice: 156 }, filter: "fifo-review" },
  );
  s.start("replacement", "queue", true);
  s.update({}, { trace: { frames: 4, step: 7, compare: false } });
  s.explore("paging", "fault");
  expect(data.session().address()?.lecture).toBe("replacement");
  s.complete("paging");
  s.back();
  expect(s.address()?.lecture).toBe("replacement");
  expect(s.progress().trace!.step).toBe(7);
  expect(s.events().length).toBe(0);
  s.startPractice(books[0].plans[0], "daily");
  s.saveDrill({ ...s.draft()!, choice: 0 });
  s.back();
  s.open(books[1]);
  expect(s.progress().main).toBe(null);
  expect(s.draft()).toBe(null);
  s.start(books[1].lectures[0].id);
  s.open(books[0]);
  const recovered = data.session();
  expect(recovered.route()).toBe("practice");
  expect(recovered.draft()?.choice).toBe(0);
  expect(recovered.progress().filter).toBe("fifo-review");
  expect(recovered.state().expanded).toBe(false);
  recovered.tab("map");
  expect(recovered.progress().scroll.map).toBe(392);
  expect(recovered.progress().node).toBe("fifo");
  expect(recovered.progress().read).toEqual(["paging"]);
});

test("写入失败保留待提交快照，重试只产生一次证据，自由练习不改变结论", () => {
  const data = isolated();
  const s = data.session();
  const b = books[0];
  const p = planFor(
    b,
    b.concepts.find((c) => c.id === "fifo")!,
  )!;
  expect(p.id).toBe("fifo-review");
  s.open(b);
  s.startPractice(p, "daily");
  const { state, event } = submit({ ...s.draft()!, choice: 0 });
  data.fault(true);
  s.saveDrill(state, event);
  expect(!!s.error()).toBe(true);
  expect(s.events().length).toBe(0);
  expect(s.draft()!.answers.length).toBe(0);
  expect(s.canLeaveStore()).toBe(false);
  expect(s.positionOnly()).toBe(false);
  s.retry();
  data.fault(false);
  s.retry();
  s.retry();
  expect(data.events().length).toBe(1);
  expect(data.session().events()[0].id).toBe(event!.id);
  expect(mastery(b, s.events(), "fifo").label).toBe("需要回顾");
  expect(mastery(b, s.events(), "page-fault").label).toBe("尚未检测");
  s.back();
  s.startPractice(p, "free");
  const free = submit({ ...s.draft()!, choice: 1 });
  s.saveDrill(free.state, free.event);
  expect(data.events().length).toBe(1);
  expect(s.progress().read.length).toBe(0);
  expect(s.progress().practiced).toEqual(["fifo"]);
  expect(mastery(b, s.events(), "fifo").label).toBe("需要回顾");
});

test("窄窗地图到回顾、同一教具展开、两题小结与回到原节点", async () => {
  const app = await open(entry, { modules, width: 390, height: 844, platform: "linux", reducedMotion: true });
  const tap = async (id: string) => {
    await app.press(id);
  };
  await tap("book-0");
  await tap("tab-map");
  await tap("map-chapters");
  await tap("chapter-replacement");
  const y = app.layout("node-fifo")!.y;
  await tap("node-fifo");
  await tap("study-0");
  expect(app.shows("bottom-tabs")).toBe(false);
  await app.scroll("reading", 170);
  await tap("fifo-capacity-4");
  await tap("fifo-next");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  await tap("fault");
  await tap("study-0");
  await app.waitUntil(() => app.layout("section-fault")!.y < 300);
  await tap("back");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  expect(app.accessibility("fifo-capacity-4")?.checked).toBe("true");
  await tap("expand");
  await tap("fifo-next");
  await tap("back");
  expect(app.texts("fifo-step")).toEqual(["第 8 / 12 步"]);
  expect(app.accessibility("fifo-capacity-4")?.name).toContain("缺页 6 次");
  await app.scroll("reading", 6000);
  await tap("practice-daily");
  await tap("drill-choice-0");
  await tap("drill-commit");
  await tap("drill-review");
  await tap("back");
  expect(app.shows("drill-feedback")).toBe(true);
  await tap("drill-commit");
  await tap("drill-choice-1");
  await tap("drill-commit");
  await tap("drill-commit");
  expect(app.texts("drill-number").join("")).toBe("2 / 2");
  await app.wait(220);
  await tap("drill-commit");
  expect(app.shows("drill-feedback")).toBe(true);
  await app.wait(180);
  await tap("drill-commit");
  expect(app.texts("drill-score").join("")).toContain("2 题中答对 1 题");
  await tap("drill-finish");
  expect(app.layout("node-fifo")!.y).toBeCloseTo(y, 0);
  expect(app.accessibility("node-fifo")?.name).toContain("需要回顾");
  expect(app.accessibility("node-belady")?.name).toContain("独立答对");
  expect(app.requests()).toEqual([]);
});

test("四节连续阅读、静态替代、随文自评与跨书切换", async () => {
  const app = await open(entry, {
    modules,
    width: 1280,
    height: 800,
    platform: "linux",
    reducedMotion: true,
  });
  await app.press("to-settings");
  await app.press("experiment-1");
  await app.press("to-shelf");
  await app.press("book-0");
  await app.press("lecture-intro");
  for (const l of books[0].lectures) {
    expect(app.texts("headline").join("")).toBe(l.headline);
    await app.scroll("reading", 6000);
    if (l.id === "replacement") {
      expect(app.shows("fifo-demo")).toBe(false);
      expect(app.texts().join("")).toContain("Belady 异常");
    } else {
      await app.press("reflect");
      await app.scroll("reading", 6000);
      await app.press("reflection-1");
    }
    await app.press("read-complete");
    if (l !== books[0].lectures[3]) await app.press("next-lecture");
  }
  await app.press("return-home");
  await app.press("book-menu");
  await app.press("switch-1");
  expect(app.texts().join("")).toContain(books[1].title);
  expect(app.shows("continue")).toBe(false);
  await app.press("book-menu");
  await app.press("switch-0");
  await app.press("continue");
  expect(app.texts("headline").join("")).toBe(books[0].lectures[3].headline);
});

test("自动收栏不覆盖桌面偏好，地图浏览与主动定位区分", async () => {
  const app = await open(entry, {
    modules,
    width: 1024,
    height: 768,
    platform: "linux",
    reducedMotion: true,
  });
  await app.press("book-0");
  expect(app.shows("rail")).toBe(true);
  await app.press("nav-hide");
  await app.setViewport(390, 844);
  expect(app.shows("bottom-tabs")).toBe(true);
  await app.setViewport(1024, 768);
  expect(app.shows("rail")).toBe(false);
  await app.keyboard.press("mod+b");
  expect(app.shows("rail")).toBe(true);
  await app.keyboard.press("mod+2");
  await app.press("next-chapter");
  await app.press("node-address");
  await app.keyboard.press("escape");
  await app.press("tab-read");
  await app.press("lecture-replacement");
  await app.press("tab-map");
  expect(app.accessibility("node-address")?.selected).toBe(true);
  await app.press("tab-read");
  await app.press("continue");
  await app.press("fault");
  await app.press("to-map");
  expect(app.accessibility("node-page-fault")?.selected).toBe(true);
  await app.waitUntil(() => app.layout("node-page-fault")!.y < 500);
});

for (const platform of ["ios", "android"] as const) {
  test(platform + " 模拟触控在教具上纵滑，横拖和取消不误判", async () => {
    const app = await open(entry, { modules, width: 390, height: 844, platform, reducedMotion: true });
    await app.press("book-0");
    await app.press("lecture-replacement");
    const strip = "fifo-scrub";
    await app.scroll("reading", app.layout(strip)!.y - 410);
    const before = app.layout(strip)!;
    await app.drag(strip, { x: 0, y: -130 }, { hold: 0 });
    expect(app.layout(strip)!.y < before.y - 90).toBe(true);
    expect(app.texts("fifo-step")).toEqual(["第 6 / 12 步"]);
    const position = { x: before.width / 3, y: before.height / 2 };
    await app.touch([{ id: 1, actions: [{ type: "down", target: strip, position }] }]);
    await app.touch([
      {
        id: 1,
        actions: [
          { type: "move", position: { x: before.width * 0.75, y: position.y } },
          { type: "move", position: { x: before.width * 0.85, y: position.y } },
        ],
      },
    ]);
    expect(app.texts("fifo-step")).toEqual(["第 11 / 12 步"]);
    await app.touch([{ id: 1, actions: [{ type: "cancel" }] }]);
    expect(app.texts("fifo-step")).toEqual(["第 6 / 12 步"]);
    await app.drag(strip, { x: (3.5 * before.width) / 12, y: 10 });
    expect(app.texts("fifo-step")).toEqual(["第 10 / 12 步"]);
  });
}

test("横屏大字展开后保留队列和步进操作，换向不重置", async () => {
  const app = await open(entry, {
    modules,
    width: 390,
    height: 844,
    platform: "android",
    reducedMotion: true,
    fontScale: 1.35,
  });
  await app.press("book-0");
  await app.press("lecture-replacement");
  await app.scroll("reading", app.layout("expand")!.y - 480);
  await app.press("expand");
  await app.setViewport(844, 390);
  await app.press("fifo-capacity-4");
  await app.press("fifo-next");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 12 步"]);
  for (const id of ["fifo-queue", "fifo-result", "fifo-scrub", "fifo-next", "fifo-reset"]) {
    const f = app.layout(id)!;
    expect(f.y >= 0 && f.y + f.height <= 390 && f.x >= 0 && f.x + f.width <= 844).toBe(true);
  }
  await app.press("fifo-compare");
  await app.press("fifo-next");
  expect(app.texts("fifo-total-4").join("")).toContain("缺页 6 次");
  await app.setViewport(390, 844);
  await app.press("back");
  expect(app.texts("fifo-step")).toEqual(["第 8 / 12 步"]);
});

test("节末选题限定本节，计划与概念同名也能独立寻址", () => {
  const book = books[0];
  expect(nodeKey({ plan: "fifo" }) === nodeKey({ concept: "fifo" })).toBe(false);
  for (const lecture of book.lectures) {
    const plan = chapterPlan(book, lecture)!;
    const d = makeDrill(book, plan, "daily");
    expect(validateDrill(d, book)).toBe(true);
    expect(d.questions.every((q) => q.lecture === lecture.id)).toBe(true);
  }
});

test("暂停后更换主讲义或浏览地图，重启并做完仍能回到原来源", () => {
  const b = books[0];
  for (const via of ["map", "lesson"]) {
    const data = isolated();
    const s = data.session();
    s.open(b);
    if (via === "map") s.jump("fifo");
    else s.start("replacement", "anomaly");
    s.startPractice(b.plans[0], "daily");
    s.back();
    s.start("intro");
    s.jump("address");
    s.tab("practice");
    const next = data.session();
    next.go("drill");
    while (!next.draft()!.summary) {
      const d = next.draft()!;
      const result = submit({ ...d, choice: 1 });
      next.saveDrill(result.state, result.event);
      next.saveDrill(advance(result.state));
    }
    const done = data.session();
    expect(done.error()).toBe("");
    done.finish();
    expect(done.route()).toBe(via);
    if (via === "map") expect(done.progress().node).toBe("fifo");
    else expect(done.address()?.section).toBe("anomaly");
  }
});

test("从首页切换两本书，封面对应的目录与书签同时切换", async () => {
  const app = await open(entry, {
    modules,
    width: 390,
    height: 844,
    platform: "android",
    reducedMotion: true,
  });
  await app.press("open-paging");
  await app.press("back");
  await app.press("back");
  expect(app.texts("shelf").join("")).toContain(books[0].lectures[1].headline);
  await app.press("home-library");
  await app.press("switch-1");
  expect(app.shows("book-1")).toBe(true);
  expect(app.shows("open-paging")).toBe(false);
  await app.press("learn-now");
  expect(app.texts("headline").join("")).toBe(books[1].lectures[0].headline);
  await app.press("back");
  await app.press("back");
  await app.press("home-library");
  await app.press("switch-0");
  await app.press("learn-now");
  expect(app.texts("headline").join("")).toBe(books[0].lectures[1].headline);
});

test("节号、全角缩写和模糊描述可离线查找，空结果不会自动导航", () => {
  const index = catalog(books[0]);
  expect(search(index, "ＦＩＦＯ")[0].id).toBe("fifo");
  expect(search(index, "第 ０３ 节").map((r) => r.id)).toEqual(index.chapters[2].rows.map((r) => r.id));
  expect(search(index, "页框越多，缺页反而越多")[0].id).toBe("belady");
  expect(search(index, "fffff")).toEqual([]);
  expect(search(index, "第 4 节")[0].id).toBe("working-set");
  expect(search(index, "（ＦＩＦＯ） 第０３节")[0].id).toBe("fifo");
  expect(search(index, "FIFO ３")[0].id).toBe("fifo");
  expect(search(index, "3 FIFO")).toEqual(search(index, "FIFO 3"));
  expect(search(index, "FIFO 第4节").length).toBe(0);
  const aliases = catalog({
    ...books[0],
    concepts: books[0].concepts.map((c) =>
      c.id === "fifo" ? { ...c, title: "先进先出", aliases: ["FIFO"] } : c,
    ),
  });
  expect(search(aliases, "先进先出（FIFO）")[0].id).toBe("fifo");
  expect(search(aliases, "先进先出(FIFO)")[0].id).toBe("fifo");
});

test("手机查找、清空、按节定位和一键返回保持学习点", async () => {
  const app = await open(entry, {
    modules,
    width: 320,
    height: 640,
    fontScale: 1.35,
    platform: "android",
    safeArea: { top: 24, bottom: 20, left: 0, right: 0 },
    reducedMotion: true,
  });
  await app.press("home-search");
  await app.setKeyboardHeight(260);
  await app.type("map-search", "xyz");
  expect(app.shows("result-fifo")).toBe(false);
  const clear = app.layout("clear-bottom")!;
  expect(clear.y + clear.height <= 380).toBe(true);
  await app.press("clear-bottom");
  await app.type("map-search", "fifo");
  expect(app.layout("result-fifo")!.height >= 44).toBe(true);
  await app.setKeyboardHeight(0);
  await app.press("result-fifo");
  await app.press("study-0");
  await app.press("back");
  expect(app.shows("find-node")).toBe(false);
  await app.type("map-search", "4");
  await app.press("section-match");
  expect(app.shows("node-working-set")).toBe(true);
  await app.press("find-node");
  expect(app.accessibility("node-fifo")?.selected).toBe(true);
  expect(app.texts("visible-chapter").join("")).toContain("页面置换");
  await app.press("map-chapters");
  await app.press("index-locality");
  await app.press("panel-close");
  await app.press("find-node");
  expect(app.shows("find-node")).toBe(false);
  expect(app.requests()).toEqual([]);
});

test("键盘从首页打开查找，退出搜索后回到地图", async () => {
  const app = await open(entry, {
    modules,
    width: 1280,
    height: 800,
    platform: "linux",
    reducedMotion: true,
  });
  await app.keyboard.press("mod+k");
  await app.type("map-search", "先进先出");
  await app.keyboard.press("enter");
  expect(app.shows("concept")).toBe(true);
  await app.keyboard.press("escape");
  expect(app.accessibility("node-fifo")?.selected).toBe(true);
  await app.keyboard.press("mod+k");
  await app.keyboard.press("escape");
  expect(app.shows("map")).toBe(true);
});

test("自由练习揭晓同题答案只标记未提交的日常草稿，恢复后不算独立答对", () => {
  const data = isolated();
  const s = data.session();
  const book = books[0],
    plan = book.plans.find((p) => p.id === "fifo-review")!;
  s.startPractice(plan, "daily");
  s.back();
  s.startPractice(plan, "free");
  s.saveDrill({ ...s.draft()!, peek: true });
  s.back();
  s.startPractice(plan, "daily");
  const resumed = data.session();
  const d = resumed.draft()!;
  expect(d.revealed).toEqual([d.questions[0].id]);
  expect(resumed.events().length).toBe(0);
  const result = submit({ ...d, choice: d.questions[0].correct! });
  resumed.saveDrill(result.state, result.event);
  expect(data.session().events().length).toBe(1);
  expect(mastery(book, resumed.events(), "fifo").label).toBe("看过答案后答对");
});

test("新开的错题与专项读到同一份自由练习的揭晓状态，重启后不能晋升独立掌握", () => {
  const store = isolated();
  const s = store.session();
  const b = books[0];
  const p = b.plans.find((v) => v.id === "fifo-review")!;
  s.startPractice(p, "free");
  s.saveDrill({ ...s.draft()!, peek: true });
  s.back();
  const resumed = store.session();
  resumed.startPractice({ id: "practice:mistakes", title: "重练错题", questions: [p.questions[0]] }, "daily");
  const d = store.session().draft()!;
  expect(d.revealed).toEqual([p.questions[0]]);
  const result = submit({ ...d, choice: d.questions[0].correct! });
  expect(result.event?.seenAnswer).toBe(true);
  resumed.saveDrill(result.state, result.event);
  const records = store.session().events();
  expect(records.length).toBe(1);
  expect(mastery(b, records, "fifo").label).toBe("看过答案后答对");
});

test("自选范围和题量相同的再次进入恢复原试卷，即使题池排序不同", () => {
  const store = isolated();
  const s = store.session();
  const first = books[0].questions
    .filter((q) => q.scope === "standalone")
    .slice(0, 3)
    .map((q) => q.id);
  const plan = { id: "practice:all", title: "全书练习", questions: first.slice(0, 2) };
  s.startPractice(plan, "daily");
  const d = s.draft()!;
  s.back();
  const resumed = store.session();
  resumed.startPractice({ ...plan, questions: first.slice(1) }, "daily");
  expect(resumed.draft()!.id).toBe(d.id);
  expect(resumed.draft()!.questions).toEqual(d.questions);
  expect(resumed.progress().drafts.length).toBe(1);
});

test("离开自由练习后可以重看小结，重开不会重复记录或增加计分证据", () => {
  const data = isolated(),
    b = books[0],
    s = data.session();
  s.open(b);
  s.tab("practice");
  const p = b.plans.find((p) => p.id === "fifo-review")!;
  s.startPractice(p, "free");
  while (!s.draft()!.summary) {
    const current = s.draft()!;
    const a = submit({ ...current, choice: 0 });
    s.saveDrill(a.state);
    s.saveDrill(advance(a.state));
  }
  const summary = s.draft()!;
  s.back();
  const reopened = data.session();
  expect(reopened.progress().freeHistory?.length).toBe(1);
  reopened.reopenFree(summary.id);
  expect(reopened.draft()?.answers).toEqual(summary.answers);
  reopened.back();
  expect(data.session().progress().freeHistory?.length).toBe(1);
  expect(data.events().length).toBe(0);
});

test("临时查阅中再打开地图，先回查阅段落再回原地图位置", () => {
  const s = isolated().session();
  s.start("intro");
  const main = s.address();
  s.jump("fifo", "replacement");
  s.update({}, { scroll: { ...s.progress().scroll, map: 127 } });
  s.explore("replacement", "anomaly");
  const at = { lecture: "replacement", section: "anomaly", offset: 213 };
  s.rememberVisit(at);
  s.jump("address", "intro");
  s.back();
  expect(s.review()).toEqual(at);
  s.back();
  expect(s.route()).toBe("map");
  expect(s.progress().node).toBe("fifo");
  expect(s.progress().mapLecture).toBe("replacement");
  expect(s.progress().scroll.map).toBe(127);
  s.back();
  expect(s.route()).toBe("lesson");
  expect(s.address()).toEqual(main);
});

test("同题提示会带到暂停和未到达的日常题，检查后重启仍显示提示证据", () => {
  for (const source of ["free", "daily"] as const) {
    const data = isolated(),
      s = data.session(),
      b = books[0],
      plan = b.plans.find((p) => p.id === "fifo-review")!;
    s.startPractice(plan, "daily");
    s.back();
    const other = { id: "practice:all", title: "全书练习", questions: plan.questions.slice(0, 1) };
    s.startPractice(other, source);
    s.saveDrill({ ...s.draft()!, hint: true });
    s.back();
    const resumed = data.session();
    expect(resumed.error()).toBe("");
    resumed.startPractice(plan, "daily");
    const d = resumed.draft()!;
    expect(d.hint).toBe(true);
    const r = submit({ ...d, choice: d.questions[0].correct! });
    resumed.saveDrill(r.state, r.event);
    const again = data.session();
    expect(again.error()).toBe("");
    expect(again.events().length).toBe(1);
    expect(mastery(b, again.events(), "fifo").label).toBe("借助提示答对");
  }
});

test("随文查看同一题答案同步给暂停的日常练习，重置讲中活动不撤销已发生的查看", () => {
  const data = isolated(),
    s = data.session(),
    b = books[0],
    plan = b.plans.find((p) => p.id === "fifo-review")!;
  s.startPractice(plan, "daily");
  const q = s.draft()!.questions[0];
  s.back();
  s.update(
    {},
    {
      activities: {
        [q.id]: { id: crypto.randomUUID(), choice: null, hint: false, peek: true, checked: false },
      },
    },
  );
  s.update({}, { activities: {} });
  const again = data.session();
  again.startPractice(plan, "daily");
  const r = submit({ ...again.draft()!, choice: q.correct! });
  expect(r.event?.seenAnswer).toBe(true);
  expect(again.events().length).toBe(0);
});

test("查看历史先折叠与当前测评重合的答案，明确展开后跨进程保留且不复制原证据", () => {
  const data = isolated(),
    b = books[0],
    s = data.session(),
    plan = b.plans.find((v) => v.id === "fifo-review")!;
  s.startPractice({ id: "practice:all", title: "全书练习", questions: [plan.questions[0]] }, "daily");
  const question = s.draft()!.questions[0];
  const answered = submit({ ...s.draft()!, choice: question.correct! });
  s.saveDrill(answered.state, answered.event);
  const old = s.events()[0];
  expect(!!s.affectedBy(old)).toBe(false);
  s.saveDrill(advance(answered.state));
  s.finish();
  expect(s.progress().drafts.length).toBe(0);
  s.startPractice({ id: "practice:all", title: "全书练习", questions: [question.id] }, "daily");
  const paused = s.draft()!;
  s.back();
  const again = data.session();
  expect(!!again.affectedBy(old)).toBe(true);
  expect(again.progress().drafts[0].drill.revealed).toBe(undefined);
  expect(again.affectedBy({ ...old, version: "other" })).toBe(undefined);
  data.fault(true);
  again.showAnswer(old);
  expect(!!again.affectedBy(old)).toBe(true);
  data.fault(false);
  again.retry();
  expect(again.affectedBy(old)).toBe(undefined);
  const stored = data.session();
  expect(stored.error()).toBe("");
  expect(stored.events().length).toBe(1);
  stored.startPractice(paused.plan, paused.mode);
  const next = submit({ ...stored.draft()!, choice: question.correct! });
  expect(next.event?.seenAnswer).toBe(true);
});

test("答对另一道同概念题仍可找回错题，关掉日常小结重启可重练再独立订正", () => {
  const data = isolated(),
    b = books[0],
    s = data.session();
  s.open(b);
  s.tab("practice");
  const plan = b.plans.find((p) => p.id === "fifo-review")!;
  s.startPractice(plan, "daily");
  while (!s.draft()!.summary) {
    const d = s.draft()!,
      q = d.questions[d.index];
    if (q.parts) throw Error("选择题");
    const a = submit({ ...d, choice: d.index === 0 ? (q.correct + 1) % q.options.length : q.correct });
    s.saveDrill(a.state, a.event);
    s.saveDrill(advance(a.state));
  }
  const id = s.draft()!.id;
  s.finish();
  const second = data.session();
  expect(second.latestDaily()?.id).toBe(id);
  second.reopenDaily();
  expect(second.draft()?.id).toBe(id);
  const q = second.draft()!.questions[0];
  if (q.parts) throw Error("选择题");
  const redo = makeDrill(b, { id: "retry:original", title: "重做", questions: [q.id] }, "free");
  second.saveDrill(redo);
  const correct = submit({ ...redo, choice: q.correct });
  second.saveDrill(correct.state);
  second.saveDrill(advance(correct.state));
  expect(second.corrections()?.questions).toEqual([q.id]);
  expect(second.events().length).toBe(plan.questions.length);
  second.correctMistakes();
  expect(second.draft()?.mode).toBe("daily");
  expect(second.draft()?.revealed).toBe(undefined);
  expect(second.progress().freeHistory?.[0].id).toBe(redo.id);
  const third = data.session();
  expect(third.draft()?.questions[0].id).toBe(q.id);
  expect(third.latestDaily()?.id).toBe(id);
  const ok = submit({ ...third.draft()!, choice: q.correct });
  third.saveDrill(ok.state, ok.event);
  third.saveDrill(advance(ok.state));
  third.finish();
  expect(data.session().latestDaily()?.id === id).toBe(false);
  expect(data.events().length).toBe(plan.questions.length + 1);
});

test("数值加名称与地点加名称按同一讲解取交集，不能跨节拼错", () => {
  const b = books[0];
  const chapters = Array.from({ length: 120 }, (_, i) => ({
    ...b.lectures[0],
    id: "n" + i,
    title: "第" + (i + 1) + "号样点的水位调查",
    headline: "读数 " + (8100 + i),
    sections: [{ ...b.lectures[0].sections[0], title: "测量最高水位", teaches: ["high" + i, "mean"] }],
  }));
  const values = chapters.map((_, i) => ({
    id: "high" + i,
    title: "第" + (i + 1) + "号样点的最高水位",
    definition: "分析最高水位的变化",
  }));
  const index = catalog({
    ...b,
    lectures: chapters,
    concepts: [...values, { id: "mean", title: "算术平均值", definition: "取均值" }],
    path: [...values.map((c) => ({ concept: c.id })), { concept: "mean" }],
  });
  for (const query of [
    "119最高水位",
    "第119号样点最高水位",
    "119号样点最高水位",
    "第１１９号样点的最高水位",
  ]) {
    expect(search(index, query).map((r) => r.id)).toEqual(["high118"]);
  }
  expect(search(index, "第121号样点的最高水位")).toEqual([]);
  expect(search(index, "第1号样点最高水位").map((r) => r.id)).toEqual(["high0"]);
  expect(search(index, "第119号样点 最高水位").map((r) => r.id)).toEqual(["high118"]);
  expect(search(index, "第119号样点 算术平均值")[0].number).toBe(119);
  expect(search(index, "算术平均值 119")[0].number).toBe(119);
  expect(search(index, "最高水位 8205")[0].number).toBe(106);
  expect(search(index, "8205 最高水位")[0].number).toBe(106);
  expect(search(index, "第119号样点 第118号样点 算术平均值")).toEqual([]);
  expect(search(index, "119 最高水位")[0].id).toBe("high118");
});

test("固定随文题首次打开前，自由练习就告知提示和核对的影响，查看说明不记帮助", () => {
  const book = JSON.parse(JSON.stringify(books[0])) as (typeof books)[number];
  const plan = book.plans.find((v) => v.id === "fifo-review")!;
  const q = book.questions.find((v) => v.id === plan.questions[0])!;
  const lesson = book.lectures.find((l) => l.id === q.lecture)!;
  lesson.sections[0].blocks.push({ kind: "activity", question: q.id, record: true });
  const data = isolated([book]);
  const s = data.session();
  s.startPractice(plan, "free");
  const draft = s.draft()!;
  expect(s.exposureNote(q, draft.id)).toContain("随文测评不再算独立作答");
  expect(s.progress().activities?.[q.id]).toBe(undefined);
  expect(s.events().length).toBe(0);
  s.saveDrill({ ...draft, hint: true });
  expect(s.progress().activities?.[q.id]?.outsideHint).toBe(true);
  expect(s.events().length).toBe(0);
});
