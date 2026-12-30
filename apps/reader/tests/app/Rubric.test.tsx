import { expect, open, test } from "nsh/test";
import { createSession, decode, mastery, type Storage } from "../../src/learning/state";
import { type Book, type Composite } from "../../src/learning/content";
import { replyLimit, type Reflection } from "../../src/learning/behavior";
import {
  advance,
  makeDrill,
  mistakePlan,
  submit,
  validateDrill,
  validateEvidence,
  type Evidence,
} from "../../src/learning/drill-state";
import { dailyRubric, rubricOrigin } from "../../src/learning/rubric";

const criteria = [
  "写明自己的站位",
  "这些要点暂时都没做到",
  "描述声音方位",
  "记录两次时刻",
  "写出观察时长",
  "区分观察与推断",
];
const part = { kind: "rubric" as const, target: "place", label: "逐项校对", reason: "补写遗漏。", criteria };
const q: Composite = {
  id: "map",
  lecture: "walk",
  anchor: "pier",
  scope: "standalone",
  targets: ["place"],
  prompt: "在河边听到两次钟声。怎样向朋友说明你听到的声音？",
  parts: [part],
  hint: "先想想耳朵朝哪一侧。",
  explanation: "示例改稿　我站在河边，面向东。",
};
const plan = { id: "notes", title: "观察练习", questions: ["map", "second"] };
const book: Book = {
  id: "sound",
  author: "观察组",
  title: "声音",
  version: "1",
  subtitle: "听听看",
  concepts: [{ id: "place", title: "站位", definition: "人在哪里" }],
  path: [{ concept: "place" }],
  lectures: [
    {
      id: "walk",
      title: "走一走",
      headline: "去河边",
      sections: [
        {
          anchor: "pier",
          title: "桥边",
          teaches: ["place"],
          references: [],
          blocks: [{ kind: "activity", question: "inline", record: true }],
        },
      ],
    },
  ],
  questions: [q, { ...q, id: "second" }, { ...q, id: "inline", scope: "inline" }],
  plans: [plan],
};
const paper = { id: "practice:all", title: "核对一题", questions: ["map"] };
const draft: Reflection = { text: " 旧稿　\n两声 𝟘 。", criteria: [2, 0], revealed: false };
const empty: Reflection = { text: "", criteria: [], revealed: true };
const copy = (v: Reflection) => ({ values: [{ ...v, criteria: [...v.criteria] }], locks: [] });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

function fixture(books = [book]) {
  let snapshot = "null";
  let fail = false;
  const log: Evidence[] = [];
  const storage: Storage = {
    load: () => JSON.stringify({ state: JSON.parse(snapshot), evidence: log }),
    save: (next, rows) => {
      if (fail) throw Error("学习记录写入被中断");
      log.push(...JSON.parse(rows));
      snapshot = next;
    },
  };
  const reload = () => createSession(storage, books);
  const s = reload();
  s.tab("practice");
  return {
    s,
    log,
    reload,
    interrupt: (v: boolean) => {
      fail = v;
    },
  };
}

test("日常修订另存一份，保留提示、原题和勾选顺序，多题原练习仍回到原处", () => {
  const { s, log, reload, interrupt } = fixture();
  s.startPractice(plan, "daily");
  const result = submit({ ...s.draft()!, work: copy(draft), hint: true });
  s.saveDrill(result.state, result.event);
  const original = clone(log[0]);
  s.reviseRubric(book, original.id);
  const edit = s.draft()!;
  expect(edit.id === original.session).toBe(false);
  expect(edit.questions.length).toBe(1);
  expect(edit.hint).toBe(true);
  expect(edit.work).toEqual(copy(draft));
  expect(edit.work === result.state.work).toBe(false);
  expect(
    (edit.work!.values[0] as Reflection).criteria === (result.state.work!.values[0] as Reflection).criteria,
  ).toBe(false);
  expect(log.length).toBe(1);
  expect(s.progress().footprints?.length).toBe(1);
  const v = { ...draft, text: "另存一份" };
  s.saveDrill({ ...edit, work: copy(v) });
  s.back();
  const resumed = reload();
  resumed.reviseRubric(book, original.id);
  expect(resumed.draft()!.id).toBe(edit.id);
  expect(resumed.draft()!.work).toEqual(copy(v));
  expect(resumed.progress().drafts.length).toBe(2);
  const revision = submit(resumed.draft()!);
  interrupt(true);
  resumed.saveDrill(revision.state, revision.event);
  expect(resumed.error()).toContain("尚未保存");
  expect(log.length).toBe(1);
  interrupt(false);
  resumed.retry();
  resumed.retry();
  expect(log.length).toBe(2);
  expect(log[0]).toEqual(original);
  expect(log[1].seenAnswer).toBe(true);
  expect(log[1].hint).toBe(true);
  expect(log[1].correct).toBe(false);
  expect(log[1].results?.[0].source).toBe("review");
  expect(log[1].results?.[0].possible).toBe(0);
  expect(rubricOrigin(log[1].plan)).toBe(original.id);
  expect(mistakePlan(book, log)).toBeUndefined();
  expect(mastery(book, log, "place").solid).toBe(false);
  const after = reload();
  expect(after.error()).toBe("");
  after.saveDrill(advance(after.draft()!));
  after.finish();
  expect(after.draft()?.id).toBe(original.session);
  expect(after.draft()?.answers[0].work).toEqual(original.work);
  after.saveDrill(advance(after.draft()!));
  expect(after.draft()?.questions[after.draft()!.index].id).toBe("second");
  expect(after.progress().footprints?.length).toBe(2);
  expect(reload().error()).toBe("");
});

