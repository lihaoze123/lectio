import { numericContext, numericConversion, textDifference } from "../../src/learning/behavior";
import { expect, test } from "nsh/test";
import type { Book, Composite, Plan, Question } from "../../src/learning/content";
import {
  blank,
  freezeQuestion,
  gradePart,
  numericIssue,
  display,
  respond,
  units,
  validReply,
  type Part,
  type Reply,
} from "../../src/learning/behavior";
import {
  canSubmit,
  viewed,
  answered,
  withExposure,
  sharedHelp,
  inlineExposure,
  activeHelpSource,
  practiceScope,
  takeQuestions,
  mistakePlan,
  advance,
  makeDrill,
  selectExam,
  storeDraft,
  submit,
  handIn,
  lastExam,
  transferItems,
  validateDrill,
  validateEvidence,
  type Evidence,
} from "../../src/learning/drill-state";
import { decode, mastery } from "../../src/learning/state";

const common = { reason: "结合题目所给条件核对。", target: "fifo", label: "判断" };
const parts: Part[] = [
  { ...common, kind: "select", options: ["装入", "命中", "置换"], min: 1, max: 3, answer: [2, 0] },
  { ...common, kind: "text", accept: ["Straße"], foldCase: true },
  { ...common, kind: "number", answer: "0.1", tolerance: "0.7" },
  { ...common, kind: "adjust", min: 1, max: 201, step: 2, answer: 3 },
  { ...common, kind: "order", options: ["3", "2", "1"], answer: [2, 1, 0] },
  { ...common, kind: "match", left: ["装入", "换出"], right: ["首", "尾"], answer: [1, 0] },
  { ...common, kind: "assemble", options: ["1", "2", "3"], answer: [0, 1, 0, 2] },
  {
    ...common,
    target: "fault",
    kind: "sequence",
    sequence: [1, 2, 1, 3],
    frames: 3,
    grader: "fifo-faults-v1",
  },
];
const mixed: Composite = {
  id: "multi",
  prompt: "重建队列",
  targets: ["fifo", "fault"],
  lecture: "intro",
  anchor: "first",
  explanation: "先装入的页面先离开。",
  scope: "standalone",
  hint: "注意命中。",
  parts,
};
const split: Composite = {
  ...mixed,
  id: "split",
  prompt: "分解页号、偏移",
  generator: { kind: "page-split-v1", pageSize: 4096 },
  parts: ["fifo", "fault"].map((target) => ({ ...common, kind: "number", target, answer: "0" })),
};
const plan: Plan = { id: "annual", title: "年末考查", mode: "exam", questions: ["multi", "split"] };
const book: Book = {
  id: "example",
  title: "分项",
  subtitle: "练习",
  version: "0.1.1",
  author: "教材组",
  lectures: [],
  concepts: [
    { id: "fifo", title: "队列", definition: "先进先出" },
    { id: "fault", title: "缺页", definition: "页面尚未就绪" },
  ],
  questions: [mixed, split],
  plans: [plan],
  path: [],
};
const values: Reply[] = [[0, 2], "STRASSE", "0.8", 3, [2, 1, 0], [1, 0], [0, 1, 0, 2], [0, 1, 3]];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
function accepts(events: Evidence[]) {
  try {
    return decode(JSON.stringify({ state: null, evidence: events }), [book]).evidence.length;
  } catch {
    return -1;
  }
}

test("十进制按百万分之一比较，边界包含，大小写采用无区域小写", () => {
  expect(gradePart(parts[2], "0.8", 2).correct).toBe(true);
  expect(gradePart(parts[2], "-0.600001", 2).correct).toBe(false);
  expect(gradePart(parts[2], "０．８", 2).correct).toBe(true);
  expect(gradePart(parts[1], "STRASSE", 1).correct).toBe(false);
  expect(gradePart(parts[1], "  STRAẞE  ", 1).correct).toBe(true);
  const greek: Part = { ...common, kind: "text", foldCase: true, accept: ["οσ"] };
  expect(gradePart(greek, "ΟΣ", 0).correct).toBe(false);
  expect(units("0xFf", 16)).toBe(255000000);
  expect(units("1000000000", 2)).toBe(512000000);
  expect(units((999999999).toString(2), 2)).toBe(999999999000000);
  expect(units("1".repeat(30), 2)).toBe(undefined);
  expect(units("0.1000001")).toBe(undefined);
  expect(units("999999999.999999")).toBe(999999999999999);
  expect(validReply(parts[0], [1, 1])).toBe(false);
  expect(validReply(parts[4], [1, 1, 2])).toBe(false);
  expect(validReply(parts[3], 2)).toBe(false);
});

