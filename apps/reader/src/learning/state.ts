import type { Trace } from "./trace";
import { compared, objective, selfDescription } from "./behavior";
import { coherentTraces } from "./bindings";
import { copyRubric, dailyRubric, pendingRevision, rubricOrigin, rubricPlan, sameSource } from "./rubric";
import { equal, matchesQuestion } from "./behavior";
import type { Question } from "./content";
import { batch, signal } from "nsh";
import type { Book, Concept, Plan } from "./content";
import type { DesktopContext } from "../desktop/model";
import {
  isRetry,
  mistakePlan,
  poolItems,
  storeDraft,
  answered,
  validSheet,
  type Mode,
  type Sheet,
  makeDrill,
  sameDrill,
  withExposure,
  sharedHelp,
  inlineExposure,
  validateDrill,
  validateEvidence,
  type Drill,
  type Evidence,
} from "./drill-state";

function validAnchor(a: Anchor) {
  return (
    Number.isFinite(a.offset) &&
    a.offset >= 0 &&
    (a.block === undefined ||
      (Number.isSafeInteger(a.block) &&
        a.block >= 0 &&
        Number.isFinite(a.within) &&
        a.within! >= 0 &&
        a.within! <= 1 &&
        Number.isFinite(a.layout) &&
        a.layout! > 0))
  );
}
export type Tab = "read" | "map" | "practice";
export type Route = Tab | "lesson" | "drill" | "shelf" | "settings";
export type Anchor = {
  lecture: string;
  section: string;
  offset: number;
  block?: number;
  within?: number;
  layout?: number;
};
type PassagePoint = { lecture: string; section: string; key: string; delta: number; layout: number };
type Passage = PassagePoint & { prior?: PassagePoint[] };
export type Visit = { at: Anchor; target: string; sourceLink?: string; passage?: Passage };
const maxPassages = 8;
export type MapPoint = { node: string; lecture?: string };
type Resume = {
  drill: Drill;
  previous?: Drill;
  origin: Tab | "lesson";
  lesson?: Anchor;
  map?: MapPoint & { offset: number; via?: MapPoint[] };
};
export type ActivityState = Sheet & {
  seenAnswer?: true;
  outsideHint?: true;
  frozen?: Question;
  id: string;
  choice: number | null;
  hint: boolean;
  checked: boolean;
  peek: boolean;
};
export type { Trace } from "./trace";
export type Setup = { kind: number; query: string; amount: number; limit: number; selected?: string };
type Progress = {
  setup?: Setup;
  directory?: { row: number; within: number; end: boolean };
  tab: Tab;
  main: Anchor | null;
  bookmarks?: Record<string, Anchor>;
  lookup?: { query: string; offset: number; point?: MapPoint };
  fromMap: boolean;
  read: string[];
  node: string;
  mapLecture?: string;
  mapTrail?: MapPoint[];
  studyNode?: string;
  studyLecture?: string;
  scroll: Record<Tab, number>;
  trace?: Trace;
  passage?: Passage;
  traces?: Record<string, Trace>;
  reflections?: Record<string, { open: boolean; grade: number }>;
  activities?: Record<string, ActivityState>;
  footprints?: {
    kind: "read" | "practice";
    at: number;
    source: string;
    teaches: string[];
    attempt?: string;
  }[];
  filter: string;
  drafts: Resume[];
  freeHistory?: Drill[];
  latestDaily?: Drill;
  practiced: string[];
};
export type State = {
  version: 1;
  route: Route;
  active: string;
  expanded: boolean;
  appearance: "system" | "dark" | "light";
  scale: 1 | 1.15 | 1.35;
  quiet: boolean;
  interactive: boolean;
  progress: Record<string, Progress>;
};

export type Preferences = Pick<State, "scale" | "quiet" | "appearance" | "expanded" | "interactive">;
export type Storage = {
  useMemory?: () => void;
  setAppearance?: (mode: State["appearance"]) => void;
  desktop?: DesktopContext;
  // Survives temporary desktop panels only; no search history in the evidence journal.
  findState?: { query: string; offset: number };
  canSwitch?: () => boolean;
  legacy?: typeof import("./legacy").legacy;
  load: () => string;
  save: (state: string, events: string) => void;
};

