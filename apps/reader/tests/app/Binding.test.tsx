import { expect, test, open } from "nsh/test";
import type { Book, Composite, TraceBlock } from "../../src/learning/content";
import { coherentTraces, captureQuestion, roots } from "../../src/learning/bindings";
import { decode, empty, createSession } from "../../src/learning/state";
import { record } from "../../src/learning/drill-state";
import { lectureTraces } from "../../src/learning/trace-state";
import { draft } from "../../src/desktop/preview-state";

const trace = (id: string): TraceBlock => ({
  kind: "trace",
  id,
  frames: 3,
  sequence: [1, 2, 3, 4, 1, 2, 5, 1],
  alt: "从空队列开始。",
});
const question = (id: string): Composite => ({
  id,
  lecture: "pair",
  anchor: "one",
  scope: "inline",
  targets: ["fifo"],
  prompt: "谁让位？",
  hint: "看队首。",
  explanation: "最早装入的页先离开。",
  capture: { kind: "fifo-victim-v1", trace: id, at: 6 },
  parts: [{ kind: "number", label: "填页号", reason: "先装入先离开。", answer: "0", target: "fifo" }],
});
const first = trace("a");
const second: TraceBlock = {
  ...trace("b"),
  sequence: [2, 1, 3, 4, 1, 2, 5, 1],
  bind: { frames: { trace: "a", field: "frames" }, step: { trace: "a", field: "step" } },
};
const control = trace("c");
const book: Book = {
  id: "linked",
  version: "1.0",
  title: "换页",
  subtitle: "实验",
  author: "作者",
  lectures: [
    {
      id: "pair",
      title: "同步推演",
      headline: "谁让位？",
      sections: [
        {
          anchor: "one",
          title: "命中",
          teaches: ["fifo"],
          references: [],
          blocks: [
            first,
            { kind: "activity", question: "a", record: true },
            second,
            { kind: "activity", question: "b", record: false },
            control,
          ],
        },
      ],
    },
  ],
  concepts: [{ id: "fifo", title: "先进先出", definition: "最早装入的页先离开。" }],
  path: [{ concept: "fifo" }],
  questions: [question("a"), question("b")],
  plans: [],
};

test("按端口寻根，链上双向读写，未声明的值独立", () => {
  const third: TraceBlock = { ...control, bind: { step: { trace: "b", field: "step" } } };
  expect(roots([third, first, second], "step").get("c")).toBe("a");
  expect(roots([third, first, second], "frames").get("c")).toBe("c");
  expect(() => roots([third, second], "step")).toThrow("推演绑定无效");
  expect(() => roots([{ ...first, bind: { step: { trace: "b", field: "step" } } }, second], "step")).toThrow(
    "推演绑定形成循环",
  );
  expect(() =>
    roots([{ ...first, bind: { step: { trace: "b", field: "frames" } } }, second], "step"),
  ).toThrow("推演绑定无效");
  const view = draft({ book, manifest: {}, assets: [] }, "one", "light");
  const session = createSession(view.storage, [book]);
  const { models } = lectureTraces(session, book.lectures[0]);
  const a = models.get("a")!;
  const b = models.get("b")!;
  const c = models.get("c")!;
  a.seek(6);
  expect(b.step()).toBe(6);
  b.capacity.set(4);
  b.comparing.set(true);
  expect(a.capacity()).toBe(4);
  expect(a.comparing()).toBe(false);
  expect(c.step()).toBe(0);
  expect(c.capacity()).toBe(3);
  b.seek(9);
  expect(a.step()).toBe(6);
  const saved = session.progress().traces!;
  expect(saved["pair:b"]).toEqual({ step: 6, frames: 4, compare: true });
  expect(saved["pair:a"]).toEqual({ step: 6, frames: 4, compare: false });
  expect(coherentTraces(book, saved)).toBe(true);
  a.scrubbing.set(true);
  a.seek(1);
  expect(b.step()).toBe(1);
  expect(session.progress().traces).toEqual(saved);
  a.seek(6);
  a.scrubbing.set(false);
  expect(session.progress().traces).toEqual(saved);
  const resumed = createSession(view.storage, [book]);
  const restored = lectureTraces(resumed, book.lectures[0]).models;
  expect(restored.get("b")?.step()).toBe(6);
  restored.get("b")!.seek(0);
  expect(restored.get("a")?.step()).toBe(0);
  expect(a.step()).toBe(6);
  expect(c.step()).toBe(0);
  expect(resumed.events()).toEqual([]);
});

test("作者调整同步范围后重新试读，第三组的进度不受影响", () => {
  const view = draft({ book, manifest: {}, assets: [] }, "one", "light");
  const session = createSession(view.storage, [book]);
  const { models } = lectureTraces(session, book.lectures[0]);
  models.get("a")!.seek(6);
  models.get("a")!.capacity.set(4);
  models.get("c")!.seek(2);
  const next: Book = JSON.parse(JSON.stringify(book));
  const b = next.lectures[0].sections[0].blocks[2] as TraceBlock;
  delete b.bind!.frames;
  const trial = draft({ book: next, manifest: {}, assets: [] }, "two", "light", view);
  const restored = lectureTraces(createSession(trial.storage, [next]), next.lectures[0]).models;
  expect(restored.get("c")!.step()).toBe(2);
  expect(restored.get("a")!.capacity()).toBe(4);
  expect(restored.get("b")!.capacity()).toBe(3);
  expect(restored.get("a")!.step()).toBe(0);
  restored.get("b")!.seek(3);
  expect(restored.get("a")!.step()).toBe(3);
  expect(models.get("a")!.step()).toBe(6);
});