test("真实考试的 7 个同目标分项对 6 项，目标失败，另一目标独立通过。交卷完整且不可重复", () => {
  const start = makeDrill(book, plan, "exam");
  const pending = storeDraft({ ...start, work: { values, locks: [] } });
  expect(canSubmit(pending)).toBe(true);
  expect(submit(pending).event).toBe(undefined);
  expect(handIn(pending).events).toEqual([]);
  expect(selectExam(pending, 0, "confirm").exam?.stage).toBe("answer");
  const last = clone(selectExam(pending, 1));
  expect(validateDrill(last, book)).toBe(true);
  const q = last.questions[1] as Composite;
  const recovered = clone(
    storeDraft({
      ...last,
      work: { values: q.parts.map((p) => (p.kind === "number" ? p.answer : null)), locks: [] },
    }),
  );
  const review = selectExam(recovered, 0, "review");
  expect(review.work?.values).toEqual(values);
  const confirmed = selectExam(review, 0, "confirm");
  expect(validateDrill(clone(confirmed), book)).toBe(true);
  const result = handIn(confirmed),
    events = result.events;
  expect(events.length).toBe(2);
  expect(events.every((e) => validateEvidence(e, book))).toBe(true);
  expect(validateDrill(clone(result.state), book)).toBe(true);
  expect(events[0].results!.map((r) => r.correct)).toEqual([true, false, true, true, true, true, true, true]);
  expect(events[0].correct).toBe(false);
  expect(events[1].correct).toBe(true);
  expect(mastery(book, [events[0]], "fifo").label).toBe("需要回顾");
  expect(mastery(book, [events[0]], "fault").label).toBe("独立答对");
  expect(accepts(events)).toBe(2);
  expect(accepts([...events, ...events])).toBe(2);
  expect(accepts([events[0]])).toBe(-1);
  expect(accepts([events[0], { ...events[1], at: events[1].at + 1 }])).toBe(-1);
  expect(handIn(result.state).events).toEqual([]);
  const reopened = lastExam(book, plan, clone(result.events).reverse())!;
  expect(reopened.id).toBe(result.state.id);
  expect(reopened.summary).toBe(true);
  expect(reopened.questions).toEqual(result.state.questions);
  expect(validateDrill(clone(reopened), book)).toBe(true);
  expect(handIn(reopened).events).toEqual([]);
  expect(lastExam(book, plan, result.events.slice(1))).toBe(undefined);
  expect(lastExam(book, plan, [result.events[0], result.events[0]])).toBe(undefined);
  const tampered = clone(events[0]);
  tampered.results![0].earned = 0;
  expect(validateEvidence(tampered, book)).toBe(false);
});

test("参数随实例冻结，检查点不能回改，最后一步才计一次；自由练习没有证据", () => {
  const raw: Composite = { ...split, timing: "checkpoint" };
  const p = { id: "local", title: "局部练习", questions: ["split"] };
  const b = { ...book, plans: [p], questions: [raw] };
  const q = freezeQuestion(raw, 0) as Composite;
  expect(q.instance?.address).toBe(30941);
  expect(raw.instance).toBe(undefined);
  for (const mode of ["daily", "free"] as const) {
    const d = { ...makeDrill(b, p, mode), questions: [q] };
    expect(canSubmit(d)).toBe(false);
    const start = respond(q, blank(q), 0, "7");
    const step = submit({ ...d, work: start });
    expect(step.event).toBe(undefined);
    expect(step.state.answers.length).toBe(0);
    expect(step.state.work!.locks.length).toBe(1);
    const skipped = viewed({ ...step.state, peek: true });
    if (mode === "free") {
      expect(skipped.summary).toBe(true);
      expect(answered(skipped.answers[0])).toBe(false);
      expect(skipped.answers[0].skippedWork).toEqual(step.state.work);
      expect(validateDrill(clone(skipped), b)).toBe(true);
      expect(validateDrill({ ...skipped, mode: "daily" }, b)).toBe(false);
    } else expect(skipped.answers.length).toBe(0);
    const saved = clone(step.state);
    expect(validateDrill(saved, b)).toBe(true);
    expect(respond(q, saved.work, 0, "5")).toEqual(saved.work);
    const done = submit({ ...saved, work: respond(q, saved.work, 1, "2269") });
    expect(done.state.answers[0].correct).toBe(true);
    expect(!!done.event).toBe(mode === "daily");
    expect(validateDrill(clone(advance(done.state)), b)).toBe(true);
    expect(submit(done.state).event).toBe(undefined);
    if (done.event) {
      const invalid = clone(done.event);
      invalid.question.instance!.seed = 42;
      expect(validateEvidence(invalid, b)).toBe(false);
    }
  }
});

test("离线自评要先对照答案，独立呈现来源，不能冒充客观掌握", () => {
  const recall: Part = { ...common, kind: "recall", reference: "先来先走", criteria: ["提到到达时间"] };
  const reply = { text: "按到达时间", revealed: true, criteria: [0], rating: 2 as const };
  const three: Part = { ...recall, criteria: ["入队", "命中", "淘汰"] };
  expect(gradePart(three, { ...reply, criteria: [0, 1, 2], rating: 0 }, 0).earned).toBe(0);
  expect(gradePart(three, { ...reply, criteria: [0, 1], rating: 1 }, 0).earned).toBe(1);
  expect(validReply(recall, { ...reply, revealed: false })).toBe(false);
  const q: Composite = { ...mixed, targets: ["fifo"], parts: [recall] };
  const p = { ...plan, mode: "practice" as const, questions: [q.id] };
  const b = { ...book, questions: [q], plans: [p] };
  const { event } = submit({ ...makeDrill(b, p, "daily"), work: { values: [reply], locks: [] } });
  expect(event!.results![0].source).toBe("self");
  expect(mastery(b, [event!, event!], "fifo").solid).toBe(false);
  expect(mastery(b, [event!], "fifo").label).toBe("自评能说明");
});

