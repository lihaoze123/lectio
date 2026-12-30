import { expect, open, test } from "nsh/test";
import type { Book, Composite } from "../../src/learning/content";
import type { DisplayObject } from "../../src/learning/behavior";
import { blank, checkpoint, grade, respond, validWork } from "../../src/learning/behavior";
import { makeDrill, submit, validateDrill, validateEvidence } from "../../src/learning/drill-state";

const code: DisplayObject = {
  id: "program",
  title: "访问记录",
  kind: "code",
  entries: [
    { id: "first", text: "read(3)" },
    { id: "next", text: "write(1)" },
    { id: "again", text: "read(3)" },
  ],
};
const grid: DisplayObject = {
  id: "rights",
  title: "页表权限",
  kind: "grid",
  rows: ["页一", "页二"],
  columns: ["甲", "乙"],
  entries: [
    { id: "a", text: "可写" },
    { id: "b", text: "只读" },
    { id: "c", text: "只读" },
    { id: "d", text: "可写" },
  ],
};
function exercise(material: DisplayObject): Composite {
  const items = material.entries.map(
    (entry, i) =>
      (material.kind === "grid"
        ? "第 " +
          (Math.floor(i / 2) + 1) +
          " 行第 " +
          ((i % 2) + 1) +
          " 列（" +
          material.rows[Math.floor(i / 2)] +
          "，" +
          material.columns[i % 2] +
          "）"
        : "第 " + (i + 1) + " 行") +
      "　" +
      entry.text,
  );
  const common = { display: material, reason: "核对页号与指令。" };
  return {
    id: "read",
    lecture: "memory",
    anchor: "inspect",
    scope: "standalone",
    targets: ["modify", "visit"],
    prompt: "同一份记录，分别判断。",
    hint: "留意位置。",
    explanation: "同样的文字也能表示两次访问。",
    parts: [
      {
        ...common,
        label: "标出写操作",
        kind: "mark",
        target: "modify",
        segments: items,
        answer: material.kind === "grid" ? [0, 3] : [1],
      },
      {
        ...common,
        label: "找出重复访问",
        kind: "select",
        target: "visit",
        options: items,
        answer: [2],
        min: 1,
        max: 1,
      },
    ],
  };
}

function course(question: Composite): Book {
  return {
    id: "example",
    title: "内存",
    author: "老师",
    version: "1",
    subtitle: "跟着指令查询",
    path: [{ concept: "visit" }],
    concepts: ["visit", "modify"].map((id) => ({ id, title: id, definition: "查看一次访问" })),
    lectures: [
      {
        id: "memory",
        title: "读写",
        headline: "读一次，再读一次",
        sections: [
          {
            anchor: "inspect",
            title: "辨认访问",
            teaches: ["modify", "visit"],
            references: [],
            blocks: [{ kind: "activity", question: "read", record: false }],
          },
        ],
      },
    ],
    questions: [question],
    plans: [{ id: "inspect", title: "检查", questions: ["read"] }],
  };
}
function launch(question: Composite, platform: "linux" | "android" = "linux") {
  const queue = [
    {
      digest: "a",
      count: 0,
      diagnostics: [],
      package: JSON.stringify({ book: course(question), manifest: {}, assets: [] }),
    },
  ];
  return open("../../App.tsx", {
    locale: "zh-CN",
    width: platform === "linux" ? 1152 : 320,
    height: 1000,
    platform,
    reducedMotion: true,
    modules: {
      "reader-native": {
        "Preview.options": { device: "desktop", theme: "light" },
        "Preview.receive": () => queue.shift() ?? null,
      },
    },
  });
}