test("两个同名题有不同稿件。只复制选中的题号，不跨教材、版本或日常与自由模式", () => {
  const other = { ...book, id: "other" };
  const { s, log, reload } = fixture([book, other]);
  s.startPractice(plan, "daily");
  for (const value of [draft, empty]) {
    const r = submit({ ...s.draft()!, work: copy(value) });
    s.saveDrill(r.state, r.event);
    s.saveDrill(advance(r.state));
  }
  s.saveDrill({ ...s.draft()!, detail: 1 });
  s.reviseRubric(book, log[0].id);
  expect(s.draft()?.summary).toBe(true);
  s.reviseRubric(book, log[1].id);
  expect(s.draft()?.questions[0].id).toBe("second");
  expect(s.draft()?.work).toEqual(copy(empty));
  s.back();
  s.reviseRubric(book, log[0].id);
  expect(s.draft()?.work).toEqual(copy(draft));
  expect(s.progress().drafts.length).toBe(3);
  s.back();
  s.open(other);
  s.tab("practice");
  s.reviseRubric(book, log[0].id);
  s.reviseRubric(other, log[0].id);
  expect(s.draft()).toBe(null);
  expect(dailyRubric({ ...book, version: "2" }, log[0])).toBe(false);
  expect(dailyRubric(book, { ...log[0], mode: "assessment" })).toBe(false);
  s.startPractice(paper, "free");
  const free = submit({ ...s.draft()!, work: copy(empty) });
  s.saveDrill(free.state);
  s.reviseRubric(other, free.state.answers[0].id);
  expect(s.draft()?.mode).toBe("free");
  expect(s.draft()?.work).toEqual(copy(empty));
  const checked = submit({ ...s.draft()!, work: copy(draft) });
  expect(checked.event).toBeUndefined();
  s.saveDrill(checked.state);
  s.saveDrill(advance(checked.state));
  s.finish();
  expect(s.draft()?.id).toBe(free.state.id);
  expect(s.progress().freeHistory?.[0].work).toEqual(copy(draft));
  expect(log.length).toBe(2);
  expect(reload().error()).toBe("");
});

test("修订草稿及作答须能追溯到同题的日常核对记录，不能用于一般题或多题组", () => {
  const { s, log } = fixture();
  s.startPractice(paper, "daily");
  const r = submit({ ...s.draft()!, work: copy(draft) });
  s.saveDrill(r.state, r.event);
  s.reviseRubric(book, log[0].id);
  const d = s.draft()!;
  const event = submit(d).event!;
  expect(validateDrill(d, book)).toBe(true);
  expect(validateDrill({ ...d, revealed: undefined }, book)).toBe(false);
  expect(validateEvidence({ ...event, seenAnswer: undefined }, book)).toBe(false);
  expect(validateEvidence({ ...event, index: 1, id: event.session + "-1" }, book)).toBe(false);
  for (const root of [
    { state: null, evidence: [event] },
    { state: null, evidence: [event, log[0]] },
    { state: null, evidence: [{ ...log[0], question: book.questions[1] }, event] },
    { state: s.state(), evidence: [] },
  ]) {
    let ok = true;
    try {
      decode(JSON.stringify(root), [book]);
    } catch {
      ok = false;
    }
    expect(ok).toBe(false);
  }
  const objective = {
    ...q,
    id: "grade",
    parts: [{ kind: "text" as const, target: "place", label: "地点", reason: "讲解", accept: ["路口"] }],
  };
  for (const questions of [["map", "second"], ["grade"], ["inline"]]) {
    let ok = true;
    try {
      makeDrill({ ...book, questions: [...book.questions, objective] }, { ...d.plan, questions }, "daily");
    } catch {
      ok = false;
    }
    expect(ok).toBe(false);
  }
});