test("宿主组题保留作者的同名题组，不串题，专项、章节和错题可独立重启", () => {
  const b: Book = {
    ...book,
    lectures: [{ id: "intro", headline: "第一节", title: "第一节", sections: [] }],
    plans: [
      ...book.plans,
      ...["retry", "topic-fifo", "mistakes"].map((id) => ({
        id,
        title: "与旧宿主同名",
        questions: ["split"],
      })),
    ],
  };
  const pool = practiceScope(b, []);
  for (const p of [pool.all, pool.topics[0], pool.chapters[0], b.plans[1], b.plans[2], b.plans[3]]) {
    const d = makeDrill(b, p, "daily");
    expect(validateDrill(clone(d), b)).toBe(true);
    expect(validateDrill(clone(makeDrill(b, p, "free")), b)).toBe(true);
  }
  const selected = takeQuestions(pool.topics[0], 1);
  expect(selected.questions).toEqual(["multi"]);
  expect(pool.topics[0].questions).toEqual(["multi", "split"]);
  const e = submit({ ...makeDrill(b, selected, "daily"), work: { values, locks: [] } }).event!;
  expect(validateEvidence(e, b)).toBe(true);
  expect(mistakePlan(b, [e])!.id).toBe("practice:mistakes");
  const d = makeDrill(b, b.plans[1], "daily");
  const v = submit({ ...d, work: { values: ["-1", "0"], locks: [] } }).event!;
  expect(practiceScope(b, [v]).all.questions).toEqual(["split", "multi"]);
  expect(validateEvidence(v, b)).toBe(true);
  expect(validateDrill({ ...d, plan: { ...d.plan, id: "topic:unknown" } }, b)).toBe(false);
  expect(validateDrill({ ...d, plan: { ...d.plan, id: "lecture:unknown" } }, b)).toBe(false);
});

test("保留试题不提前进入自选、巩固及同类题，交卷后可按错题原样回顾", () => {
  const reserved = { ...plan, reserve: true };
  const b = { ...book, plans: [reserved] };
  const scope = practiceScope(b, []);
  expect(scope.all.questions).toEqual([]);
  expect(scope.topics).toEqual([]);
  expect(scope.chapters).toEqual([]);
  expect(transferItems(b, [mixed])).toEqual([]);
  const d = makeDrill(b, reserved, "exam");
  expect(validateDrill(clone(d), b)).toBe(true);
  expect(validateDrill({ ...d, plan }, b)).toBe(false);
  expect(
    validateDrill(
      clone(makeDrill(b, { id: "retry:original", questions: ["multi"], title: "重做" }, "free")),
      b,
    ),
  ).toBe(true);
});

test("另一项目标连续答对不能冲掉唯一一次偏移错误，独立修正后才能掌握", () => {
  const page: Part = { kind: "number", target: "page", label: "页号", answer: "2", reason: "先取整数商。" };
  const offset: Part = { ...page, target: "offset", label: "偏移", answer: "5", reason: "偏移取余数。" };
  const items: Composite[] = [[page, offset], [page], [page], [offset]].map((parts, i) => ({
    ...mixed,
    id: "q" + i,
    parts,
    targets: parts.map((p) => p.target),
  }));
  const b: Book = {
    ...book,
    concepts: [
      { id: "address", title: "地址拆分", objectives: ["page", "offset"], definition: "取商和余数" },
    ],
    questions: items,
    plans: [],
  };
  const submitOne = (i: number, values: string[], hint = false) => {
    const plan = { id: "p" + i, title: "练习", questions: [items[i].id] };
    const draft = makeDrill({ ...b, plans: [plan] }, plan, "daily");
    return submit({ ...draft, hint, work: { values, locks: [] } }).event!;
  };
  const pageOnly = [submitOne(1, ["2"]), submitOne(2, ["2"])];
  expect(mastery(b, pageOnly, "address").solid).toBe(false);
  const attempts = [submitOne(0, ["2", "0"]), ...pageOnly];
  expect(mastery(b, attempts, "address").pending).toEqual(["偏移"]);
  expect(mastery(b, attempts, "address").label).toBe("仍需回顾");
  expect(mastery(b, [...attempts, submitOne(3, ["5"], true)], "address").pending).toEqual(["偏移"]);
  expect(mastery(b, [...attempts, submitOne(3, ["5"])], "address").solid).toBe(true);
});

test("同一生成题只有实际参数相同时跨草稿标记揭晓，旧证据与其他教材不受影响", () => {
  const p = { id: "practice:all", title: "全书练习", questions: ["split"] };
  const d = { ...makeDrill(book, p, "daily"), questions: [freezeQuestion(split, 42)] };
  const other = { ...makeDrill(book, p, "free"), questions: [freezeQuestion(split, 42)], peek: true };
  expect(withExposure(d, [other]).revealed).toEqual(["split"]);
  expect(withExposure(d, [{ ...other, book: "elsewhere" }]).revealed).toBe(undefined);
  expect(withExposure(d, [{ ...other, questions: [freezeQuestion(split, 71)] }]).revealed).toBe(undefined);
  expect(d.revealed).toBe(undefined);
});

test("数值诊断说明精度与范围，缺页回看按时间顺序且不改写证据", () => {
  expect(numericIssue("０．００００００１")).toContain("6 位");
  expect(numericIssue("1".repeat(30), 2)).toContain("999999999");
  expect(numericIssue("0x-1", 16)).toContain("-0x1");
  expect(numericIssue("0B+1", 2)).toContain("+0b1");
  expect(numericIssue("0o-5", 8)).toContain("-0o1");
  expect(numericIssue("102", 2)).toContain("0 或 1");
  const v = [3, 1, 0];
  expect(display(parts[7], v)).toBe("第 1、2、4 步");
  expect(v).toEqual([3, 1, 0]);
});