test("跨过未绑定组向后引用，提示按讲义顺序编号", () => {
  const view = draft({ book, manifest: {}, assets: [] }, "one", "light");
  const session = createSession(view.storage, [book]);
  const source = book.lectures[0];
  const items = [second, control, first];
  const { labels } = lectureTraces(session, {
    ...source,
    sections: [{ ...source.sections[0], blocks: items }],
  });
  expect(labels.get("b")).toBe("第 1 组　与第 3 组同步步数和页框数");
  expect(labels.get("c")).toBe("第 2 组　独立推演");
  expect(labels.get("a")).toBe("第 3 组　与第 1 组同步步数和页框数");
});

test("题面、标准答案和证据由冻结条件复算。外部实验已变化也可重启", () => {
  const state = empty([book]);
  const p = state.progress[book.id];
  const live = { step: 7, frames: 4 as const, compare: false };
  p.traces = { "pair:a": { ...live }, "pair:b": { ...live } };
  const shot = captureQuestion(book, question("a"), 3)!;
  const other = captureQuestion(book, question("b"), 4)!;
  expect(shot.captured).toEqual({ frames: 3, queue: [4, 1, 2], next: 5 });
  expect(other.captured).toEqual({ frames: 4, queue: [2, 1, 3, 4], next: 5 });
  expect(
    captureQuestion(book, { ...question("a"), capture: { kind: "fifo-victim-v1", trace: "a", at: 4 } }, 4),
  ).toBe(undefined);
  const activity = {
    id: crypto.randomUUID(),
    peek: false,
    hint: false,
    choice: null,
    checked: true,
    work: { values: ["4"], locks: [] },
    frozen: shot,
  };
  p.activities = {
    a: activity,
    b: {
      ...activity,
      id: crypto.randomUUID(),
      checked: false,
      frozen: other,
      work: { values: ["2"], locks: [] },
    },
  };
  const event = record(shot, activity, {
    session: activity.id,
    index: 0,
    plan: "activity:a",
    book: book.id,
    version: book.version,
    mode: "assessment",
    hint: false,
    at: 12345,
  });
  const check = () => decode(JSON.stringify({ state, evidence: [event] }), [book]);
  expect(check().evidence[0].correct).toBe(true);
  expect(check().state.progress[book.id].activities?.b.work?.values).toEqual(["2"]);
  p.traces["pair:b"].step = 6;
  expect(check).toThrow("同步推演的记录相互矛盾");
  p.traces["pair:b"].step = 7;
  p.activities.b.frozen = undefined;
  expect(check).toThrow("随文作答无效");
  p.activities.b.frozen = other;
  shot.captured!.next = 9;
  expect(check).toThrow("证据不可读");
  shot.captured!.next = 5;
  shot.captured!.queue[0] = 2;
  expect(check).toThrow("证据不可读");
  shot.captured!.queue[0] = 4;
  if (shot.parts[0].kind === "number") shot.parts[0].answer = "2";
  expect(check).toThrow("证据不可读");
});

async function launch(platform: "linux" | "android") {
  const queue = [
    { count: 0, diagnostics: [], digest: "a", package: JSON.stringify({ book, manifest: {}, assets: [] }) },
  ];
  const app = await open("../../App.tsx", {
    locale: "zh-CN",
    width: platform === "linux" ? 1120 : 360,
    height: 850,
    platform,
    fontScale: platform === "linux" ? 1 : 1.35,
    reducedMotion: true,
    safeArea: platform === "android" ? { top: 24, bottom: 20, left: 0, right: 0 } : undefined,
    modules: {
      "reader-native": {
        "Preview.options": { device: "desktop", theme: platform === "linux" ? "light" : "dark" },
        "Preview.receive": () => queue.shift() ?? null,
      },
    },
  });
  await app.waitFor("experiment-a");
  return app;
}

