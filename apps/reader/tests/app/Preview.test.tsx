import { expect, open, test } from "nsh/test";
import type { PreviewUpdate } from "reader-native";
import { createSession } from "../../src/learning/state";
import type { Book } from "../../src/learning/content";
import { draft, relocate } from "../../src/desktop/preview-state";

function book(): Book {
  return {
    id: "notes",
    title: "实验课",
    author: "教师",
    subtitle: "按观察记录",
    version: "1.0",
    lectures: ["begin", "observe", "record"].map((id, i) => ({
      id,
      title: "观察 " + (i + 1),
      headline: "第 " + (i + 1) + " 节的标题",
      sections: ["one", "two", "three"].map((anchor) => ({
        anchor,
        title: "小节 " + anchor,
        teaches: ["idea"],
        references: [],
        blocks: ["甲", "乙", "丙"].map((label) => ({
          kind: "text",
          markdown: "记录 " + id + anchor + label,
        })),
      })),
    })),
    concepts: [{ id: "idea", title: "观察", definition: "记录所见" }],
    questions: [],
    plans: [],
    path: [{ concept: "idea" }],
  };
}

test("前面插入新段保留原段，删节时尝试最近仍在的同级内容", () => {
  const before = book(),
    after = book();
  const main = { lecture: "observe", section: "two", offset: 100, block: 1, within: 0.3, layout: 550 };
  expect(relocate(main, before, after)).toEqual(main);
  after.lectures[1].sections[1].blocks.unshift({ kind: "text", markdown: "新增" });
  const moved = relocate(main, before, after);
  expect(moved.block).toBe(2);
  expect(moved.layout).not.toBe(main.layout);
  expect(moved.within).toBe(main.within);
  after.lectures[1].sections.splice(1, 1);
  expect(relocate(main, before, after)).toEqual({ lecture: "observe", section: "three", offset: 0 });
  after.lectures.splice(1, 1);
  expect(relocate(main, before, after)).toEqual({ lecture: "record", section: "one", offset: 0 });
});

test("试读会话只保留同书的有效位置与偏好，新书没有已读或作答", () => {
  const source = (book: Book) => ({ book, manifest: {}, assets: [] });
  const before = draft(source(book()), "a", "dark");
  const session = createSession(before.storage, [before.book]);
  session.start("record", "three");
  session.complete("record");
  before.storage.setAppearance!("light");
  const after = draft(source(book()), "b", "dark", before);
  const state = after.snapshot().state;
  expect(state.appearance).toBe("light");
  expect(state.progress.notes.main?.section).toBe("three");
  expect(state.progress.notes.read).toEqual(["record"]);
  const other = draft(source({ ...book(), id: "other" }), "c", "dark", after);
  expect(other.snapshot().state.progress.other.main?.lecture).toBe("begin");
  expect(other.snapshot().state.progress.other.read).toEqual([]);
  expect(other.snapshot().evidence).toEqual([]);
});

test("修改正文保留试答，活动改为测评时清除试答", () => {
  function exercise(record: boolean) {
    const course = book();
    course.questions.push({
      id: "measure",
      scope: "inline",
      lecture: "observe",
      anchor: "two",
      targets: ["idea"],
      prompt: "选择较大的数",
      options: ["3", "2"],
      correct: 0,
      feedback: ["正确", "较小"],
      explanation: "3 比 2 大",
      hint: "数轴向右",
    });
    course.lectures[1].sections[1].blocks.push({ kind: "activity", question: "measure", record });
    return { book: course, manifest: {}, assets: [] };
  }
  const before = draft(exercise(false), "a", "system");
  const session = createSession(before.storage, [before.book]);
  session.start("observe", "two");
  session.update(
    {},
    { activities: { measure: { id: "a".repeat(36), choice: 0, checked: true, hint: false, peek: false } } },
  );
  const source = exercise(false);
  source.book.lectures[1].headline = "正文修订";
  const after = draft(source, "b", "system", before);
  expect(after.snapshot().state.progress.notes.activities?.measure.checked).toBe(true);
  const graded = draft(exercise(true), "c", "system", after);
  expect(graded.snapshot().state.progress.notes.main?.section).toBe("two");
  expect(graded.snapshot().state.progress.notes.activities?.measure).toBe(undefined);
  expect(graded.snapshot().evidence).toEqual([]);
});

function revision(course: Book, digest: string): PreviewUpdate {
  return {
    digest,
    count: 0,
    diagnostics: [],
    package: JSON.stringify({ book: course, manifest: {}, assets: [] }),
  };
}
const fault = {
  count: 1,
  diagnostics: [{ file: "lectures/observe.md", line: 4, column: 7, code: "LINK", message: "引用缺少目标" }],
};