test("超长输入保留完整未决草稿，屏幕末尾一字不同不得按之前的数值或文本判定", () => {
  const field = { label: "测量", target: "x", reason: "复核单位" };
  const p: Part = { ...field, kind: "number", answer: "24" };
  const raw = " ".repeat(8190) + "24";
  expect(validReply(p, raw)).toBe(true);
  expect(display(p, raw)).toBe("24");
  expect(validReply(p, raw + "0", false)).toBe(true);
  expect(validReply(p, raw + "0")).toBe(false);
  expect(units(raw + "0")).toBe(undefined);
  const t: Part = { ...field, kind: "text", accept: ["a".repeat(8192)] };
  expect(validReply(t, "a".repeat(8192) + "b")).toBe(false);
  expect(validReply(t, "𠀀".repeat(8192))).toBe(true);
  expect(validReply(t, "𠀀".repeat(8193))).toBe(false);
  expect(validReply(t, "𠀀".repeat(8193), false)).toBe(true);
  const r: Part = { ...field, kind: "recall", reference: "要点", criteria: ["甲"] };
  const draft = { text: "字".repeat(8193), revealed: false, criteria: [] };
  expect(validReply(r, draft, false)).toBe(true);
  expect(validReply(r, { ...draft, revealed: true, rating: 2 })).toBe(false);
});

test("分类允许同类，放置不重复占用，空位只接受未提交草稿", () => {
  const intro = { target: "stations", label: "分配", reason: "按图例判断" };
  const classify: Part = {
    ...intro,
    kind: "classify",
    items: ["西", "北", "东"],
    categories: ["换乘", "终点"],
    answer: [0, 1, 1],
  };
  const place: Part = {
    ...intro,
    kind: "place",
    items: ["西", "北", "东"],
    slots: ["首", "末"],
    answer: [1, 2],
  };
  expect(gradePart(classify, [0, 0, 1], 0).earned).toBe(2);
  expect(gradePart(classify, [0, 1, 1], 0).correct).toBe(true);
  expect(validReply(classify, [0, -1, 1], false)).toBe(true);
  expect(validReply(classify, [0, -1, 1])).toBe(false);
  expect(validReply(classify, [0, 1, 2], false)).toBe(false);
  expect(validReply(place, [1, 1], false)).toBe(false);
  expect(validReply(place, [1], false)).toBe(false);
  expect(validReply(place, [-1, -1], false)).toBe(true);
  expect(gradePart(place, [0, 2], 0).earned).toBe(1);
  expect(gradePart(place, [1, 2], 0).correct).toBe(true);
  expect(display(place, [1, -1])).toBe("首 → 北，末 → 待选");
});
test("标记按原文位置核对，连线按方向和集合核对，草稿待接点不可作为已完成答案", () => {
  const intro = { target: "trip", label: "标注", reason: "从站点出发" };
  const mark: Part = { ...intro, kind: "mark", segments: Array(32).fill("上车"), answer: [0, 31] };
  expect(validReply(mark, [0, 0])).toBe(false);
  expect(validReply(mark, [0, 32])).toBe(false);
  expect(
    validReply(
      mark,
      Array.from({ length: 32 }, (_, i) => i),
    ),
  ).toBe(true);
  expect(gradePart(mark, [31, 0], 0).correct).toBe(true);
  expect(gradePart(mark, [30, 0], 0).correct).toBe(false);
  const p: Part = {
    ...intro,
    kind: "connect",
    directed: true,
    nodes: ["南", "西", "东"],
    answer: [
      [1, 0],
      [0, 2],
    ],
  };
  const undirected = { ...p, directed: false };
  expect(validReply(p, { edges: [[0, 1]], from: 2 }, false)).toBe(true);
  expect(validReply(p, { edges: [[0, 1]], from: 2 })).toBe(false);
  for (const bad of [
    { edges: [[0, 3]] },
    { edges: [[0, 0]] },
    { edges: [[0, 1, 2]] },
    {
      edges: [
        [0, 1],
        [0, 1],
      ],
    },
    { edges: [], from: -1 },
  ]) {
    expect(validReply(p, bad, false)).toBe(false);
  }
  expect(
    validReply(undirected, {
      edges: [
        [1, 0],
        [0, 1],
      ],
    }),
  ).toBe(false);
  expect(
    validReply(p, {
      edges: [
        [1, 0],
        [0, 1],
      ],
    }),
  ).toBe(true);
  expect(
    gradePart(
      p,
      {
        edges: [
          [2, 0],
          [1, 0],
        ],
      },
      0,
    ).correct,
  ).toBe(false);
  expect(
    gradePart(
      undirected,
      {
        edges: [
          [2, 0],
          [1, 0],
        ],
      },
      0,
    ).correct,
  ).toBe(true);
  expect(
    gradePart(
      p,
      {
        edges: [
          [0, 2],
          [1, 0],
        ],
      },
      0,
    ).correct,
  ).toBe(true);
});

test("纯空白、组合符和零宽符可留作草稿，不能作为有效答案", () => {
  const p: Part = { ...common, kind: "text", accept: ["A"] };
  for (const v of ["  ", "\u200b", "\u00ad\u200d\u200c", "\u0301", "\u2800", "\ufe0f"]) {
    expect(validReply(p, v, false)).toBe(true);
    expect(validReply(p, v, true)).toBe(false);
  }
  for (const v of ["e\u0301", "👨‍👦", "𠀀", "中"]) expect(validReply(p, v)).toBe(true);
});