export function topics(book: Book, targets: string[]) {
  return book.concepts.filter((c) => targets.some((id) => c.id === id || c.objectives?.includes(id)));
}
export function explanations(book: Book, id: string) {
  return book.lectures.flatMap((lecture) =>
    lecture.sections.filter((s) => s.teaches.includes(id)).map((section) => ({ lecture, section })),
  );
}
// Authored plans and concepts have separate ID spaces. A colon cannot occur
// in the package's identifier grammar.
function validLecture(b: Book, id?: string) {
  return id === undefined || b.lectures.some((l) => l.id === id);
}
function validTrail(b: Book, trail?: MapPoint[]) {
  return (
    trail === undefined ||
    (Array.isArray(trail) &&
      trail.length <= 32 &&
      trail.every(
        (point) =>
          point && validLecture(b, point.lecture) && b.path.some((node) => nodeKey(node) === point.node),
      ))
  );
}
export function nodeKey(node: Book["path"][number]) {
  return "plan" in node ? "plan:" + node.plan : node.concept;
}
export function chapterSets(book: Book, lecture: Book["lectures"][number], events: Evidence[] = []) {
  const questions = poolItems(book).filter((q) => q.lecture === lecture.id);
  const items = new Map(questions.map((q) => [q.id, q]));
  const choices: Plan[] = book.plans.filter(
    (p) => p.mode !== "exam" && !p.review && p.questions.every((id) => items.has(id)),
  );
  if (!choices.length && items.size)
    choices.push({
      id: "lecture:" + lecture.id,
      title: lecture.title + "练习",
      questions: [...items.keys()],
    });
  const weak = new Set<string>();
  const seen = new Set<string>();
  for (const e of events) {
    if (e.book !== book.id || e.version !== book.version) continue;
    if (e.mode !== "exam") seen.add(e.question.id);
    const mark = (target: string, correct: boolean) => {
      if (!correct) weak.add(target);
      else if (!e.hint && !e.seenAnswer) weak.delete(target);
    };
    if (e.results)
      for (const r of e.results) {
        if (objective(r)) mark(r.target, r.correct);
      }
    else if (e.question.targets.length === 1) mark(e.question.targets[0], e.correct);
  }
  const entries = choices.map((plan) => {
    const pending = plan.questions.some((id) => items.get(id)?.targets.some((t) => weak.has(t)));
    const count = plan.questions.filter((id) => seen.has(id)).length;
    return { plan, pending, count };
  });
  const selected =
    entries.find((v) => v.pending) ?? entries.find((v) => v.count < v.plan.questions.length) ?? entries[0];
  return { entries, selected };
}
export function chapterPlan(book: Book, lecture: Book["lectures"][number]) {
  return chapterSets(book, lecture).selected?.plan;
}
export function planFor(book: Book, concept: Concept) {
  const pool = poolItems(book);
  const questions = pool.filter((q) =>
    q.targets.some((t) => t === concept.id || concept.objectives?.includes(t)),
  );
  const ids = new Set(questions.map((q) => q.id));
  const authored = book.plans.find(
    (p) => p.mode !== "exam" && !p.review && p.questions.every((id) => ids.has(id)),
  );
  // A linked checkpoint may extend to its immediate neighbours in the same
  // chapter. Never pick a whole-book quiz because its first question matches.
  const start = book.path.findIndex((n) => "concept" in n && n.concept === concept.id);
  const checkpoint = start >= 0 ? book.path.slice(start + 1).find((n) => "plan" in n) : undefined;
  const local = book.plans.find(
    (p) =>
      p.id === checkpoint?.plan &&
      p.mode !== "exam" &&
      !p.review &&
      ids.has(p.questions[0]) &&
      p.questions.every((id) => pool.some((q) => q.id === id && q.lecture === questions[0]?.lecture)),
  );
  if (!authored && local) return local;
  if (authored) return authored;
  if (questions.length)
    return { id: "topic:" + concept.id, title: concept.title, questions: questions.map((q) => q.id) };
}
// One pass over the evidence per change, not one pass per rendered node.
// Never infer correctness for an individual target from a shared total.
export function conceptEvidence(book: Book, events: Evidence[]) {
  const owner = new Map<string, string>();
  for (const c of book.concepts) for (const id of [c.id, ...(c.objectives ?? [])]) owner.set(id, c.id);
  const byConcept = new Map<string, Evidence[]>();
  const append = (id: string, event: Evidence) => {
    const list = byConcept.get(id) ?? [];
    list.push(event);
    byConcept.set(id, list);
  };
  for (const e of events) {
    if (e.book !== book.id || e.version !== book.version) continue;
    if (!e.results) {
      const concept = owner.get(e.question.targets[0]);
      if (concept && e.question.targets.length === 1) append(concept, e);
      continue;
    }
    const parts = new Map<string, NonNullable<Evidence["results"]>>();
    for (const r of e.results) {
      const id = owner.get(r.target);
      if (!id) continue;
      const list = parts.get(id) ?? [];
      list.push(r);
      parts.set(id, list);
    }
    for (const [id, results] of parts)
      append(id, { ...e, correct: results.every((v) => v.correct), results });
  }
  return byConcept;
}
export function mastery(book: Book, events: Evidence[], concept: string) {
  return describeEvidence(
    conceptEvidence(book, events).get(concept) ?? [],
    book.concepts.find((c) => c.id === concept)?.objectives,
  );
}
export function describeEvidence(relevant: Evidence[], objectives: string[] = []) {
  // Self reports and examples stay in the history without replacing the
  // objective judgement, even when a newer reflection is more confident.
  const rated = relevant.filter((e) => !e.results || e.results.some(objective));
  const last =
    rated.at(-1) ?? relevant.findLast((e) => e.results?.some((r) => r.source === "self")) ?? relevant.at(-1);
  const assisted = (e: Evidence) => e.hint || e.seenAnswer || e.results?.some((r) => r.source === "self");
  // A correct answer to one objective cannot repair an error on a sibling.
  // Track the latest independent evidence per target, including unsuccessful
  // work. Never count an assisted success as clearing an earlier mistake.
  const pending = new Map<string, string>();
  const passed = new Set<string>();
  for (const e of relevant) {
    const byTarget = new Map<string, { ok: boolean; independent: boolean; label: string }>();
    for (const part of e.results ?? []) {
      if (!objective(part)) continue;
      const previous = byTarget.get(part.target);
      byTarget.set(part.target, {
        ok: (previous?.ok ?? true) && part.correct,
        independent: !e.hint && !e.seenAnswer,
        label:
          !previous || !part.correct
            ? (e.question.parts?.[part.part]?.label ?? e.question.prompt)
            : previous.label,
      });
    }
    if (!e.results && e.question.targets.length === 1)
      byTarget.set(e.question.targets[0], {
        ok: e.correct,
        independent: !assisted(e),
        label: e.question.prompt,
      });
    for (const [id, part] of byTarget) {
      // An explicit objective is a promise of equivalent evidence. A whole
      // concept may contain unrelated skills (e.g. naming vs simulating LRU).
      const key = objectives.includes(id) ? id : JSON.stringify([id, e.question.id]);
      if (!part.ok) {
        pending.set(key, part.label);
        passed.delete(id);
      } else if (part.independent) {
        pending.delete(key);
        passed.add(id);
      }
    }
  }
  const remaining = objectives.filter((id) => !passed.has(id));
  const recent = rated.slice(-2);
  const solid =
    !pending.size &&
    !remaining.length &&
    recent.length === 2 &&
    recent.every((e) => e.correct && !assisted(e)) &&
    (recent[0].question.id !== recent[1].question.id ||
      recent[0].question.instance?.address !== recent[1].question.instance?.address);
  const label = !last
    ? "尚未检测"
    : last.results?.some((r) => r.source === "review")
      ? "已对照，尚未检测"
      : last.results?.some((r) => r.source === "self")
        ? selfDescription(last.question.parts?.[0], last.results[0].earned)
        : !last.correct
          ? "需要回顾"
          : last.seenAnswer
            ? "看过答案后答对"
            : last.hint
              ? "借助提示答对"
              : pending.size
                ? "仍需回顾"
                : remaining.length
                  ? "部分目标已答对"
                  : solid
                    ? "已掌握"
                    : "独立答对";
  return { last, solid, label, relevant, pending: [...pending.values()], remaining };
}
const fresh = (book: Book): Progress => ({
  tab: "read",
  main: null,
  fromMap: false,
  read: [],
  node: "",
  scroll: { read: 0, map: 0, practice: 0 },
  ...(book.lectures.some((l) => l.sections.some((s) => s.blocks.some((v) => v.kind === "fifo")))
    ? { trace: { step: 6, frames: 3 as const, compare: false } }
    : {}),
  filter: "",
  drafts: [],
  practiced: [],
});
export function empty(books: Book[]): State {
  return {
    version: 1,
    route: "shelf",
    active: books[0].id,
    expanded: true,
    appearance: "system",
    scale: 1,
    quiet: false,
    interactive: true,
    progress: Object.fromEntries(books.map((b) => [b.id, fresh(b)])),
  };
}
export function decode(raw: string, books: Book[]): { state: State; evidence: Evidence[] } {
  const { state, evidence: entries } = JSON.parse(raw) as { state: State | null; evidence: Evidence[] };
  if (!Array.isArray(entries)) throw Error("证据不可读");
  const unique = new Map<string, Evidence>();
  const exams = new Map<string, { plan: string; at: number; count: number; size: number }>();
  for (const event of entries) {
    const book = books.find((b) => event?.book === b.id);
    if (!book || !validateEvidence(event, book)) throw Error("证据不可读");
    const key = book.id + ":" + event.id;
    const prior = unique.get(key);
    if (prior) {
      if (!equal(prior, event)) throw Error("作答编号重复且记录不一致");
      continue;
    }
    const parent = rubricOrigin(event.plan);
    if (parent) {
      const original = unique.get(book.id + ":" + parent);
      if (!sameSource(book, original, event.question, event.hint)) throw Error("无法核对修订稿来源");
    }
    unique.set(key, event);
    if (event.mode === "exam") {
      const session = book.id + ":" + event.session;
      const group = exams.get(session) ?? {
        plan: event.plan,
        at: event.at,
        count: 0,
        size: book.plans.find((p) => p.id === event.plan)!.questions.length,
      };
      if (group.plan !== event.plan || group.at !== event.at) throw Error("交卷记录相互矛盾");
      group.count++;
      exams.set(session, group);
    }
  }
  for (const group of exams.values()) if (group.count !== group.size) throw Error("整次考试的交卷记录不完整");
  const evidence = [...unique.values()];
  if (state === null) return { state: empty(books), evidence };
  if (
    state.version !== 1 ||
    !["shelf", "settings", "read", "map", "practice", "lesson", "drill"].includes(state.route) ||
    ![1, 1.15, 1.35].includes(state.scale) ||
    !["system", "light", "dark"].includes(state.appearance) ||
    ![state.expanded, state.quiet, state.interactive].every((b) => typeof b === "boolean") ||
    !books.some((b) => b.id === state.active)
  )
    throw Error("无法还原学习位置");
  for (const b of books) {
    const p = state.progress[b.id];
    if (
      !p ||
      !["read", "map", "practice"].includes(p.tab) ||
      !Array.isArray(p.read) ||
      !Array.isArray(p.practiced) ||
      !p.read.every((v) => typeof v === "string") ||
      !p.practiced.every((v) => typeof v === "string") ||
      typeof p.filter !== "string" ||
      typeof p.node !== "string" ||
      !validLecture(b, p.mapLecture) ||
      !validLecture(b, p.studyLecture) ||
      !validTrail(b, p.mapTrail) ||
      (p.studyNode !== undefined && !b.path.some((n) => nodeKey(n) === p.studyNode)) ||
      typeof p.fromMap !== "boolean" ||
      ![p.scroll.read, p.scroll.map, p.scroll.practice].every((x) => Number.isFinite(x) && x >= 0) ||
      (p.trace !== undefined &&
        (![3, 4].includes(p.trace.frames) ||
          typeof p.trace.compare !== "boolean" ||
          !Number.isInteger(p.trace.step) ||
          p.trace.step < 0 ||
          p.trace.step > 12)) ||
      !Array.isArray(p.drafts) ||
      !p.drafts.every(
        (d) => ["lesson", "read", "map", "practice"].includes(d.origin) && validateDrill(d.drill, b),
      )
    )
      throw Error("书签或练习草稿损坏");
    if (
      p.freeHistory !== undefined &&
      (!Array.isArray(p.freeHistory) ||
        !p.freeHistory.every((a) => a && a.mode === "free" && a.summary && validateDrill(a, b)) ||
        new Set(p.freeHistory.map((a) => a.id)).size !== p.freeHistory.length)
    )
      throw Error("自由练习记录损坏");
    const checkDrafts = [...p.drafts];
    if (p.latestDaily !== undefined) {
      if (
        !p.latestDaily ||
        p.latestDaily.mode !== "daily" ||
        !p.latestDaily.summary ||
        !validateDrill(p.latestDaily, b)
      )
        throw Error("最近日常小结损坏");
      checkDrafts.push({ drill: p.latestDaily, origin: "practice" });
    }
    for (const draft of checkDrafts) {
      const parent = rubricOrigin(draft.drill.plan.id);
      if (parent && draft.drill.mode === "daily") {
        const original = unique.get(b.id + ":" + parent);
        if (!sameSource(b, original, draft.drill.questions[0], draft.drill.hint))
          throw Error("无法核对修订草稿来源");
      }
      if (
        draft.lesson &&
        (!validAnchor(draft.lesson) ||
          !b.lectures.some(
            (l) =>
              l.id === draft.lesson?.lecture &&
              l.sections.some((section) => section.anchor === draft.lesson?.section),
          ))
      )
        throw Error("无法读取练习来源");
      if (
        draft.map &&
        (!validLecture(b, draft.map.lecture) ||
          !validTrail(b, draft.map.via) ||
          !Number.isFinite(draft.map.offset) ||
          draft.map.offset < 0 ||
          !b.path.some((n) => nodeKey(n) === draft.map?.node))
      )
        throw Error("无法读取地图位置");
      if (
        draft.previous !== undefined &&
        (draft.drill.mode !== "free" ||
          !isRetry(draft.drill.plan.id) ||
          !validateDrill(draft.previous, b) ||
          !draft.previous.summary)
      )
        throw Error("无法读取重做前的小结");
      for (const attempt of [draft.drill, draft.previous])
        if (
          attempt &&
          attempt.mode !== "free" &&
          !attempt.answers.every((answer, i) =>
            evidence.some(
              (e) =>
                e.id === answer.id &&
                e.book === b.id &&
                e.choice === answer.choice &&
                equal(e.work, answer.work) &&
                e.mode === attempt.mode &&
                e.plan === attempt.plan.id &&
                equal(e.question, attempt.questions[i]) &&
                e.question.id === attempt.questions[i].id &&
                e.hint === answer.hint &&
                e.seenAnswer === answer.seenAnswer &&
                e.at === answer.at,
            ),
          )
        )
          throw Error("作答与证据不一致");
    }
    for (const [key, reflection] of Object.entries(p.reflections ?? {})) {
      const [lecture, anchor, block] = key.split(":");
      const part = b.lectures.find((l) => l.id === lecture)?.sections.find((s) => s.anchor === anchor);
      if (
        !part ||
        !block ||
        !block.startsWith(anchor + "-") ||
        part.blocks[Number(block.slice(anchor.length + 1))]?.kind !== "reflect" ||
        typeof reflection?.open !== "boolean" ||
        ![-1, 0, 1, 2].includes(reflection.grade)
      )
        throw Error("自我检查记录无效");
    }
    for (const [key, trace] of Object.entries(p.traces ?? {})) {
      const [lecture, id] = key.split(":");
      const data = b.lectures
        .find((v) => v.id === lecture)
        ?.sections.flatMap((s) => s.blocks)
        .find((v) => v.kind === "trace" && v.id === id);
      if (
        key !== lecture + ":" + id ||
        !data ||
        data.kind !== "trace" ||
        !Number.isSafeInteger(trace.step) ||
        trace.step < 0 ||
        trace.step > data.sequence.length ||
        ![3, 4].includes(trace.frames) ||
        typeof trace.compare !== "boolean"
      )
        throw Error("推演位置无效");
    }
    if (p.traces && !coherentTraces(b, p.traces)) throw Error("同步推演的记录相互矛盾");
    for (const [key, activity] of Object.entries(p.activities ?? {})) {
      const question = b.questions.find((v) => v.id === key);
      const choice = activity.choice;
      if (
        !question ||
        typeof activity.id !== "string" ||
        activity.id.length !== 36 ||
        ![activity.hint, activity.checked, activity.peek].every((v) => typeof v === "boolean") ||
        (activity.seenAnswer !== undefined && activity.seenAnswer !== true) ||
        (activity.outsideHint !== undefined && activity.outsideHint !== true) ||
        (activity.frozen !== undefined && !matchesQuestion(activity.frozen, question, b)) ||
        (!!(question.generator || question.capture) && !activity.frozen) ||
        !validSheet(activity.frozen ?? question, activity, activity.checked)
      )
        throw Error("随文作答无效");
      const formal = b.lectures
        .find((l) => l.id === question.lecture)
        ?.sections.flatMap((sec) => sec.blocks)
        .some((v) => v.kind === "activity" && v.question === key && v.record);
      if (
        formal &&
        (activity.peek ||
          activity.checked !==
            evidence.some(
              (e) =>
                e.book === b.id &&
                e.mode === "assessment" &&
                e.session === activity.id &&
                e.question.id === key &&
                e.choice === choice &&
                e.hint === (activity.hint || !!activity.outsideHint) &&
                !!e.seenAnswer === !!activity.seenAnswer &&
                equal(e.work, activity.work) &&
                equal(e.question, activity.frozen ?? question),
            ))
      )
        throw Error("随文测评与证据不一致");
    }
    for (const [id, a] of Object.entries(p.bookmarks ?? {})) {
      const lecture = b.lectures.find((v) => v.id === id);
      if (a?.lecture !== id || !validAnchor(a) || !lecture?.sections.some((sec) => sec.anchor === a.section))
        throw Error("分节书签损坏");
    }
    if (
      p.lookup &&
      (typeof p.lookup.query !== "string" ||
        !Number.isFinite(p.lookup.offset) ||
        p.lookup.offset < 0 ||
        (p.lookup.point !== undefined &&
          (!p.lookup.point ||
            typeof p.lookup.point.node !== "string" ||
            (p.lookup.point.lecture !== undefined && typeof p.lookup.point.lecture !== "string"))))
    )
      throw Error("查找位置损坏");
    if (p.passage) {
      const prior = p.passage.prior ?? [];
      if (!Array.isArray(prior) || prior.length >= maxPassages) throw Error("推演返回记录无效");
      for (const point of [p.passage, ...prior]) {
        const sec = b.lectures
          .find((l) => l.id === point?.lecture)
          ?.sections.find((q) => q.anchor === point.section);
        if (
          !sec ||
          point.lecture !== p.passage.lecture ||
          !sec.blocks.some((_, i) => point.key === point.section + "-" + i) ||
          !Number.isFinite(point.delta) ||
          !Number.isFinite(point.layout)
        )
          throw Error("无法还原推演前的阅读位置");
      }
    }
    if (p.main !== null) {
      if (typeof p.main.lecture !== "string" || typeof p.main.section !== "string" || !validAnchor(p.main))
        throw Error("书签损坏");
      const location = p.main;
      const section = b.lectures
        .find((l) => l.id === location.lecture)
        ?.sections.find((s) => s.anchor === location.section);
      if (!section || (location.block !== undefined && location.block >= section.blocks.length))
        throw Error("阅读位置不属于本册");
    }
    if (p.directory !== undefined) {
      const a = p.directory;
      if (
        !a ||
        !Number.isSafeInteger(a.row) ||
        !b.lectures[a.row] ||
        !Number.isFinite(a.within) ||
        a.within < 0 ||
        typeof a.end !== "boolean"
      )
        throw Error("讲义目录位置无效");
    }
    if (p.setup !== undefined) {
      const a = p.setup;
      if (
        !a ||
        !Number.isSafeInteger(a.kind) ||
        a.kind < 0 ||
        a.kind > 3 ||
        typeof a.query !== "string" ||
        !Number.isSafeInteger(a.amount) ||
        a.amount < 0 ||
        !Number.isSafeInteger(a.limit) ||
        a.limit < 1 ||
        (a.selected !== undefined && typeof a.selected !== "string")
      )
        throw Error("自选练习范围无效");
    }
    if (p.footprints !== undefined || evidence.some((e) => e.book === b.id)) {
      p.footprints ??= [];
      if (!Array.isArray(p.footprints)) throw Error("学习足迹无效");
      const attempts = new Map(evidence.filter((e) => e.book === b.id).map((e) => [e.id, e]));
      const unique = new Map<string, string>();
      p.footprints = p.footprints.filter((item) => {
        if (
          !item ||
          !Number.isSafeInteger(item.at) ||
          item.at <= 0 ||
          !Array.isArray(item.teaches) ||
          item.teaches.some((id) => !b.concepts.some((c) => c.id === id))
        )
          throw Error("学习足迹时间或概念无效");
        if (item.kind === "read") {
          if (!b.lectures.some((l) => l.id === item.source)) throw Error("阅读足迹无效");
        } else if (
          item.kind !== "practice" ||
          !item.attempt ||
          !b.questions.some((q) => q.id === item.source) ||
          (attempts.has(item.attempt) && attempts.get(item.attempt)?.question.id !== item.source)
        )
          throw Error("练习足迹无效");
        if (item.kind !== "practice") return true;
        const fingerprint = JSON.stringify([item.source, item.at, item.teaches]);
        const last = unique.get(item.attempt!);
        if (last !== undefined && last !== fingerprint) throw Error("同一次作答有冲突的学习足迹");
        unique.set(item.attempt!, fingerprint);
        return last === undefined;
      });
      // Only checked attempts can be reconstructed from the append-only
      // ledger. Never infer reading events or discard unscored practice.
      const traced = new Set<string>();
      for (const item of p.footprints) {
        if (item.kind !== "practice") continue;
        const record = attempts.get(item.attempt!);
        if (record) {
          item.teaches = topics(b, record.question.targets).map((c) => c.id);
          item.at = record.at;
        }
        for (const id of item.teaches) traced.add(id);
      }
      for (const record of attempts.values()) {
        if (unique.has(record.id)) continue;
        const teaches = topics(b, record.question.targets).map((c) => c.id);
        p.footprints.push({
          kind: "practice",
          at: record.at,
          source: record.question.id,
          teaches,
          attempt: record.id,
        });
        for (const id of teaches) traced.add(id);
      }
      // Older saves without detailed trails still retain a visited set.
      if (attempts.size) {
        p.footprints.sort((a, b) => a.at - b.at);
        p.practiced = [...new Set([...p.practiced, ...traced])];
      }
    }
  }
  const p = state.progress[state.active];
  if ((state.route === "lesson" && !p.main) || (state.route === "drill" && !p.drafts.length))
    state.route = p.tab;
  return { state, evidence };
}