function launch(queue: PreviewUpdate[], width = 1120) {
  return open("../../App.tsx", {
    locale: "zh-CN",
    width,
    height: 850,
    platform: "linux",
    reducedMotion: true,
    modules: {
      "reader-native": {
        "Preview.options": { device: "desktop", theme: "light" },
        "Preview.receive": () => queue.shift() ?? null,
        "Desktop.catalog": () => {
          throw Error("不应读取真实书库");
        },
        "Desktop.persist": () => {
          throw Error("不应写入真实记录");
        },
      },
    },
  });
}

test("错误保留上版，修正后停在同节，主题和预览窗口独立", async () => {
  const queue: PreviewUpdate[] = [revision(book(), "a")];
  const app = await launch(queue);
  await app.waitFor("author-preview");
  await app.waitFor("rail-observe");
  expect(app.shows("add-book")).toBe(false);
  await app.press("rail-observe");
  await app.waitFor("第 2 节的标题");
  expect(app.accessibility("preview-theme")?.role).toBe("button");
  await app.press("preview-theme");
  await app.waitFor("浅色");
  queue.push(fault);
  await app.waitFor("preview-diagnostics");
  expect(app.texts().join("")).toContain("lectures/observe.md:4:7");
  expect(app.texts().join("")).toContain("第 2 节的标题");
  await app.press("preview-issues");
  expect(app.shows("preview-diagnostics")).toBe(false);
  await app.press("preview-issues");
  const updated = book();
  updated.lectures[1].headline = "更新后的标题";
  queue.push(revision(updated, "b"));
  await app.waitFor("更新后的标题");
  expect(app.shows("preview-diagnostics")).toBe(false);
  expect(app.shows("浅色")).toBe(true);
  await app.press("preview-device");
  expect(app.requests()).toEqual([]);
});

test("初稿有错仍可等待修复，窄窗能收展覆盖提示", async () => {
  const queue: PreviewUpdate[] = [fault];
  const app = await launch(queue, 320);
  await app.waitFor("preview-diagnostics");
  expect(app.shows("learning")).toBe(false);
  await app.setViewport(320, 640);
  queue.push({ ...revision(book(), "a"), ...fault });
  await app.waitFor("learning");
  await app.press("preview-issues");
  await app.waitFor("preview-diagnostics");
  for (const id of ["preview-device", "preview-issues", "preview-theme"])
    expect(app.layout(id)?.clipped).toBe(false);
  await app.press("preview-issues");
  expect(app.shows("preview-diagnostics")).toBe(false);
  expect(app.shows("welcome")).toBe(false);
});

test("同节文案修改保留展开推演与自查状态，改题或轨迹立即解除关联", () => {
  function notes(insert: boolean, changed: boolean) {
    const b = book();
    const blocks = b.lectures[0].sections[0].blocks;
    blocks.push({ kind: "trace", id: "a", sequence: [1, 2, changed ? 4 : 3], frames: 3, alt: "装入" });
    blocks.push({
      kind: "reflect",
      prompt: "下次如何？",
      answer: changed ? "未知" : "命中",
      criteria: ["说明"],
    });
    if (insert) blocks.unshift({ kind: "text", markdown: "插入的新段" });
    return { book: b, manifest: {}, assets: [] };
  }
  const base = draft(notes(false, false), "base", "dark");
  const s = createSession(base.storage, [base.book]);
  s.update({}, { reflections: { "begin:one:one-4": { open: true, grade: 1 } } });
  base.storage.desktop!.previewTrace = { lecture: "begin", id: "a" };
  const copy = draft(notes(true, false), "copy", "dark", base);
  expect(createSession(copy.storage, [copy.book]).immersive()).toBe(true);
  expect(copy.snapshot().state.progress.notes.reflections?.["begin:one:one-5"]).toEqual({
    open: true,
    grade: 1,
  });
  const other = draft(notes(true, true), "other", "dark", copy);
  expect(createSession(other.storage, [other.book]).immersive()).toBe(false);
  expect(other.snapshot().state.progress.notes.reflections).toEqual({});
});

test("跨节回顾随正文更新，删除深层目标只退回上一层，不写主书签", () => {
  const source = (book: Book) => ({ book, manifest: {}, assets: [] });
  const a = draft(source(book()), "v", "light");
  const reader = createSession(a.storage, [a.book]);
  reader.explore("observe", "one");
  reader.explore("record", "two");
  const b = draft(source(book()), "w", "light", a);
  const middle = createSession(b.storage, [b.book]);
  expect(middle.reviewDepth()).toBe(2);
  expect(middle.address()?.lecture).toBe("record");
  const updated = book();
  updated.lectures.pop();
  const c = draft(source(updated), "x", "light", b);
  const last = createSession(c.storage, [c.book]);
  expect(last.reviewDepth()).toBe(1);
  expect(last.address()?.lecture).toBe("observe");
  last.back();
  expect(last.address()?.lecture).toBe("begin");
  expect(c.snapshot().evidence).toEqual([]);
});