test("组合题按题和分项隔离，恢复后保持部位身份，拒绝篡改、重复提交与越界", () => {
  const q = exercise(code);
  const book = course(q);
  const first = makeDrill(book, book.plans[0], "daily");
  const work = respond(q, respond(q, blank(q), 0, [1]), 1, [0]);
  const saved = JSON.parse(JSON.stringify({ ...first, work }));
  expect(validateDrill(saved, book)).toBe(true);
  expect(validWork(q, { values: [[1], [9]], locks: [] })).toBe(false);
  const { state, event } = submit(saved);
  expect(event?.results?.map((r) => [r.target, r.correct])).toEqual([
    ["modify", true],
    ["visit", false],
  ]);
  expect(validateEvidence(event!, book)).toBe(true);
  expect(submit(state).event).toBe(undefined);
  const fake = JSON.parse(JSON.stringify(event));
  fake.question.parts[1].display.entries[2].id = "first";
  expect(validateEvidence(fake, book)).toBe(false);
  const changed = respond(q, work, 1, [2]);
  expect(work.values).toEqual([[1], [0]]);
  expect(grade(q, changed).every((r) => r.correct)).toBe(true);
  const another = makeDrill(book, book.plans[0], "free");
  expect(another.work?.values ?? [null, null]).toEqual([null, null]);
  expect(submit({ ...another, work: changed }).event).toBe(undefined);
  const step: Composite = { ...q, timing: "checkpoint" };
  const locked = checkpoint(step, respond(step, blank(step), 0, [1]))!;
  expect(respond(step, locked, 0, [0])).toEqual(locked);
  expect(respond(step, locked, 1, [2]).values).toEqual([[1], [2]]);
});

test("相同代码两次出现，箭头仅移动焦点，确认只改变当前项，重试清空", async () => {
  const app = await launch(exercise(code));
  const row = "activity-read-part-0-entry-",
    next = "activity-read-part-1-entry-";
  await app.waitFor(row + "next");
  expect(app.accessibility(row + "first")?.name).toBe("第 1 行　read(3)");
  expect(app.accessibility(row + "again")?.name).toBe("第 3 行　read(3)");
  expect(app.accessibility(row + "again")?.description).toBe("标出写操作");
  expect(app.accessibility(next + "again")?.description).toBe("找出重复访问");
  await app.press(row + "next");
  expect(app.accessibility(row + "next")?.selected).toBe(true);
  expect(app.accessibility(next + "next")?.selected).toBe(false);
  await app.keyboard.press("down");
  expect(app.accessibility(row + "again")?.selected).toBe(false);
  await app.keyboard.press("enter");
  expect(app.accessibility(row + "again")?.selected).toBe(true);
  await app.keyboard.press("space");
  expect(app.accessibility(row + "again")?.selected).toBe(false);
  await app.press(next + "first");
  await app.press("activity-read-submit");
  await app.waitFor("activity-read-part-1-result");
  expect(app.texts().join("")).toContain("正确　访问记录");
  expect(app.texts().join("")).toContain("漏选　第 3 行　read(3)");
  expect(app.texts().join("")).toContain("多选　第 1 行　read(3)");
  await app.press("activity-read-again");
  await app.waitFor(row + "next");
  expect(app.accessibility(row + "next")?.selected).toBe(false);
  expect(app.enabled("activity-read-submit")).toBe(false);
});

test("网格重排和深色下保留选中单元，按行列名而非同值区分", async () => {
  const app = await launch(exercise(grid));
  const row = "activity-read-part-0-entry-";
  await app.waitFor(row + "a");
  expect(app.layout(row + "b")!.x > app.layout(row + "a")!.x).toBe(true);
  await app.press(row + "a");
  await app.setViewport(320, 740);
  await app.setColorScheme("dark");
  await app.wait(180);
  expect(app.layout(row + "b")!.y > app.layout(row + "a")!.y).toBe(true);
  expect(app.accessibility(row + "a")?.selected).toBe(true);
  expect(app.accessibility(row + "d")?.selected).toBe(false);
  expect(app.accessibility(row + "d")?.name).toContain("页二，乙");
  await app.press(row + "d");
  await app.setViewport(1120, 1000);
  expect(app.accessibility(row + "d")?.selected).toBe(true);
  expect(app.accessibility("activity-read-part-1-entry-d")?.selected).toBe(false);
});

