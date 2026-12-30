import { expect, open, test } from "nsh/test";
import type { Book } from "../../src/learning/content";
import { type Part, replyLimit } from "../../src/learning/behavior";

const field = "activity-answer-part-0-input";
const submit = "activity-answer-submit";
const description = { label: "填写答案", target: "symbol", reason: "保留原文" };
const entry: Part = { ...description, kind: "text", accept: ["red flag"] };

async function launch(part: Part = entry, width = 1120) {
  const book: Book = {
    id: "notes",
    author: "教师",
    title: "符号",
    subtitle: "记录",
    version: "1.0",
    concepts: [{ id: "symbol", title: "符号", definition: "保留间距" }],
    path: [{ concept: "symbol" }],
    plans: [],
    questions: [
      {
        id: "answer",
        scope: "inline",
        targets: ["symbol"],
        prompt: "记录以下字符",
        lecture: "read",
        anchor: "note",
        explanation: "核对记录",
        hint: "区分大小写",
        parts: [part],
      },
    ],
    lectures: [
      {
        id: "read",
        title: "记录",
        headline: "记录符号",
        sections: [
          {
            anchor: "note",
            title: "示例",
            teaches: ["symbol"],
            references: [],
            blocks: [{ kind: "activity", question: "answer", record: false }],
          },
        ],
      },
    ],
  };
  const queue = [
    { digest: "a", count: 0, diagnostics: [], package: JSON.stringify({ book, manifest: {}, assets: [] }) },
  ];
  const app = await open("../../App.tsx", {
    locale: "zh-CN",
    width,
    height: 850,
    platform: "linux",
    reducedMotion: true,
    modules: {
      "reader-native": {
        "Preview.options": { device: width < 600 ? "phone" : "desktop", theme: "light" },
        "Preview.receive": () => queue.shift() ?? null,
      },
    },
  });
  await app.waitFor(field);
  return app;
}

test("粘贴超过上限的文本会保留完整草稿，删回上限后可以提交", async () => {
  const app = await launch();
  const short = app.layout(field)!;
  expect(app.accessibility(field)?.label).toBe(description.label);
  for (const raw of ["B".repeat(replyLimit - 1) + "Z", "𝟘".repeat(replyLimit - 1) + "文"]) {
    await app.paste(field, { text: raw + "x" });
    expect(app.value(field)).toBe(raw + "x");
    expect(app.shows(field + "-limit")).toBe(true);
    expect(app.enabled(submit)).toBe(false);
    await app.keyboard.press("Backspace");
    expect(app.value(field)).toBe(raw);
    expect(app.enabled(submit)).toBe(true);
    expect(app.shows(field + "-limit")).toBe(false);
    const tall = app.layout(field)!;
    expect(tall.width).toBe(short.width);
    expect(tall.height > short.height && tall.height < 850 / 3).toBe(true);
    await app.clear(field);
    expect(app.layout(field)?.height).toBe(short.height);
  }
});

test("短答案不改写首尾空白和分隔符，回车不增加换行", async () => {
  const app = await launch(entry, 320);
  const raw = "  red\t　flag  ";
  const short = app.layout(field)!;
  await app.paste(field, { text: raw });
  await app.keyboard.press("Enter");
  expect(app.value(field)).toBe(raw);
  expect(app.layout(field)?.height).toBe(short.height);
  expect(app.enabled(submit)).toBe(true);
});

test("窄屏自评保留换行和非 BMP 字符，超长段落在输入框内滚动", async () => {
  const app = await launch({ ...description, kind: "recall", reference: "原文", criteria: ["完整"] }, 320);
  const raw = " 𝟘\n汉语　 \t".repeat(1024);
  expect(Array.from(raw).length).toBe(replyLimit);
  await app.paste(field, { text: raw });
  expect(app.value(field)).toBe(raw);
  expect(app.shows(field + "-limit")).toBe(false);
  const box = app.layout(field)!;
  expect(box.height < 850 / 3 && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  await app.keyboard.press("Enter");
  expect(app.value(field)).toBe(raw + "\n");
  expect(app.shows(field + "-limit")).toBe(true);
  await app.keyboard.press("Backspace");
  expect(app.value(field)).toBe(raw);
});
