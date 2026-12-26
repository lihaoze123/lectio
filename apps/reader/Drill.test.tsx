import { expect, open, test } from "nsh/test";
import { books } from "./src/learning/content.generated";
import {
  advance,
  viewed,
  makeDrill,
  mistakePlan,
  practiceScope,
  submit,
  validateDrill,
  validateEvidence,
} from "./src/learning/drill-state";

const book = books[0];
const fixed = book.plans.find((p) => p.id === "fifo-review")!;
const adaptive = book.plans.find((p) => p.id === "vm-review")!;
const entry = "./Learning.tsx";
const modules = {
  "reader-native": {
    "Learning.learningLoad": '{"state":null,"evidence":[]}',
    "Learning.learningSave": "",
  },
};

test("提交时固定题目和所用辅助，恢复后不重复提交，拒绝伪造的判定和草稿", () => {
  const first = makeDrill(book, fixed, "daily");
  expect(submit(first).event).toBe(undefined);
  expect(advance(first)).toBe(first);
  const { state, event } = submit({ ...first, choice: 0, hint: true });
  expect(event?.correct).toBe(false);
  expect(event?.hint).toBe(true);
  expect(event?.question).toEqual(book.questions.find((q) => q.id === fixed.questions[0]));
  expect(event!.question === book.questions[0]).toBe(false);
  expect(validateEvidence(JSON.parse(JSON.stringify(event)), book)).toBe(true);
  expect(validateEvidence({ ...event, correct: true }, book)).toBe(false);
  expect(validateEvidence({ ...event, mode: "free" }, book)).toBe(false);
  expect(validateEvidence(event, books[1])).toBe(false);
  const resumed = JSON.parse(JSON.stringify(state));
  expect(validateDrill(resumed, book)).toBe(true);
  expect(submit(resumed).event).toBe(undefined);
  expect(advance(resumed).questions.map((q) => q.id)).toEqual(fixed.questions);
  expect(validateDrill({ ...state, summary: true }, book)).toBe(false);
  expect(validateDrill({ ...state, peek: true }, book)).toBe(false);
  expect(validateDrill({ ...state, choice: 1 }, book)).toBe(false);
  expect(validateDrill({ ...state, index: -1 }, book)).toBe(false);
  resumed.questions[0].correct = 0;
  expect(validateDrill(resumed, book)).toBe(false);
  expect(validateDrill(state, book)).toBe(true);
  expect(validateDrill({ ...state, plan: { ...fixed, questions: ["fifo-current"] } }, book)).toBe(false);
});

test("综合练习只替换末题，保持原题量、前序和已呈现的题目", () => {
  for (const mode of ["daily", "free"] as const) {
    for (const choice of [0, 1]) {
      let drill = makeDrill(book, adaptive, mode);
      for (let i = 0; i < adaptive.questions.length; i++) {
        const expected =
          i === adaptive.questions.length - 1 && mode === "daily" && choice === 0
            ? adaptive.review!.variant
            : adaptive.questions[i];
        expect(drill.questions[i].id).toBe(expected);
        const result = submit({ ...drill, choice });
        expect(!!result.event).toBe(mode === "daily");
        if (result.event) expect(validateEvidence(result.event, book)).toBe(true);
        expect(validateDrill(result.state, book)).toBe(true);
        drill = advance(result.state);
        expect(validateDrill(drill, book)).toBe(true);
      }
      expect(drill.answers.length).toBe(adaptive.questions.length);
      expect(drill.summary).toBe(true);
    }
  }
});