export function createSession(storage: Storage, books: Book[], preferences?: (value: State) => void) {
  const state = signal(empty(books));
  const error = signal("");
  const events = signal<Evidence[]>([]);
  // Temporary reading is a window-local stack. It never replaces a main
  // bookmark, even if the app closes while looking up a second explanation.
  const visits = signal<Visit[]>(storage.desktop?.previewVisits?.() ?? []);
  if (storage.desktop?.preview) storage.desktop.previewVisits = () => visits();
  type MapSource = {
    visits: ReturnType<typeof visits>;
    route: Route;
    tab: Tab;
    previous?: MapSource | null;
    path?: { node: string; mapLecture?: string; mapTrail?: MapPoint[]; offset: number };
  };
  const mapSource = signal<MapSource | null>(null);
  function leaveMap() {
    const source = mapSource();
    if (!source) return;
    batch(() => {
      const saved = source.path;
      go(source.route, {
        tab: source.tab,
        ...(saved
          ? {
              node: saved.node,
              mapLecture: saved.mapLecture,
              mapTrail: saved.mapTrail,
              scroll: { ...progress().scroll, map: saved.offset },
            }
          : {}),
      });
      if (saved) locate.set("");
      mapSource.set(source.previous ?? null);
      visits.set(source.visits);
    });
  }
  const review = () => visits().at(-1)?.at ?? null;
  function explore(lecture: string, section: string, sourceLink?: string) {
    const key = lecture + ":" + section;
    const history = visits();
    const prior = history.findIndex((a) => a.target === key);
    const at = { lecture, section, offset: 0 };
    if (prior >= 0) visits.set(history.slice(0, prior + 1));
    else visits.set([...history, { at, target: key, sourceLink }]);
  }
  function rememberVisit(at: Anchor) {
    const visit = visits().at(-1);
    if (visit && visit.at.lecture === at.lecture) visit.at = at;
  }
  let sourceLink: string | undefined;
  function returnToSource() {
    sourceLink = visits()[0]?.sourceLink;
    if (route() === "drill" && sourceLink) {
      restoreButton = sourceLink;
      sourceLink = undefined;
    }
    if (storage.legacy && route() === "lesson" && storage.legacy.focusAfter(review(), progress().main))
      restoreButton = "fault";
    visits.set([]);
  }
  const immersive = signal(!!storage.desktop?.previewTrace);
  const restart = signal<{ lecture: string; passage?: Passage } | null>(null);
  const locate = signal("");
  let setup: Setup | undefined;
  const choosePractice = signal(false);
  function beginSetup() {
    setup = undefined;
    choosePractice.set(true);
  }
  function closeSetup() {
    setup = undefined;
    choosePractice.set(false);
    if (progress().setup) update({}, { setup: undefined });
  }
  const mapLayer = signal<"path" | "chapters" | "review" | "search">("path");
  const query = signal("");
  const resetFind = () => {
    storage.findState = undefined;
    query.set("");
    mapLayer.set("path");
  };
  // Transient return addresses belong to this window only.
  let restoreButton = "";
  function takeFocus(id: string) {
    if (id !== restoreButton) return false;
    restoreButton = "";
    return true;
  }
  let locked = false;
  let pending: { next: State; event?: Evidence | Evidence[] } | undefined;
  function load() {
    try {
      const result = decode(storage.load(), books);
      locked = false;
      batch(() => {
        preferences?.(result.state);
        state.set(result.state);
        events.set(result.evidence);
        error.set("");
      });
    } catch {
      locked = true;
      error.set(
        "无法读取学习记录，已停止写入。请检查" + (storage.desktop ? "个人数据目录。" : "原型数据目录。"),
      );
    }
  }
  load();
  if (state().route === "practice" && state().progress[state().active]?.setup) choosePractice.set(true);
  if (storage.desktop) {
    storage.canSwitch = () => !pending;
    if (storage.desktop.preview) storage.setAppearance = (appearance) => update({ appearance });
    if (storage.findState && state().route === "map") {
      mapLayer.set("search");
      query.set(storage.findState.query);
    }
  }
  const book = () => books.find((b) => b.id === state().active)!;
  const progress = () => state().progress[state().active];
  const route = () => state().route;
  const draft = () => progress().drafts[0]?.drill ?? null;
  const origin = () => progress().drafts[0]?.origin ?? "practice";
  const address = () => review() ?? progress().main;
  function passage() {
    const source = review()
      ? visits().at(-1)?.passage
      : route() === "lesson"
        ? progress().passage
        : undefined;
    if (source && source.lecture === address()?.lecture) return source;
  }
  function markPassage(next?: PassagePoint) {
    const current = passage();
    let source: Passage | undefined;
    const prior = current?.prior?.slice() ?? [];
    if (next) {
      if (current && current.lecture === next.lecture && current.key !== next.key) {
        const { lecture, section, key, layout, delta } = current;
        prior.push({ lecture, section, key, layout, delta });
      }
      const older = prior.filter((p) => p.key !== next.key).slice(1 - maxPassages);
      source = { ...next, ...(older.length ? { prior: older } : {}) };
    } else {
      const last = prior.pop();
      if (last) source = { ...last, ...(prior.length ? { prior } : {}) };
    }
    if (review())
      visits.set(visits().map((v, i) => (i === visits().length - 1 ? { ...v, passage: source } : v)));
    else if (route() === "lesson") update({}, { passage: source });
  }
  function preferenceOnly() {
    return (
      !!pending &&
      !pending.event &&
      pending.next.progress === state().progress &&
      pending.next.route === state().route
    );
  }
  // A failed location update may be discarded by explicit choice. An
  // attempted answer, held grade or edit always retains the retry boundary.
  function positionOnly() {
    if (!pending || pending.event || locked || preferenceOnly()) return false;
    const before = state(),
      after = pending.next;
    if (before.active !== after.active || after.route === "drill" || before.route === "drill") return false;
    const original = before.progress[before.active],
      next = after.progress[after.active];
    return (
      !!original &&
      !!next &&
      original.activities === next.activities &&
      original.reflections === next.reflections &&
      original.drafts === next.drafts &&
      original.latestDaily === next.latestDaily &&
      original.freeHistory === next.freeHistory &&
      original.practiced === next.practiced
    );
  }
  function continueTemporary() {
    if (!positionOnly() || !storage.useMemory) return;
    batch(() => {
      storage.useMemory!();
      sync();
    });
  }
  function leaveStore() {
    if (positionOnly()) {
      pending = undefined;
      error.set("");
    }
    if (!pending) storage.desktop?.manage();
  }
  function cancelPreference() {
    if (!preferenceOnly()) return;
    pending = undefined;
    error.set("");
  }
  function sync() {
    if (locked || !pending) return;
    const { next, event } = pending;
    const records = Array.isArray(event) ? event : event ? [event] : [];
    try {
      storage.save(JSON.stringify(next), JSON.stringify(records));
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      if (detail.includes("学习记录中同一提交编号")) {
        error.set(
          "同一提交编号有两份不同的作答。已保留原记录和冲突副本。请先备份本册数据，核对 evidence.jsonl 与 conflict 文件后再试。",
        );
        return;
      }
      error.set(
        (preferenceOnly()
          ? "偏好未保存。"
          : positionOnly() && storage.useMemory
            ? "本次位置未保存。可重试，或暂时只在本次阅读中保留后续进度和答题。"
            : "尚未保存，退出前请重试。") +
          (/^(书库索引|书库副本|学习目录|学习记录)/.test(detail)
            ? detail.split("\n")[0]
            : "请检查个人目录的可写权限和可用空间。"),
      );
      return;
    }
    pending = undefined;
    batch(() => {
      if (records.length) {
        const ids = new Set(events().map((e) => e.id));
        events.set([...events(), ...records.filter((e) => !ids.has(e.id))]);
      }
      preferences?.(next);
      state.set(next);
      error.set("");
    });
  }
  function inlineHelp(activities: Progress["activities"]) {
    return Object.entries(activities ?? {}).flatMap(([id, a]) => {
      const question = a.frozen ?? book().questions.find((q) => q.id === id);
      return question
        ? [
            {
              question,
              hint: a.hint,
              answer:
                a.peek ||
                a.checked ||
                !!a.work?.locks.length ||
                compared(question.parts?.[0], a.work?.values[0]),
            },
          ]
        : [];
    });
  }
  // Propagate to the actual attempt as soon as another surface discloses
  // help. The source might be closed by the time the learner submits.
  function formalInline(q: Question) {
    return book()
      .lectures.find((l) => l.id === q.lecture)
      ?.sections.some((sec) =>
        sec.blocks.some((v) => v.kind === "activity" && v.question === q.id && v.record),
      );
  }
  function markInline(activities: Progress["activities"], sources: Drill[], viewed?: Question) {
    if (!sources.length && !viewed) return activities;
    const b = book();
    const help = sharedHelp(
      { book: b.id, version: b.version },
      sources,
      viewed ? [{ question: viewed, answer: true, hint: false }] : [],
    );
    if (!help.shown.size && !help.hints.size) return activities;
    let marked = activities;
    for (const q of b.questions) {
      const old = activities?.[q.id];
      if ((viewed && !old) || old?.checked || old?.peek || ((q.generator || q.capture) && !old?.frozen))
        continue;
      const flags = inlineExposure(old?.frozen ?? q, help);
      if (!((flags.outsideHint && !old?.outsideHint) || (flags.seenAnswer && !old?.seenAnswer))) continue;
      if (!formalInline(q)) continue;
      if (marked === activities) marked = { ...activities };
      marked![q.id] = {
        ...(old ?? { id: crypto.randomUUID(), choice: null, checked: false, hint: false, peek: false }),
        ...flags,
      };
    }
    return marked;
  }
  // A history row reveals a specific answer. Opening a list of past
  // attempts alone is not help. Only an explicit disclosure changes a draft.
  function affectedBy(entry: Pick<Evidence, "book" | "version" | "question">, exclude?: string) {
    if (entry.book !== book().id || entry.version !== book().version) return;
    const p = progress();
    const activities = markInline(p.activities, [], entry.question);
    const drafts = p.drafts.map((row) => {
      if (exclude === row.drill.id) return row;
      const drill = withExposure(row.drill, [], [{ question: entry.question, answer: true, hint: false }]);
      return row.drill === drill ? row : { ...row, drill };
    });
    if (activities !== p.activities || drafts.some((row, i) => row !== p.drafts[i]))
      return { activities, drafts };
  }
  // Use the same exposure rule that will be applied when help is
  // actually disclosed. A shared ID alone does not identify a variant.
  function exposureNote(q: Question, source?: string, all = false) {
    const p = progress();
    const impacted = affectedBy({ book: book().id, version: book().version, question: q }, source);
    // A live drill can disclose the answer to an unstarted, fixed formal
    // question. Looking at a history row only affects existing drafts.
    const freshInline =
      source &&
      !p.activities?.[q.id] &&
      !q.generator &&
      !q.capture &&
      q.parts?.[0]?.kind !== "self-assess" &&
      formalInline(q);
    if (!impacted && !freshInline) return "";
    const labels: string[] = [];
    impacted?.drafts.forEach((row, i) => {
      const drill = row.drill;
      if (drill === p.drafts[i].drill) return;
      const index = drill.questions.findIndex((item) => item.id === q.id);
      const topic = drill.mode === "exam" ? "考试" : "日常练习";
      labels.push(
        topic +
          "「" +
          drill.plan.title +
          "」共 " +
          drill.questions.length +
          " 题，" +
          (index < 0 ? "巩固题" : "第 " + (index + 1) + " 题"),
      );
    });
    if (source && (freshInline || (impacted && p.activities !== impacted.activities))) {
      if (!labels.length) return "此题也用于随文测评。查看提示或核对答案后，随文测评不再算独立作答。";
      labels.push("尚未提交的随文测评");
    }
    if (!labels.length) return "";
    const text = all
      ? labels.join("、")
      : labels.slice(0, 2).join("、") + (labels.length > 2 ? "等 " + labels.length + " 处" : "");
    return "在此查看提示或核对答案，" + text + "也会记为使用帮助。";
  }
  function showAnswer(entry: Evidence) {
    const affected = affectedBy(entry);
    if (affected) update({}, affected);
  }
  function update(values: Partial<State>, data?: Partial<Progress>, event?: Evidence | Evidence[]) {
    if (locked || pending) return;
    const s = state();
    const next = { ...s, ...values };
    if (data) {
      const old = progress();
      const opened = values.route === "drill" && data.drafts?.[0]?.drill;
      if (opened && data.drafts && data.drafts.length > 1) {
        // Entering a checked draft or an archived recap can show its
        // feedback without causing a new answer event.
        data = {
          ...data,
          drafts: data.drafts.map((row, i) => {
            if (!i) return row;
            const drill = withExposure(row.drill, [opened]);
            return row.drill === drill ? row : { ...row, drill };
          }),
        };
      }
      if (data.drafts || data.activities) {
        const drafts = data.drafts ?? old.drafts;
        const base = data.activities ?? old.activities;
        const marked = markInline(
          base,
          drafts.map((x) => x.drill),
        );
        if (marked !== base) data = { ...data, activities: marked };
      }
      if (data.activities && old.drafts.length) {
        const help = inlineHelp(data.activities);
        data = {
          ...data,
          drafts: (data.drafts ?? old.drafts).map((entry) => {
            const marked = withExposure(entry.drill, [], help);
            return marked === entry.drill ? entry : { ...entry, drill: marked };
          }),
        };
      }
      const previous = old.main;
      // A chapter has its own reading cursor. Explicit anchor jumps still win.
      const bookmarks =
        previous && data.main && data.main.lecture !== previous.lecture
          ? { ...old.bookmarks, [previous.lecture]: previous }
          : old.bookmarks;
      next.progress = { ...s.progress, [s.active]: { ...old, ...data, bookmarks } };
    }
    pending = { next, event };
    sync();
  }
  function go(route: Route, values?: Partial<Progress>, active?: string) {
    batch(() => {
      immersive.set(false);
      if (choosePractice() && (active === undefined || active === state().active)) {
        values = { ...values, setup: route === "drill" ? undefined : setup };
      }
      setup = undefined;
      const targetProgress = state().progress[active ?? state().active];
      choosePractice.set(
        route === "practice" && !!(values && "setup" in values ? values.setup : targetProgress.setup),
      );
      resetFind();
      visits.set([]);
      mapSource.set(null);
      if (route !== "lesson") fromDirectory = undefined;
      if (route !== "read") returning = undefined;
      update({ route, active: active ?? state().active }, values);
    });
  }
  function open(b: Book) {
    go(state().progress[b.id].tab, undefined, b.id);
  }
  let fromDirectory: { lecture: string; anchor?: string } | undefined;
  let returning: { lecture: string; anchor?: string; fromList: boolean } | undefined;
  function tab(t: Tab) {
    if (t === "practice" && route() === "practice" && choosePractice()) return;
    const current = progress().main?.lecture;
    if (t === "read" && current && (route() === "lesson" || route() === "shelf")) {
      const original = route() === "lesson" && fromDirectory?.lecture === current;
      returning = {
        lecture: current,
        anchor: original ? fromDirectory?.anchor : undefined,
        fromList: original,
      };
    }
    go(t, { tab: t });
  }
  function start(lecture: string, section?: string, fromMap = false) {
    fromDirectory = route() === "read" ? { lecture, anchor: section } : undefined;
    const l = book().lectures.find((l) => l.id === lecture)!;
    const p = progress();
    const remembered = p.main?.lecture === lecture ? p.main : p.bookmarks?.[lecture];
    go("lesson", {
      tab: "read",
      passage: undefined,
      main:
        !section && remembered
          ? remembered
          : { lecture, section: section ?? l.sections[0].anchor, offset: 0 },
      fromMap,
      studyLecture: lecture,

      studyNode: fromMap
        ? progress().node || undefined
        : (l.sections.find((a) => a.anchor === (section ?? remembered?.section))?.teaches[0] ??
          l.sections[0].teaches[0]),
    });
  }
  function previousMapPoint() {
    const p = progress();
    const at = p.mapTrail?.at(-1);
    if (!at) return;
    batch(() => {
      locate.set(at.node);
      update(
        {},
        {
          node: at.node,
          mapLecture: at.lecture,
          mapTrail: p.mapTrail?.slice(0, -1),
          scroll: { ...p.scroll, map: 0 },
        },
      );
    });
  }
  function back() {
    if (choosePractice()) {
      closeSetup();
      return;
    }
    if (immersive()) {
      restoreButton = "expand";
      immersive.set(false);
      return;
    }
    const source = passage();
    if (source) {
      markPassage();
      restart.set({ lecture: source.lecture, passage: source });
      return;
    }
    if (review()) {
      if (visits().length > 1) {
        sourceLink = visits().at(-1)?.sourceLink;
        visits.set(visits().slice(0, -1));
      } else returnToSource();
      return;
    }
    if (route() === "map" && mapLayer() !== "path") {
      resetFind();
      return;
    }
    if (route() === "map" && progress().mapTrail?.length) return previousMapPoint();
    if (route() === "map" && mapSource()) return leaveMap();
    if (route() === "lesson") tab(progress().fromMap ? "map" : "read");
    else if (route() === "drill" && progress().drafts[0]?.drill.summary) finish();
    else if (route() === "drill")
      go("practice", { tab: "practice", scroll: { ...progress().scroll, practice: 0 } });
    else if (route() !== "shelf") go("shelf");
  }
  function startPractice(plan: Plan, mode: Mode) {
    if ((plan.mode === "exam") !== (mode === "exam")) return;
    const p = progress();
    const origin = route() === "lesson" ? (p.fromMap ? "map" : "lesson") : p.tab;
    const old =
      p.drafts.find((d) => d.drill.plan === plan && d.drill.mode === mode) ??
      p.drafts.find((d) => sameDrill(d.drill, plan, mode));
    // Reopening a revision must use the saved draft. A stale plan must not
    // create a blank drill that appears to be based on a checked response.
    if (!old && rubricOrigin(plan.id)) return;
    const drill = withExposure(
      old?.drill ?? makeDrill(book(), plan, mode),
      p.drafts.map((d) => d.drill),
      inlineHelp(p.activities),
    );
    const source: Resume = old ?? {
      drill,
      origin,
      lesson: origin === "lesson" ? (p.main ?? undefined) : undefined,
      map:
        origin === "map"
          ? { node: p.node, lecture: p.mapLecture, via: p.mapTrail, offset: p.scroll.map }
          : undefined,
    };
    go("drill", {
      ...(source.map?.node ? { studyNode: source.map.node, studyLecture: source.map.lecture } : {}),
      drafts: [{ ...source, drill }, ...p.drafts.filter((d) => d !== old)],
    });
  }
  function reviseRubric(edition: Book, id: string) {
    if (book() !== edition) return;
    const p = progress();
    const current = draft();
    let q: Question, saved: Evidence | Drill["answers"][number], mode: "daily" | "free";
    if (route() === "drill" && current && current.mode !== "exam") {
      const slot = current.summary ? current.detail : current.index;
      if (slot === undefined || current.answers[slot]?.id !== id) return;
      q = current.questions[slot];
      saved = current.answers[slot];
      mode = current.mode;
    } else if (route() === "practice" || route() === "map") {
      const event = events().find((e) => e.id === id && dailyRubric(edition, e));
      if (!event) return;
      q = event.question;
      saved = event;
      mode = "daily";
    } else return;
    const work = copyRubric(q, saved.work);
    if (!work || saved.results?.[0]?.source !== "review" || q.scope !== "standalone") return;
    const others = p.drafts.map((d) => d.drill);
    const pending = pendingRevision(others, id);
    if (pending) {
      if (pending.mode === mode && pending.questions[0].id === q.id) startPractice(pending.plan, mode);
      return;
    }
    const drill = withExposure(
      {
        ...makeDrill(edition, rubricPlan(q, saved), mode),
        work,
        hint: saved.hint,
        ...(mode === "daily" ? { revealed: [q.id] } : {}),
      },
      others,
      inlineHelp(p.activities),
    );
    const entry: Resume =
      route() === "map"
        ? {
            drill,
            origin: "map",
            map: { node: p.node, lecture: p.mapLecture, via: p.mapTrail, offset: p.scroll.map },
          }
        : { drill, origin: "practice" };
    go("drill", { drafts: [entry, ...p.drafts] });
  }
  // A paused parent may have been finished or advanced independently.
  // Return only to the exact feedback or recap that is still present.
  function rubricReturn() {
    const d = draft();
    const origin = d && rubricOrigin(d.plan.id);
    if (!origin) return;
    return progress()
      .drafts.slice(1)
      .find(({ drill }) => {
        const index = drill.summary ? drill.detail : drill.index;
        return drill.mode === d.mode && index !== undefined && drill.answers[index]?.id === origin;
      });
  }
  function abandonExam(id: string) {
    const p = progress();
    const target = p.drafts.find((d) => d.drill.id === id);
    if (route() !== "practice" || !target?.drill.exam || target.drill.summary) return;
    update({}, { drafts: p.drafts.filter((d) => d !== target) });
  }
  function latestDaily() {
    const p = progress(),
      prev = p.latestDaily;
    return prev && !p.drafts.some((d) => d.drill.id === prev.id || d.previous?.id === prev.id)
      ? prev
      : undefined;
  }
  function reopenDaily() {
    const daily = latestDaily();
    if (route() !== "practice" || !daily) return;
    go("drill", { drafts: [{ drill: daily, origin: "practice" }, ...progress().drafts] });
  }
  function corrections() {
    const current = draft();
    if (route() !== "drill" || !current?.summary || current.mode !== "free") return;
    const plan = mistakePlan(book(), events());
    if (!plan) return;
    const ids = new Set(current.questions.map((q) => q.id));
    const questions = plan.questions.filter((id) => ids.has(id));
    if (questions.length) return { ...plan, questions, title: "独立订正" };
  }
  function continueHelp(id: string) {
    const p = progress();
    const [current, ...rest] = p.drafts;
    const source = rest.find((row) => row.drill.id === id);
    if (
      route() !== "drill" ||
      !current?.drill.summary ||
      !source ||
      source.drill.summary ||
      source.drill.exam
    )
      return;
    // Close this recap in the same write as resuming the exact pending
    // source. Never synthesize an assisted retake just to reach the source.
    go("drill", {
      ...archiveFree(p, current.drill),
      drafts: [source, ...rest.filter((row) => row !== source)],
    });
  }
  function correctMistakes() {
    const plan = corrections();
    if (!plan) return;
    const p = progress(),
      [source, ...others] = p.drafts;
    const old = others.find((d) => sameDrill(d.drill, plan, "daily"));
    const drill = withExposure(
      old?.drill ?? makeDrill(book(), plan, "daily"),
      others.map((d) => d.drill),
      inlineHelp(p.activities),
    );
    go("drill", {
      ...archiveFree(p, source.drill),
      drafts: [{ ...(old ?? source), drill, previous: undefined }, ...others.filter((d) => d !== old)],
    });
  }
  function reopenFree(id: string) {
    const p = progress(),
      archived = p.freeHistory?.find((a) => a.id === id);
    if (
      !archived ||
      route() !== "practice" ||
      p.drafts.some((d) => d.drill.id === id || d.previous?.id === id)
    )
      return;
    go("drill", { drafts: [{ drill: { ...archived, detail: undefined }, origin: "practice" }, ...p.drafts] });
  }
  function reopenExam(drill: Drill) {
    const drafts = progress().drafts;
    if (drill.mode !== "exam" || !drill.summary || drafts.some((item) => item.drill.id === drill.id)) return;
    const p = progress();
    const origin = route() === "map" ? "map" : route() === "lesson" ? "lesson" : "practice";
    go("drill", {
      drafts: [
        {
          drill,
          origin,
          map:
            origin === "map"
              ? { node: p.node, lecture: p.mapLecture, via: p.mapTrail, offset: p.scroll.map }
              : undefined,
          lesson: origin === "lesson" ? (p.main ?? undefined) : undefined,
        },
        ...drafts,
      ],
    });
  }
  function saveDrill(drill: Drill, event?: Evidence | Evidence[]) {
    drill = storeDraft(drill);
    const p = progress();
    const source = p.drafts[0];
    const previous =
      source.previous ??
      (source.drill.summary && drill.mode === "free" && isRetry(drill.plan.id) && drill.id !== source.drill.id
        ? source.drill
        : undefined);
    // The first result after handing in a fresh paper judges the answers
    // the learner just gave. Its verdicts can disclose an overlapping
    // problem even before opening an explanation. A later visit to an
    // archive has no such effect. Keep this in the same write as grading.
    const judged =
      drill.exam && drill.summary && !source.drill.summary && drill.id === source.drill.id && event
        ? drill.questions.map((question) => ({ question, answer: true, hint: false }))
        : [];
    let activities = p.activities;
    for (const check of judged) activities = markInline(activities, [], check.question);
    const others = p.drafts.slice(1).map((entry) => {
      const marked = withExposure(entry.drill, [drill], judged);
      return marked === entry.drill ? entry : { ...entry, drill: marked };
    });
    // Only explicit checks leave a footprint. Peeking, continuing and
    // reopening an already-graded answer must not count as another attempt.
    const firstNew = drill.id === source.drill.id ? source.drill.answers.length : 0;
    const checks = drill.answers.slice(firstNew).flatMap((answer, i) =>
      !answered(answer)
        ? []
        : [
            {
              id: answer.id,
              at: answer.at,
              question: drill.questions[firstNew + i],
            },
          ],
    );
    update(
      {},
      {
        drafts: [{ ...source, drill, previous }, ...others],
        ...(activities === p.activities ? {} : { activities }),
        ...(drill.mode === "daily" && drill.summary && !source.drill.summary
          ? { latestDaily: { ...drill, detail: undefined } }
          : {}),
        ...practiceTrail(checks),
        ...archiveFree(p, source.drill),
      },
      event,
    );
  }
  function practiceTrail(
    checks: { id: string; at: number; question: { id: string; targets: string[] } }[],
  ): Partial<Progress> {
    if (!checks.length) return {};
    const p = progress();
    const practiced = new Set(p.practiced);
    const footprints = [...(p.footprints ?? [])];
    for (const { id, at, question } of checks) {
      const teaches = topics(book(), question.targets).map((c) => c.id);
      for (const target of teaches) practiced.add(target);
      footprints.push({ kind: "practice", at, source: question.id, teaches, attempt: id });
    }
    return { practiced: [...practiced], footprints };
  }
  function archiveFree(p: Progress, drill: Drill): Partial<Progress> {
    if (drill.mode !== "free" || !drill.summary || p.freeHistory?.some((d) => d.id === drill.id)) return {};
    return { freeHistory: [{ ...drill, detail: undefined }, ...(p.freeHistory ?? [])] };
  }
  function finish() {
    const target = origin();
    const p = progress();
    const source = p.drafts[0];
    if (source.previous) {
      go("drill", {
        ...archiveFree(p, source.drill),
        drafts: [{ ...source, drill: source.previous, previous: undefined }, ...p.drafts.slice(1)],
      });
      return;
    }
    const parent = rubricReturn();
    if (parent) {
      go("drill", {
        ...archiveFree(p, source.drill),
        drafts: [parent, ...p.drafts.slice(1).filter((d) => d !== parent)],
      });
      return;
    }
    go(target, {
      ...archiveFree(p, source.drill),
      drafts: p.drafts.slice(1),
      tab: target === "lesson" ? "read" : target,
      ...(source.lesson ? { main: source.lesson, fromMap: false } : {}),
      ...(source.map
        ? {
            node: source.map.node,
            mapLecture: source.map.lecture,
            mapTrail: source.map.via,
            scroll: { ...p.scroll, map: source.map.offset },
          }
        : {}),
    });
  }
  return {
    state,
    books,
    desktop: storage.desktop,
    legacy: storage.legacy,
    book,
    progress,
    route,
    error,
    events,
    review,
    reviewTarget: () => visits().at(-1)?.target.split(":")[1],
    immersive,
    locate,
    mapLayer,
    choosePractice,
    beginSetup,
    rememberSetup: (value: Setup) => {
      if (choosePractice()) setup = value;
    },
    findOffset: () => storage.findState?.offset ?? 0,
    rememberSearch: (offset: number) => {
      if (storage.desktop)
        storage.findState = mapLayer() === "search" ? { query: query(), offset } : undefined;
    },
    query,
    resetFind,
    find: () =>
      batch(() => {
        tab("map");
        mapLayer.set("search");
      }),
    draft,
    origin,
    address,
    takeFocus,
    takeSourceLink: () => {
      const value = sourceLink;
      sourceLink = undefined;
      return value;
    },
    preferenceOnly,
    cancelPreference,
    retry: () => (locked ? load() : sync()),
    update,
    open,
    tab,
    go,
    start,
    back,
    startPractice,
    affectedBy,
    exposureNote,
    disclosure: (q: Question, exclude?: string) =>
      !!affectedBy({ book: book().id, version: book().version, question: q }, exclude),
    showAnswer,
    takeDirectoryReturn: () => {
      const value = returning;
      returning = undefined;
      return value;
    },
    reopenExam,
    latestDaily,
    reopenDaily,
    corrections,
    correctMistakes,
    continueHelp,
    reopenFree,
    reviseRubric,
    rubricReturn,
    abandonExam,
    saveDrill,
    practiceTrail,
    finish,
    unread: (id: string) => {
      if (progress().read.includes(id)) update({}, { read: progress().read.filter((v) => v !== id) });
    },
    complete: (id: string) => {
      if (progress().read.includes(id)) return;
      const lecture = book().lectures.find((v) => v.id === id);
      if (!lecture) return;
      update(
        {},
        {
          read: [...progress().read, id],
          footprints: [
            ...(progress().footprints ?? []),
            {
              kind: "read",
              at: Date.now(),
              source: id,
              teaches: [...new Set(lecture.sections.flatMap((v) => v.teaches))],
            },
          ],
        },
      );
    },
    passage,
    markPassage,
    restart,
    restartLecture: () => {
      const at = progress().main;
      if (!at) return;
      const l = book().lectures.find((v) => v.id === at.lecture)!;
      start(l.id, l.sections[0].anchor, progress().fromMap);
      restart.set({ lecture: l.id });
    },
    mapSource,
    leaveMap,
    previousMapPoint,
    jump: (id: string, lecture?: string, via?: MapPoint[]) => {
      // Reading a passage from a map is a new return address. The same
      // concept may occur on many paths, so retain the source occurrence.
      const p = progress();
      const nested = (route() === "map" && !!review()) || (route() === "lesson" && p.fromMap);
      const source: MapSource | null =
        route() === "lesson" || route() === "drill" || nested
          ? {
              route: route(),
              tab: p.tab,
              visits: visits(),
              previous: mapSource(),
              path: nested
                ? { node: p.node, mapLecture: p.mapLecture, mapTrail: p.mapTrail, offset: p.scroll.map }
                : undefined,
            }
          : mapSource();
      batch(() => {
        locate.set(id);
        go("map", {
          node: id,
          mapLecture: lecture ?? address()?.lecture,
          mapTrail: via,
          tab: "map",
          scroll: { ...progress().scroll, map: 0 },
        });
        mapSource.set(source);
      });
    },
    explore,
    rememberVisit,
    returnToSource,
    reviewDepth: () => visits().length,
    canLeaveStore: () => !pending || positionOnly(),
    positionOnly,
    leaveStore,
    canUseMemory: () => !!storage.useMemory && positionOnly(),
    continueTemporary,
  };
}
export type Session = ReturnType<typeof createSession>;