test("反馈保留进制、精确误差与同形字的完整编码差异", () => {
  const p: Part = { ...common, kind: "number", base: 8, answer: "16" };
  expect(numericContext(p, "10")).toBe("8 进制");
  expect(numericContext({ ...p, base: 10, answer: "1.2", tolerance: "0.05" }, "1.15")).toContain(
    "1.15 至 1.25，相差 0.05",
  );
  const q: Part = { ...common, kind: "text", accept: ["café"] };
  expect(textDifference(q, "cafe\u0301")).toContain("U+0301");
  expect(textDifference(q, "cafe\u0301")).toContain("U+00E9");
  expect(textDifference(q, "\u200bcafé")).toContain("U+200B");
});

test("数值容差展示与九位整数输入范围相交", () => {
  for (const sign of ["", "-"]) {
    const q: Part = { ...common, kind: "number", answer: sign + "999999999.999999", tolerance: "0.000001" };
    for (const v of [undefined, "0", q.answer]) {
      expect(numericContext(q, v)).toContain(sign + "999999999.999998");
      expect(numericContext(q, v)).not.toContain("1000000000");
    }
    expect(gradePart(q, sign + "999999999.999998", 0).correct).toBe(true);
  }
  expect(numericIssue(" ＋0.8")).toContain("半角 +");
});

test("零宽字符定位覆盖所有可接受语言，指向原文，不影响严格评分", () => {
  const q: Part = { ...common, kind: "text", accept: ["无增量", "no change"], foldCase: true };
  for (const [v, at] of [
    ["no\u200b change", "3"],
    ["NO   Ch\u200bangE", "8"],
    ["  无\u200b增量", "4"],
    ["xyz\u200b", "4"],
  ]) {
    const hint = textDifference(q, v);
    expect(hint).toContain("原输入第 " + at + " 个字符");
    expect(hint).toContain("U+200B");
    expect(hint).not.toContain("「无」");
    expect(gradePart(q, v, 0).correct).toBe(false);
  }
  expect(textDifference(q, "NO   ChangE")).toBe(undefined);
});

test("回忆、示例、核对均单独留证，不算客观成功、错误或掌握，自评保留读者选择的档位", () => {
  const cases: [Part, Reply][] = [
    [
      { ...common, kind: "recall", reference: "队首页" },
      { text: "我的草稿", criteria: [], revealed: true },
    ],
    [{ ...common, kind: "reveal", reference: "队首页" }, { open: false }],
    [
      { ...common, kind: "rubric", criteria: ["说明换出规则", "举例"] },
      { text: "改稿", criteria: [0], revealed: false },
    ],
    [{ ...common, kind: "self-assess", labels: ["不懂", "部分", "可讲解"] }, 1],
  ];
  for (const [part, value] of cases) {
    const q: Composite = { ...mixed, targets: ["fifo"], parts: [part] };
    const p = { ...plan, mode: "practice" as const, questions: [q.id] };
    const b = { ...book, questions: [q], plans: [p] };
    const d = makeDrill(b, p, "daily");
    expect(validReply(part, null)).toBe(false);
    const { event, state } = submit({ ...d, work: { values: [value], locks: [] } });
    expect(event!.work!.values).toEqual([value]);
    expect(event!.results![0].source).toBe(part.kind === "self-assess" ? "self" : "review");
    expect(event!.results![0].possible).toBe(part.kind === "self-assess" ? 2 : 0);
    expect(validateDrill(state, b)).toBe(true);
    expect(mastery(b, [event!, event!], "fifo").solid).toBe(false);
    expect(mastery(b, [event!], "fifo").pending).toEqual([]);
    expect(!!mistakePlan(b, [event!])).toBe(false);
  }
  expect(validReply(cases[0][0], { text: "", criteria: [], revealed: true })).toBe(false);
  expect(validReply(cases[0][0], { text: "未看", criteria: [], revealed: false })).toBe(false);
  expect(validReply(cases[2][0], { text: "", criteria: [], revealed: true })).toBe(true);
  expect(validReply(cases[2][0], { text: "", criteria: [0], revealed: true })).toBe(false);
  expect(validReply(cases[3][0], 3)).toBe(false);
});

test("步进输入的失配草稿只可恢复，严禁进入判分", () => {
  const p: Part = { ...common, kind: "adjust", min: 5, max: 505, step: 5, answer: 505 };
  for (const draft of ["504", "505", "-10", "12.3"]) {
    expect(validReply(p, draft, false)).toBe(true);
    expect(validReply(p, draft, true)).toBe(false);
    expect(display(p, draft)).toContain("待修正");
  }
  expect(validReply(p, 505)).toBe(true);
  expect(validReply(p, 504)).toBe(false);
});
test("含箭头的节点名仍能唯一识别两端", () => {
  const p: Part = {
    ...common,
    kind: "connect",
    directed: true,
    nodes: ["海塔", "石桥 → 西街", "海塔 → 石桥", "西街"],
    answer: [[2, 3]],
  };
  expect(display(p, { edges: [[0, 1]] })).not.toBe(display(p));
  expect(display(p)).toContain("3「海塔 → 石桥」");
});