test("先定位后开始，换页框不改题，重做原题和按新条件作答分开", async () => {
  const app = await launch("linux");
  const start = "activity-a-start";
  const input = "activity-a-part-0-input";
  expect(app.shows(input)).toBe(false);
  await app.press(start);
  expect(app.texts("fifo-step")).toEqual(["第 6 / 8 步", "第 6 / 8 步", "第 0 / 8 步"]);
  expect(app.shows(input)).toBe(false);
  await app.press("role:button[固定条件，开始测评]");
  await app.waitFor(input);
  expect(app.enabled("activity-a-submit")).toBe(false);
  await app.type(input, "4");
  await app.press("expand-b");
  await app.press("fifo-capacity-4");
  await app.press("fifo-next");
  await app.press("collapse-trace");
  await app.waitFor(input);
  expect(app.value(input)).toBe("4");
  expect(app.texts("fifo-step")).toEqual(["第 7 / 8 步", "第 7 / 8 步", "第 0 / 8 步"]);
  expect(app.texts().join("")).toContain("已固定第 1 组，第 6 步，3 个页框");
  await app.press("activity-a-submit");
  await app.waitFor("activity-a-replay");
  expect(app.texts().join("")).toContain("换出第 4 页。新队列为 1、2、5");
  await app.press("activity-a-again");
  await app.waitFor(input);
  expect(app.value(input)).toBe("");
  expect(app.texts().join("")).toContain("已固定第 1 组，第 6 步，3 个页框");
  await app.type(input, "1");
  await app.press("activity-a-submit");
  expect(app.texts().join("")).toContain("参考答案　4");
  await app.press(start);
  await app.press(start);
  expect(app.texts().join("")).toContain("已固定第 1 组，第 6 步，4 个页框");
  await app.type(input, "1");
  await app.press("activity-a-submit");
  expect(app.texts().join("")).toContain("换出第 1 页。新队列为 2、3、4、5");
  expect(app.shows("store-error")).toBe(false);
  expect(app.requests()).toEqual([]);
});

test("窄窗大字触控，第二题独立作答，取消手势恢复联动组", async () => {
  const app = await launch("android");
  await app.press("activity-b-start");
  await app.press("activity-b-start");
  expect(app.shows("activity-a-part-0-input")).toBe(false);
  await app.type("activity-b-part-0-input", "3");
  await app.press("activity-b-submit");
  expect(app.texts().join("")).toContain("换出第 3 页。新队列为 4、2、5");
  await app.press("expand-a");
  const strip = "fifo-scrub";
  const box = app.layout(strip)!;
  await app.touch([
    { id: 1, actions: [{ type: "down", target: strip, position: { x: 8, y: box.height / 2 } }] },
  ]);
  await app.touch([
    { id: 1, actions: [{ type: "move", position: { x: box.width / 3, y: box.height / 2 } }] },
  ]);
  await app.touch([{ id: 1, actions: [{ type: "cancel" }] }]);
  await app.press("collapse-trace");
  expect(app.texts("fifo-step")).toEqual(["第 6 / 8 步", "第 6 / 8 步", "第 0 / 8 步"]);
  for (const id of ["activity-a-start", "activity-b-again", "activity-b-condition"]) {
    const f = app.layout(id)!;
    expect(f.x >= 0 && f.x + f.width <= 360).toBe(true);
  }
});

test("八种视口中切换原位与独立推演，未提交的固定队列和数值保持不变", async () => {
  const app = await launch("android");
  await app.press("activity-a-start");
  await app.press("activity-a-start");
  const input = "activity-a-part-0-input";
  await app.setKeyboardHeight(240);
  await app.type(input, "4");
  await app.setKeyboardHeight(0);
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [430, 932],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1440, 900],
  ]) {
    await app.setViewport(width, height);
    expect(app.value(input)).toBe("4");
    for (const id of [input, "activity-a-condition", "activity-a-submit", "activity-b-start"]) {
      const f = app.layout(id)!;
      expect(f.width > 0 && f.x >= 0 && f.x + f.width <= width).toBe(true);
    }
    expect(app.accessibility("activity-a-submit")?.name).toBe("提交测评");
    expect(app.texts().join("")).toContain("第 3 组　独立推演");
  }
});

test("空白测评能取消重选，写入或使用提示后保留固定条件", async () => {
  const app = await launch("linux");
  const input = "activity-a-part-0-input";
  await app.press("activity-a-start");
  await app.press("activity-a-start");
  await app.waitFor(input);
  await app.press("expand-b");
  await app.press("fifo-capacity-4");
  await app.press("collapse-trace");
  await app.waitFor(input);
  await app.press("activity-a-release");
  expect(app.shows(input)).toBe(false);
  await app.press("activity-a-start");
  await app.waitFor(input);
  expect(app.texts().join("")).toContain("已固定第 1 组，第 6 步，4 个页框");
  await app.type(input, "1");
  expect(app.shows("activity-a-release")).toBe(false);
  await app.clear(input);
  await app.press("activity-a-hint");
  expect(app.shows("activity-a-release")).toBe(false);
});

test("连续定位按最近段落返回，相同来源以最后位置为准，跨重启保留", () => {
  const view = draft({ book, manifest: {}, assets: [] }, "one", "light");
  const session = createSession(view.storage, [book]);
  const point = { lecture: "pair", section: "one", layout: 320, delta: 12 };
  session.markPassage({ ...point, key: "one-0" });
  session.markPassage({ ...point, key: "one-2" });
  session.markPassage({ ...point, key: "one-2", delta: 30 });
  const restored = createSession(view.storage, [book]);
  expect(restored.passage()?.key).toBe("one-2");
  restored.back();
  expect(restored.restart()?.passage?.delta).toBe(30);
  expect(restored.passage()?.key).toBe("one-0");
  restored.back();
  expect(restored.restart()?.passage?.delta).toBe(12);
  expect(restored.passage()).toBe(undefined);
});