test("触屏按住取消和纵滑不提交，点击只改变手下的部位", async () => {
  const app = await launch(exercise(code), "android");
  const key = "activity-read-part-0-entry-next";
  await app.waitFor(key);
  expect(app.layout(key)!.height >= 48).toBe(true);
  await app.touch([{ id: 1, actions: [{ type: "down", target: key }] }]);
  await app.touch([{ id: 1, actions: [{ type: "cancel" }] }]);
  expect(app.accessibility(key)?.selected).toBe(false);
  await app.drag(key, { x: 0, y: -80 }, { hold: 0 });
  expect(app.accessibility(key)?.selected).toBe(false);
  await app.press(key);
  expect(app.accessibility(key)?.selected).toBe(true);
});

test("同一动作词表可排序、重复组装，分步锁定后保持上一项", async () => {
  const material: DisplayObject = { ...code, kind: "steps", title: "步骤词表" };
  const q = exercise(material);
  const common = {
    display: material,
    reason: "逐次检查",
    options: ["第 1 步　read(3)", "第 2 步　write(1)", "第 3 步　read(3)"],
  };
  q.parts = [
    { ...common, kind: "order", target: "visit", label: "按顺序取用", answer: [0, 1, 2] },
    { ...common, kind: "assemble", target: "modify", label: "再次取用", answer: [1, 1, 0] },
  ];
  q.timing = "checkpoint";
  const app = await launch(q);
  const first = "activity-read-part-0-entry-",
    next = "activity-read-part-1-entry-";
  await app.waitFor(first + "first");
  expect(app.shows(next + "first")).toBe(false);
  for (const id of ["first", "next", "again"]) await app.press(first + id);
  expect(app.accessibility(first + "again")?.name).toContain("第 3 位");
  await app.press("activity-read-submit");
  await app.waitFor(next + "next");
  expect(app.shows(first + "first")).toBe(false);
  expect(app.accessibility(next + "next")?.selected).toBe(false);
  await app.press(next + "next");
  await app.press(next + "next");
  expect(app.accessibility(next + "next")?.name).toContain("已使用 2 次");
  await app.press(next + "again");
  await app.press("activity-read-submit");
  await app.waitFor("activity-read-part-1-result");
  expect(app.texts().join("")).toContain("正确　步骤词表");
  expect(app.texts().join("")).toContain("需要修正　步骤词表");
  expect(app.texts().join("")).toContain("应为　第 1 步　read(3)");
});

test("引用部位的多选超限不能改变其他部位，达到下限才可提交", async () => {
  const q = exercise(code);
  const choice = q.parts[1];
  if (choice.kind !== "select") throw Error("需要选择题");
  q.parts = [{ ...choice, min: 2, max: 2, answer: [0, 2] }];
  q.targets = ["visit"];
  const app = await launch(q);
  const row = "activity-read-part-0-entry-";
  await app.waitFor(row + "first");
  await app.press(row + "first");
  expect(app.enabled("activity-read-submit")).toBe(false);
  await app.press(row + "next");
  await app.press(row + "again");
  expect(app.accessibility(row + "again")?.selected).toBe(false);
  expect(app.texts().join("")).toContain("已选满 2 项");
  await app.press(row + "next");
  await app.press(row + "again");
  expect(app.enabled("activity-read-submit")).toBe(true);
  await app.press("activity-read-submit");
  expect(app.texts().join("")).toContain("正确　访问记录");
});

test("即时选择的方向键只移动焦点，明确确认后才提交", async () => {
  const q = exercise(code);
  q.parts = [q.parts[1]];
  q.targets = ["visit"];
  q.timing = "immediate";
  const app = await launch(q);
  const row = "activity-read-part-0-entry-";
  await app.waitFor(row + "first");
  for (let i = 0; i < 36 && !app.viewStyle(row + "first")?.boxShadow?.some((shadow) => !shadow.inset); i++)
    await app.keyboard.press("tab");
  expect(app.viewStyle(row + "first")?.boxShadow?.some((shadow) => !shadow.inset)).toBe(true);
  await app.keyboard.press("end");
  expect(app.viewStyle(row + "again")?.boxShadow?.some((shadow) => !shadow.inset)).toBe(true);
  expect(app.shows("activity-read-part-0-result")).toBe(false);
  await app.keyboard.press("enter");
  await app.waitFor("activity-read-part-0-result");
  expect(app.texts().join("")).toContain("正确　访问记录");
});