test("被摘要省略的长答案中间差异保留可操作的解释", () => {
  const a = "Record the full reading. ".repeat(8),
    b = " shift for review. ".repeat(6);
  const q: Part = { ...common, kind: "text", accept: ["其他写法", a + "night" + b] };
  expect(textDifference(q, a + "early" + b)).toContain("night");
  expect(textDifference(q, a + "early" + b)).toContain("early");
  expect(textDifference(q, a + "night" + b)).toBe(undefined);
});

test("选项内的顿号和连接符不会把一个答案显示成两项", () => {
  const q: Part = {
    ...common,
    kind: "select",
    min: 1,
    max: 2,
    options: ["北站、南站", "北站", "南站"],
    answer: [1, 2],
  };
  expect(display(q, [0])).not.toBe(display(q));
  expect(display(q, [0])).toContain("1「北站、南站」");
  expect(display(q)).toContain("3「南站」");
  const a: Part = { ...common, kind: "assemble", options: ["A → B", "A", "B"], answer: [1, 2] };
  expect(display(a, [0])).not.toBe(display(a));
});

test("错答只折算合法的非十进制读数，保留符号", () => {
  const p: Part = { ...common, kind: "number", base: 16, answer: "-26" };
  expect(numericConversion(p, "-26")).toContain("十进制为 -38");
  expect(numericConversion({ ...p, base: 2 }, "0b1101")).toContain("十进制为 13");
  expect(numericConversion({ ...p, base: 2 }, "102")).toBe("");
  expect(numericConversion({ ...p, base: 10 }, "13")).toBe("");
});

test("考试外看到同题答案或提示，原始得分不变，重开和上次结果仍保留逐题求助", () => {
  const d = makeDrill(book, plan, "exam");
  const free: Plan = { ...plan, id: "practice", mode: "practice" };
  const other = makeDrill({ ...book, plans: [plan, free] }, free, "free");
  const disclosed = withExposure(
    d,
    [{ ...other, peek: true }],
    [{ question: d.questions[1], hint: true, answer: false }],
  );
  expect(disclosed.hint).toBe(false);
  expect(disclosed.peek).toBe(false);
  expect(disclosed.revealed).toEqual(["multi"]);
  expect(disclosed.hinted).toEqual(["split"]);
  expect(validateDrill(clone(disclosed), book)).toBe(true);
  expect(
    withExposure(
      d,
      [],
      [
        {
          question: freezeQuestion(
            split,
            d.questions[1].instance!.address === freezeQuestion(split, 71).instance!.address ? 72 : 71,
          ),
          hint: true,
          answer: true,
        },
      ],
    ),
  ).toBe(d);
  const saved = storeDraft({
    ...clone(disclosed),
    work: { values: values.map((v, i) => (i === 1 ? "Straße" : v)), locks: [] },
  });
  const next = selectExam(saved, 1);
  const q = next.questions[1] as Composite;
  const full = storeDraft({
    ...next,
    work: { values: q.parts.map((p) => (p.kind === "number" ? p.answer : null)), locks: [] },
  });
  const end = handIn(selectExam(full, 1, "confirm"));
  expect(end.events.map((e) => e.correct)).toEqual([true, true]);
  expect(end.events.map((e) => [e.hint, !!e.seenAnswer, e.peek])).toEqual([
    [false, true, false],
    [true, false, false],
  ]);
  expect(end.events.every((e) => validateEvidence(e, book))).toBe(true);
  expect(accepts(end.events)).toBe(2);
  expect(validateDrill(clone(end.state), book)).toBe(true);
  expect(validateDrill({ ...end.state, hinted: undefined }, book)).toBe(false);
  expect(validateDrill({ ...end.state, revealed: undefined }, book)).toBe(false);
  expect(mastery(book, end.events, "fifo").solid).toBe(false);
  expect(mastery(book, end.events, "fifo").label).toBe("借助提示答对");
  const reopened = lastExam(book, plan, clone(end.events))!;
  expect(reopened.answers[0].seenAnswer).toBe(true);
  expect(reopened.answers[1].hint).toBe(true);
  expect(validateDrill(clone(reopened), book)).toBe(true);
  // A previous result retains its own hints, but merely reading its
  // score gives no help on the next paper. Only an opened answer counts.
  const retake = makeDrill(book, plan, "exam");
  expect(withExposure(retake, [reopened])).toBe(retake);
  const explained = withExposure(retake, [{ ...reopened, detail: 0 }]);
  expect(explained.revealed).toEqual(["multi"]);
  expect(explained.hinted).toBe(undefined);
  const answerAgain = storeDraft({ ...clone(explained), work: saved.work });
  const otherQuestion = selectExam(answerAgain, 1);
  const submittedAgain = handIn(
    selectExam(
      storeDraft({
        ...otherQuestion,
        work: {
          values: (otherQuestion.questions[1] as Composite).parts.map((p) =>
            p.kind === "number" ? p.answer : null,
          ),
          locks: [],
        },
      }),
      1,
      "confirm",
    ),
  );
  expect(submittedAgain.events.map((e) => [e.correct, !!e.seenAnswer, e.hint])).toEqual([
    [true, true, false],
    [true, false, false],
  ]);
  expect(submittedAgain.events.every((e) => validateEvidence(e, book))).toBe(true);
  expect(withExposure(reopened, [other])).toBe(reopened);
  expect(handIn(reopened).events).toEqual([]);
});