function launch(
  mode: "daily" | "lesson" | "history" | "summary",
  platform: "linux" | "android" | "ios" = "linux",
) {
  const { s, log } = fixture();
  if (mode === "lesson") s.start("walk");
  if (mode === "daily") s.startPractice(paper, "daily");

  if (mode === "summary") {
    s.startPractice(plan, "daily");
    for (const value of [draft, { ...empty, text: "第二篇未达要求" }]) {
      const r = submit({ ...s.draft()!, work: copy(value) });
      s.saveDrill(r.state, r.event);
      s.saveDrill(advance(r.state));
    }
  }
  if (mode === "history") {
    for (let i = 0; i < 7; i++) {
      s.startPractice(paper, "daily");
      const r = submit({ ...s.draft()!, work: copy({ ...draft, text: "作品 " + i }) });
      s.saveDrill(r.state, r.event);
      s.saveDrill(advance(r.state));
      s.finish();
    }
  }
  const key = "teacher";
  const edition = {
    key,
    id: book.id,
    author: book.author,
    title: book.title,
    version: book.version,
    subtitle: "",
    lectures: 1,
    concepts: 1,
    questions: 3,
    limited: 1,
    archived: false,
  };
  const session = { state: s.state(), evidence: log };
  return {
    log,
    app: open("../../App.tsx", {
      locale: "zh-CN",
      width: 320,
      height: 568,
      platform,
      reducedMotion: true,
      modules: {
        "reader-native": {
          "Desktop.catalog": JSON.stringify({
            selected: key,
            books: [edition],
            preferences: null,
            root: "/isolated",
          }),
          "Desktop.readBook": JSON.stringify({
            package: { book, manifest: {}, assets: [] },
            preferences: null,
            revision: 0,
            session,
          }),
          "Desktop.persist": "1",
        },
      },
    }),
  };
}

test("窄窗清单显示计数、稿件入口、互斥操作、已提交稿和另存后的两份记录", async () => {
  const app = await launch("daily").app;
  const part = "drill-part-0";
  await app.waitFor(part + "-write");
  expect(app.layout(part + "-write")?.clipped).toBe(false);
  expect(app.texts(part + "-count")).toContain("已勾 0 / 6 项");
  expect(app.enabled("drill-commit")).toBe(false);
  await app.press(part + "-criterion-1");
  expect(app.accessibility(part + "-criterion-1")?.selected).toBe(true);
  expect(app.accessibility(part + "-criterion-1")?.label).toContain("要点 2");
  expect(app.accessibility(part + "-none")?.label).toContain("清空勾选");
  await app.press(part + "-none");
  expect(app.accessibility(part + "-criterion-1")?.selected).toBe(false);
  expect(app.texts(part + "-count")).toContain("都未做到，共 6 项");
  expect(app.enabled("drill-commit")).toBe(true);
  await app.press(part + "-none");
  expect(app.enabled("drill-commit")).toBe(false);
  await app.press(part + "-criterion-0");
  expect(app.texts(part + "-count")).toContain("已勾 1 / 6 项");
  await app.press(part + "-write");
  await app.paste(part + "-input", { text: draft.text });
  await app.press(part + "-checklist");
  await app.press("drill-commit");
  await app.waitFor("drill-revise");
  expect(app.texts()).toContain(draft.text);
  await app.press("drill-revise");
  expect(app.value(part + "-input")).toBe(draft.text);
  expect(app.accessibility(part + "-criterion-0")?.selected).toBe(true);
  await app.press(part + "-criterion-5");
  await app.clear(part + "-input");
  await app.paste(part + "-input", { text: "修订稿二" });
  await app.press("drill-commit");
  await app.wait(450);
  await app.press("drill-commit");
  expect(app.texts("drill-score").join("")).toContain("1 题完成对照");
  expect(app.accessibility("drill-finish")?.label).toBe("返回原练习");
  await app.press("drill-finish");
  expect(app.texts()).toContain(draft.text);
  await app.press("drill-commit");
  await app.press("drill-result-0");
  await app.press("recap-revise-0");
  expect(app.value(part + "-input")).toBe(draft.text);
  await app.press("drill-pause");
  expect(app.accessibility("rubric-history")?.label).toContain("（2）");
  expect(app.requests()).toEqual([]);
});