test("错题重练区分教材，自由练习不更新日常记录", () => {
  const wrong = submit({ ...makeDrill(book, fixed, "daily"), choice: 2 }).event!;
  expect(mistakePlan(books[1], [wrong])).toBe(undefined);
  const plan = mistakePlan(book, [wrong])!;
  expect(plan.questions).toEqual([fixed.questions[0]]);
  expect(submit({ ...makeDrill(book, plan, "free"), peek: true, choice: 1 }).event).toBe(undefined);
  const corrected = submit({ ...makeDrill(book, plan, "daily"), choice: 1 }).event!;
  expect(validateEvidence(corrected, book)).toBe(true);
  expect(mistakePlan(book, [wrong, corrected])).toBe(undefined);
  for (const help of [{ hint: true }, { seenAnswer: true as const }]) {
    const evidence = [wrong, { ...corrected, ...help }];
    expect(mistakePlan(book, evidence)?.questions).toEqual([wrong.question.id]);
    const scope = practiceScope(book, evidence);
    const plans = [scope.all, ...scope.chapters, ...scope.topics];
    for (const p of plans.filter((item) => item.questions.includes(wrong.question.id)))
      expect(p.questions[0]).toBe(wrong.question.id);
    expect(practiceScope(book, [...evidence, corrected]).all.questions[0] === wrong.question.id).toBe(false);
  }
});

test("桌面选择、回顾、恢复、小结与自由重练", async () => {
  const app = await open(entry, { modules, width: 1280, height: 800, platform: "linux" });
  await app.press("book-0");
  await app.press("tab-practice");
  await app.press("practice-filter-1");
  await app.press("practice-daily");
  expect(app.enabled("drill-commit")).toBe(false);
  expect(app.shows("drill-peek")).toBe(false);
  await app.press("drill-hint");
  expect(app.shows("drill-clue")).toBe(true);
  await app.press("drill-choice-0");
  await app.press("drill-pause");
  await app.press("practice-resume");
  expect(app.accessibility("drill-choice-0")?.checked).toBe("true");
  await app.press("drill-commit");
  expect(app.shows("drill-choice-0-animated")).toBe(true);
  expect(app.shows("drill-choice-1-static")).toBe(true);
  expect(app.enabled("drill-choice-1")).toBe(false);
  await app.press("drill-why");
  expect(app.shows("drill-explanation")).toBe(true);
  await app.press("drill-review");
  await app.press("back");
  expect(app.shows("drill-choice-0-static")).toBe(true);
  expect(app.shows("drill-feedback")).toBe(true);
  await app.press("drill-commit");
  expect(app.accessibility("drill-prompt")?.name).toBe(
    book.questions.find((q) => q.id === fixed.questions[1])!.prompt,
  );
  await app.press("drill-choice-1");
  await app.press("drill-commit");
  await app.press("drill-commit");
  expect(app.shows("drill-feedback")).toBe(true);
  await app.wait(380);
  await app.press("drill-commit");
  expect(app.texts("drill-score").join("")).toContain("2 题中答对 1 题");
  await app.press("drill-suggestion");
  await app.press("back");
  await app.press("drill-result-0");
  expect(app.shows("drill-detail-0")).toBe(true);
  await app.press("drill-retry");
  expect(app.texts("drill-number").join("")).toBe("1 / 1");
  await app.press("drill-peek");
  expect(app.shows("drill-answer")).toBe(true);
  await app.press("drill-choice-1");
  await app.press("drill-commit");
  await app.press("drill-commit");
  expect(app.shows("drill-feedback")).toBe(true);
  await app.wait(380);
  await app.press("drill-commit");
  await app.press("drill-finish");
  expect(app.shows("drill-detail-0")).toBe(true);
  expect(app.texts("drill-score").join("")).toContain("2 题中答对 1 题");
  await app.press("drill-finish");
  expect(app.shows("practice-filter-2")).toBe(true);
});