test("自评档位保留所选原文，自评不能覆盖尚未纠正的客观错答", () => {
  const labels = ["还无法辨认", "有提示时可以辨认", "能独自辨认，暂时不会解释"];
  const item: Composite = {
    ...mixed,
    id: "survey",
    targets: ["fifo"],
    parts: [{ ...common, kind: "self-assess", labels }],
  };
  const p: Plan = { id: "self", title: "自评", mode: "practice", questions: [item.id] };
  const daily = { ...p, id: "observed", questions: [mixed.id] };
  const b = { ...book, questions: [...book.questions, item], plans: [...book.plans, p, daily] };
  const self = submit({ ...makeDrill(b, p, "daily"), work: { values: [2], locks: [] } }).event!;
  expect(mastery(b, [self], "fifo").label).toContain(labels[2]);
  const missed = submit({
    ...makeDrill(b, daily, "daily"),
    work: { values, locks: [] },
  }).event!;
  expect(mastery(b, [missed, self], "fifo").label).toBe("需要回顾");
  expect(mastery(b, [missed, self], "fifo").relevant.length).toBe(2);
  expect(mastery(b, [missed, self], "fifo").solid).toBe(false);
});

test("不同书写方向的连接用起终点及编号明确两端", () => {
  const p: Part = {
    ...common,
    kind: "connect",
    directed: true,
    nodes: ["القاهرة", "دبي", "Berlin"],
    answer: [
      [0, 1],
      [1, 2],
    ],
  };
  const a = display(p, { edges: [[0, 1]] }),
    b = display(p, { edges: [[1, 0]] });
  expect(a).toContain("起点 1");
  expect(a).toContain("终点 2");
  expect(b).toContain("起点 2");
  expect(b).toContain("终点 1");
  expect(display(p)).toContain("终点 3");
});

test("配对反馈保留有向路线的两端，分隔符不改变题项身份", () => {
  const p: Part = {
    ...common,
    kind: "match",
    left: ["北 → 东", "北", "南"],
    right: ["西", "东 → 西", "东"],
    answer: [0, 2, 1],
  };
  expect(display(p, [0, 1, 2])).toContain("1「北 → 东」配「西」，2「北」配「东 → 西」");
  expect(display(p)).toContain("2「北」配「东」");
});

test("配对可先填任一左项，保留旧前缀草稿，判分必须填满且一一对应", () => {
  const p: Part = {
    ...common,
    kind: "match",
    left: ["九点", "十点", "十一点"],
    right: ["零格", "两格", "五格"],
    answer: [1, 0, 2],
  };
  expect(validReply(p, [1], false)).toBe(true);
  expect(validReply(p, [-1, 0, 2], false)).toBe(true);
  expect(display(p, [-1, 0, 2])).toBe("九点 → 待配对，十点 → 零格，十一点 → 五格");
  expect(validReply(p, [-1, 0, 2])).toBe(false);
  expect(validReply(p, [2, 0, 2], false)).toBe(false);
  expect(validReply(p, [1, -2, 2], false)).toBe(false);
  expect(validReply(p, [-1, 1, 0, 2], false)).toBe(false);
  expect(validReply(p, [1, 0, 2])).toBe(true);
  expect(gradePart(p, [1, 0, 2], 0).earned).toBe(3);
});

test("随文判定与并行任务共用同一求助范围，不污染别题、别版和已冻结参数", () => {
  const free: Plan = { ...plan, id: "practice", mode: "practice" };
  const other = makeDrill({ ...book, plans: [plan, free] }, free, "free");
  const [a, b] = other.questions;
  const here = { book: other.book, version: other.version };
  const drafts = [{ ...other, peek: true, hint: true }];
  expect(inlineExposure(a, sharedHelp(here, drafts))).toEqual({ seenAnswer: true, outsideHint: true });
  expect(inlineExposure(b, sharedHelp(here, drafts))).toEqual({});
  expect(inlineExposure(a, sharedHelp({ ...here, version: "0.0.0-other" }, drafts))).toEqual({});
  expect(inlineExposure(a, sharedHelp({ ...here, book: "different" }, drafts))).toEqual({});
  expect(inlineExposure(a, sharedHelp(here, [{ ...other, hint: true }]))).toEqual({ outsideHint: true });
});

test("答对缩写不冲销同概念另一道实作题，换题不会重复刚做过的缩写", () => {
  const q1: Composite = {
    ...mixed,
    id: "decision",
    parts: [{ kind: "number", target: "fifo", label: "淘汰哪一页", answer: "2", reason: "比较入队时间。" }],
    targets: ["fifo"],
  };
  const q2: Composite = {
    ...mixed,
    id: "abbreviation",
    parts: [{ kind: "text", target: "fifo", label: "缩写", accept: ["FIFO"], reason: "先进先出。" }],
    targets: ["fifo"],
  };
  const plan = { id: "quiz", title: "换页", questions: [q1.id, q2.id] };
  const b: Book = {
    ...book,
    concepts: [{ id: "fifo", title: "队列", definition: "先进先出" }],
    questions: [q1, q2],
    plans: [plan],
  };
  const d = makeDrill(b, plan, "daily");
  const bad = submit({ ...d, work: { values: ["1"], locks: [] } });
  const ok = submit({ ...advance(bad.state), work: { values: ["FIFO"], locks: [] } });
  expect(ok.event?.correct).toBe(true);
  expect(mastery(b, [bad.event!, ok.event!], "fifo").pending).toEqual(["淘汰哪一页"]);
  expect(transferItems(b, [q1], d.questions)).toEqual([]);
});