test("日常核对记录按稿件翻页并准确修订旧稿，再次点击恢复未完稿", async () => {
  const { app: opened, log } = launch("history");
  const app = await opened;
  await app.waitFor("rubric-history");
  await app.press("rubric-history");
  await app.press("rubric-older");
  const first = "rubric-row-" + log[0].id;
  expect(app.accessibility(first)?.label).toContain("第 1 稿");
  await app.press(first);
  expect(app.texts()).toContain("作品 0");
  await app.press("rubric-history-revise");
  expect(app.value("drill-part-0-input")).toBe("作品 0");
  await app.clear("drill-part-0-input");
  await app.paste("drill-part-0-input", { text: "改了一半" });
  await app.press("drill-pause");
  await app.press("rubric-history");
  await app.press("rubric-older");
  await app.press(first);
  expect(app.accessibility("rubric-history-revise")?.label).toBe("继续修订草稿");
  await app.press("rubric-history-revise");
  expect(app.value("drill-part-0-input")).toBe("改了一半");
});

test("随文修订复制稿件与核对状态，从空白重做分别清空，移动触控与键盘都保留入口", async () => {
  for (const platform of ["linux", "android", "ios"] as const) {
    const app = await launch("lesson", platform).app;
    const id = "activity-inline",
      part = id + "-part-0";
    await app.waitFor(part + "-criterion-0");
    await app.press(part + "-criterion-0");
    await app.press(part + "-write");
    await app.paste(part + "-input", { text: draft.text });
    await app.press(id + "-submit");
    await app.wait(500);
    await app.press(id + "-revise");
    await app.wait(120);
    expect(app.value(part + "-input")).toBe(draft.text);
    expect(app.accessibility(part + "-criterion-0")?.selected).toBe(true);
    await app.press(part + "-none");
    await app.press(id + "-submit");
    await app.wait(500);
    expect(app.texts()).toContain("本次核对　都未做到");
    await app.press(id + "-again");
    expect(app.value(part + "-input")).toBe("");
    expect(app.accessibility(part + "-criterion-0")?.selected).toBe(false);
    expect(app.enabled(id + "-submit")).toBe(false);
  }
});

test("小结中只修订第二篇，保存后仍可查看两份原稿并从空白重做两题", async () => {
  const app = await launch("summary").app;
  await app.waitFor("drill-result-1");
  await app.press("drill-result-1");
  await app.press("recap-revise-1");
  const p = "drill-part-0-";
  expect(app.value(p + "input")).toBe("第二篇未达要求");
  expect(app.accessibility(p + "none")?.label).toBe("取消都未做到的标记");
  expect(app.texts()).toContain("已标记为都未做到");
  await app.press(p + "criterion-5");
  await app.clear(p + "input");
  await app.paste(p + "input", { text: "第二篇修订稿" });
  await app.press("drill-commit");
  await app.wait(450);
  await app.press("drill-commit");
  await app.press("drill-finish");
  expect(app.texts("drill-score").join("")).toContain("2 题完成对照");
  expect(app.texts()).toContain("第二篇未达要求");
  expect(app.texts()).not.toContain("第二篇修订稿");
  await app.press("drill-result-0");
  expect(app.texts()).toContain(draft.text);
  await app.press("drill-retry");
  expect(app.texts("drill-number").join("")).toBe("1 / 2");
  expect(app.value(p + "input")).toBe("");
  expect(app.enabled("drill-commit")).toBe(false);
});

test("日常长稿超限不能交，暂停保留全部字符，改短再交和另存不丢行尾", async () => {
  const app = await launch("daily").app;
  const p = "drill-part-0-";
  const body = "𝟘".repeat(replyLimit - 3) + "\n尾 ";
  const long = body + "123456789";
  await app.waitFor(p + "write");
  await app.press(p + "none");
  await app.press(p + "write");
  await app.paste(p + "input", { text: long });
  expect(app.texts(p + "input-limit").join("")).toContain("9");
  expect(app.enabled("drill-commit")).toBe(false);
  await app.press("drill-pause");
  await app.press("practice-resume");
  expect(app.value(p + "input") === long).toBe(true);
  expect(app.accessibility(p + "none")?.label).toBe("取消都未做到的标记");
  expect(app.texts()).toContain("已标记为都未做到");
  await app.clear(p + "input");
  await app.paste(p + "input", { text: body });
  expect(app.enabled("drill-commit")).toBe(true);
  await app.press("drill-commit");
  await app.press("drill-revise");
  expect(app.value(p + "input") === body).toBe(true);
});