test("窄屏大字、减少动态与模拟键盘仍可稳定提交与返回", async () => {
  const app = await open(entry, {
    modules,
    width: 320,
    height: 640,
    platform: "android",
    fontScale: 1.35,
    reducedMotion: true,
    colorScheme: "dark",
    safeArea: { top: 24, bottom: 20, left: 0, right: 0 },
  });
  await app.press("book-0");
  await app.press("tab-practice");
  await app.press("practice-free");
  expect(app.layout("drill-commit")!.height >= 48).toBe(true);
  expect(app.layout("drill-commit")!.y + app.layout("drill-commit")!.height <= 620).toBe(true);
  await app.press("drill-choice-2");
  await app.setKeyboardHeight(280);
  const position = app.layout("drill-commit")!;
  expect(position.y + position.height <= 360).toBe(true);
  await app.press("drill-commit");
  expect(app.layout("drill-commit")).toEqual(position);
  expect(app.shows("drill-choice-2-static")).toBe(true);
  await app.setKeyboardHeight(0);
  await app.setViewport(844, 390);
  expect(app.shows("drill-feedback")).toBe(true);
  await app.press("drill-commit");
  expect(app.texts("drill-number").join("")).toBe("1 / 4");
  await app.wait(220);
  await app.press("drill-commit");
  expect(app.texts("drill-number").join("")).toBe("1 / 4");
  await app.wait(180);
  await app.press("drill-commit");
  expect(app.texts("drill-number").join("")).toBe("2 / 4");
});

test("键盘可独立完成一组，错误反馈与小结不依赖颜色", async () => {
  const app = await open(entry, { modules, width: 1024, height: 768, platform: "linux" });
  await app.press("book-0");
  await app.keyboard.press("mod+3");
  await app.press("practice-filter-1");
  await app.press("role:button[日常练习]");
  await app.keyboard.press("down");
  expect(app.accessibility("drill-choice-0")?.checked).toBe("true");
  await app.keyboard.press("enter");
  expect(app.accessibility("drill-reason")?.name).toContain("回答错误");
  await app.keyboard.press("enter");

  await app.keyboard.press("up");
  expect(app.accessibility("drill-choice-1")?.checked).toBe("true");
  await app.keyboard.press("enter");
  expect(app.accessibility("drill-reason")?.name).toContain("答对");
  await app.keyboard.press("enter");

  expect(app.shows("drill-summary")).toBe(true);
  await app.keyboard.press("enter");
  expect(app.shows("practice-home")).toBe(true);
});

test("只有自由练习已看答案时能跳过，不能伪造日常答题或记作答错", () => {
  const free = makeDrill(book, fixed, "free");
  expect(viewed(free)).toBe(free);
  const copy = viewed({ ...free, peek: true });
  expect(copy.index).toBe(1);
  expect(copy.answers[0].choice).toBe(null);
  expect(validateDrill(copy, book)).toBe(true);
  expect(validateDrill({ ...copy, mode: "daily" }, book)).toBe(false);
  expect(viewed({ ...makeDrill(book, fixed, "daily"), peek: true }).answers.length).toBe(0);
  const end = viewed({ ...copy, peek: true });
  expect(validateDrill(end, book)).toBe(true);
  expect(end.summary).toBe(true);
});

test("暂停两种模式后没有重复入口，恢复未提交的选择、提示与看过的答案", async () => {
  const app = await open(entry, { modules, width: 390, height: 844, platform: "ios", reducedMotion: true });
  for (const id of [
    "home-practice",
    "practice-filter-1",
    "practice-daily",
    "drill-hint",
    "drill-choice-2",
    "drill-pause",
  ])
    await app.press(id);
  expect(app.shows("practice-daily")).toBe(false);
  await app.press("practice-free");
  await app.press("drill-peek");
  await app.press("drill-pause");
  await app.press("practice-resume-1");
  expect(app.shows("drill-clue")).toBe(true);
  expect(app.accessibility("drill-choice-2")?.checked).toBe("true");
  await app.press("drill-pause");
  await app.press("practice-resume-1");
  expect(app.shows("drill-answer")).toBe(true);
  await app.press("drill-commit");
  await app.press("drill-peek");
  await app.press("drill-commit");
  expect(app.texts("drill-score").join("")).toContain("未作答");
  expect(app.texts("drill-score").join("")).not.toContain("答对 0 题");
});