test("自由试答展开参考即向同题传递求助，未展开的回忆与勾选量规不传递", () => {
  const free: Plan = { ...plan, id: "practice", mode: "practice" };
  const other = makeDrill({ ...book, plans: [plan, free] }, free, "free");
  const q = other.questions[0];
  const here = { book: other.book, version: other.version };
  function help(kind: "recall" | "rubric" | "reveal", revealed: boolean) {
    const question = { ...q, parts: [{ ...mixed.parts[0], kind }] } as Question;
    const work = {
      values: [kind === "reveal" ? { open: revealed } : { text: "原稿", criteria: [], revealed }],
      locks: [],
    };
    return inlineExposure(question, sharedHelp(here, [{ ...other, questions: [question], work }]));
  }
  expect(help("recall", false)).toEqual({});
  expect(help("recall", true)).toEqual({ seenAnswer: true });
  expect(help("reveal", false)).toEqual({ seenAnswer: true });
  expect(help("rubric", true)).toEqual({});
});

test("长题组中尚未出现的题目保留自己的求助，不向新订正转播", () => {
  const free: Plan = { ...plan, id: "practice", mode: "practice" };
  const b = { ...book, plans: [plan, free] };
  const paused = makeDrill(b, free, "daily");
  const q = paused.questions[1];
  const marked = withExposure(paused, [], [{ question: q, hint: true, answer: true }]);
  expect(marked.revealed).toEqual([q.id]);
  expect(marked.hinted).toEqual([q.id]);
  const retry = { ...paused, id: "retry", questions: [q] };
  expect(withExposure(retry, [marked])).toBe(retry);
  expect(withExposure(marked, [retry])).toBe(marked);
  expect(withExposure(retry, [{ ...marked, index: 1, peek: true, hint: true }]).revealed).toEqual([q.id]);
});

test("暂停在长练习第二题，已离开的第一题反馈不阻断新订正，原草稿保持求助事实", () => {
  const daily: Plan = { ...plan, id: "practice", mode: "practice" };
  const original = makeDrill({ ...book, plans: [plan, daily] }, daily, "daily");
  const q = original.questions[0];
  const retry = { ...original, id: "retry", questions: [q] };
  const feedback = {
    ...original,
    answers: [{ id: "checked", choice: 0, correct: false, hint: true, peek: false, at: 1 }],
  };
  const concurrent = withExposure(retry, [feedback]);
  expect(concurrent.revealed).toEqual([q.id]);
  expect(concurrent.hinted).toEqual([q.id]);
  const next = advance(feedback);
  expect(next.index).toBe(1);
  expect(withExposure(retry, [next])).toBe(retry);
  expect(withExposure(concurrent, [next]).revealed).toEqual([q.id]);
  expect(inlineExposure(q, sharedHelp(retry, [next]))).toEqual({});
});

test("独立订正从当前未完成的原题找回求助来源，推进一步即可重新作答", () => {
  const daily: Plan = { ...plan, id: "practice", mode: "practice" };
  const b = { ...book, plans: [plan, daily] };
  const d = makeDrill(b, daily, "free");
  const live = { ...d, peek: true };
  const first = [live.questions[0]];
  expect(activeHelpSource(b, [d], first)).toBe(undefined);
  expect(activeHelpSource(b, [live], first)).toBe(live);
  expect(activeHelpSource(b, [live], first, live.id)).toBe(undefined);
  expect(activeHelpSource(b, [{ ...live, index: 1 }], first)).toBe(undefined);
  expect(activeHelpSource(b, [{ ...live, summary: true }], first)).toBe(undefined);
});

test("学习证据区分提示、同题重复、隔日新变体与长记录后的局部失误", () => {
  const exercise = { id: "repeat", title: "分解地址", questions: [split.id] };
  const sample = { ...book, plans: [exercise] };
  const day = 86_400_000;
  const answer = (seed: number, at: number, hint = false, miss = false) => {
    const question = freezeQuestion(split, seed) as Composite;
    const address = question.instance!.address;
    const values = [String(Math.floor(address / 4096)), String((address % 4096) + Number(miss))];
    const draft = makeDrill(sample, exercise, "daily");
    const event = submit({ ...draft, questions: [question], hint, work: { values, locks: [] } }).event!;
    return { ...event, at };
  };
  const first = answer(42, day);
  const repeat = answer(42, day + 2000);
  const nextDay = answer(71, day * 2);
  const assisted = answer(71, day * 2, true);
  expect(mastery(sample, [first, assisted], "fault").label).toBe("借助提示答对");
  expect(mastery(sample, [first, repeat], "fault").solid).toBe(false);
  expect(mastery(sample, [first, nextDay], "fault").solid).toBe(true);
  const history = Array.from({ length: 10000 }, (_, i) => ({
    ...(i % 2 ? nextDay : first),
    id: "event-" + i,
    at: day + i * 3_600_000,
  }));
  expect(mastery(sample, history, "fault").solid).toBe(true);
  const miss = answer(108, day * 420, false, true);
  const updated = [...history, miss];
  const result = mastery(sample, updated, "fault");
  expect(result.relevant.length).toBe(10001);
  expect(result.label).toBe("需要回顾");
  expect(result.pending.length).toBe(1);
  expect(mastery(sample, updated, "fifo").solid).toBe(true);
  expect(mastery(sample, [...updated, { ...miss, book: "another" }], "fault").relevant.length).toBe(10001);
});
