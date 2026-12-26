import { compared, objective } from "./behavior";
import { isRubric, rubricOrigin } from "./rubric";
import type { Book, Plan, Question } from "./content";

import {
  equal,
  freezeQuestion,
  grade,
  matchesQuestion,
  ready,
  validWork,
  checkpoint,
  type Work,
  type Result,
  display,
} from "./behavior";
export type Mode = "daily" | "free" | "exam";
export interface Sheet {
  choice: number | null;
  work?: Work;
}

export interface Answer extends Sheet {
  // Incomplete free work stays with the recap without being scored.
  skippedWork?: Work;
  results?: Result[];
  id: string;
  choice: number | null;
  correct: boolean;
  seenAnswer?: boolean;
  hint: boolean;
  peek: boolean;
  at: number;
}

export interface Evidence extends Answer {
  book: string;
  version: string;
  session: string;
  plan: string;
  mode: "daily" | "assessment" | "exam";
  grading: "single-choice-v1" | "parts-v1";
  index: number;
  question: Question;
}

export interface Drill extends Sheet {
  exam?: { sheets: Sheet[]; stage: "answer" | "review" | "confirm" | "finished" };
  id: string;
  book: string;
  version: string;
  mode: Mode;
  plan: Plan;
  questions: Question[];
  variant?: Question;
  index: number;
  answers: Answer[];
  choice: number | null;
  hint: boolean;
  peek: boolean;
  summary: boolean;
  revealed?: string[];
  hinted?: string[];
  detail?: number;
  explanation?: boolean;
}

function standalone(book: Book, id: string) {
  return book.questions.find((question) => question.id === id && question.scope === "standalone");
}

function sameList(a: unknown, b: string[]) {
  return Array.isArray(a) && a.length === b.length && a.every((value, i) => value === b[i]);
}

// Authored plans can name one replacement. Host selections and replays never add slots.
function validPlan(plan: Plan, book: Book, mode: Mode) {
  if (!plan || typeof plan.title !== "string" || !Array.isArray(plan.questions) || !plan.questions.length)
    return false;
  const declared = book.plans.find((p) => p.id === plan.id);
  if (declared) {
    return (
      (declared.mode === "exam") === (mode === "exam") &&
      declared.mode === plan.mode &&
      declared.reserve === plan.reserve &&
      plan.title === declared.title &&
      sameList(plan.questions, declared.questions) &&
      plan.review?.missed === declared.review?.missed &&
      plan.review?.variant === declared.review?.variant
    );
  }
  if (
    mode === "exam" ||
    plan.mode === "exam" ||
    plan.reserve !== undefined ||
    plan.review ||
    new Set(plan.questions).size !== plan.questions.length
  )
    return false;
  if (rubricOrigin(plan.id)) {
    const q = standalone(book, plan.questions[0]);
    return plan.questions.length === 1 && isRubric(q) && !examItems(book).has(q.id);
  }
  const reserved = examItems(book);
  const concept = book.concepts.find((c) => "topic:" + c.id === plan.id || "topic-" + c.id === plan.id);
  const lecture = book.lectures.find((l) => "lecture:" + l.id === plan.id);
  if (
    !lecture &&
    !concept &&
    plan.id !== "mistakes" &&
    plan.id !== "practice:mistakes" &&
    plan.id !== "practice:all" &&
    !(isRetry(plan.id) && mode === "free")
  )
    return false;
  return plan.questions.every((id) => {
    const question = standalone(book, id);
    return (
      question &&
      (!reserved.has(id) || isRetry(plan.id) || plan.id === "practice:mistakes") &&
      (!lecture || lecture.id === question.lecture) &&
      (!concept || question.targets.some((t) => t === concept.id || concept.objectives?.includes(t)))
    );
  });
}

// Only the pre-release client used the bare names. New host IDs always
// contain a colon, outside the package's author ID alphabet.
export function isRetry(id: string) {
  return id === "retry" || id === "retry:original" || id === "retry:similar";
}

// A reserved exam is withheld from discovery until hand-in. Once submitted,
// the learner may still review an actual mistake or retry their own instance.
export function examItems(book: Book) {
  return new Set(book.plans.filter((p) => p.mode === "exam" && p.reserve).flatMap((p) => p.questions));
}
export function poolItems(book: Book) {
  const reserved = examItems(book);
  return book.questions.filter((q) => q.scope === "standalone" && !reserved.has(q.id));
}
export function practiceScope(book: Book, evidence: Evidence[]) {
  // The same independent correction settles a mistake for both the
  // retry queue and selection by topic, lecture or whole book.
  const pending = new Set(mistakePlan(book, evidence)?.questions);
  const latest = new Map<string, { rank: number; order: number }>();
  evidence.forEach((e, i) => {
    if (e.book === book.id && e.version === book.version && e.question.scope === "standalone") {
      const assisted = e.hint || e.seenAnswer;
      latest.set(e.question.id, {
        rank: pending.has(e.question.id) ? 0 : assisted || e.results?.some((r) => !objective(r)) ? 2 : 3,
        order: i,
      });
    }
  });
  const questions = poolItems(book).sort((a, b) => {
    const x = latest.get(a.id),
      y = latest.get(b.id);
    return (x?.rank ?? 1) - (y?.rank ?? 1) || (x?.order ?? 0) - (y?.order ?? 0);
  });
  const byLecture = new Map<string, string[]>(),
    byTopic = new Map<string, string[]>();
  const ids = new Map<string, string>();
  for (const c of book.concepts) for (const id of [c.id, ...(c.objectives ?? [])]) ids.set(id, c.id);
  function put(index: Map<string, string[]>, key: string, q: string) {
    const list = index.get(key) ?? [];
    list.push(q);
    index.set(key, list);
  }
  for (const q of questions) {
    put(byLecture, q.lecture, q.id);
    for (const id of new Set(q.targets.map((t) => ids.get(t)))) if (id) put(byTopic, id, q.id);
  }
  const all: Plan = { id: "practice:all", title: "全书练习", questions: questions.map((q) => q.id) };
  const chapters: Plan[] = book.lectures.flatMap((l, i) =>
    byLecture.has(l.id)
      ? [
          {
            id: "lecture:" + l.id,
            title: "第 " + (i + 1) + " 节　" + l.title,
            questions: byLecture.get(l.id)!,
          },
        ]
      : [],
  );
  const topics: Plan[] = book.concepts.flatMap((c) =>
    byTopic.has(c.id) ? [{ id: "topic:" + c.id, title: c.title, questions: byTopic.get(c.id)! }] : [],
  );
  return { all, chapters, topics };
}

export function takeQuestions(plan: Plan, count: number): Plan {
  if (
    !Number.isSafeInteger(count) ||
    count <= 0 ||
    count > plan.questions.length ||
    plan.mode === "exam" ||
    plan.review ||
    !plan.id.includes(":")
  )
    throw Error("请在可练习的范围内选择题量");
  return { ...plan, questions: plan.questions.slice(0, count) };
}

// Replaying an error keeps the exact instance. A transfer exercise must
// change the conditions, without silently adding unrelated targets.
export function transferItems(
  book: Book,
  originals: Question[],
  previous: Question[] = originals,
): Question[] {
  const used = new Set(originals.map((q) => q.id));
  const next: Question[] = [];
  const pool = poolItems(book);
  for (const q of originals) {
    if (q.instance) {
      const base = standalone(book, q.id);
      if (!base?.generator) continue;
      let item = freezeQuestion(base);
      if (item.instance!.address === q.instance.address) {
        const offset = Math.ceil(4294967296 / 1664525 / 32);
        item = freezeQuestion(base, (q.instance.seed + offset) >>> 0);
      }
      if (item.instance!.address !== q.instance.address) next.push(item);
      continue;
    }
    const named = book.plans.find((p) => p.review?.missed === q.id)?.review?.variant;
    const similar = pool.filter(
      (v) =>
        !used.has(v.id) &&
        v.targets.length === q.targets.length &&
        v.targets.every((t) => q.targets.includes(t)),
    );
    const fresh = similar.filter((item) => !previous.some((old) => old.id === item.id));
    const alt =
      fresh.find((v) => v.id === named) ??
      fresh.find(
        (v) =>
          v.prompt !== q.prompt && v.parts?.map((p) => p.kind).join() === q.parts?.map((p) => p.kind).join(),
      ) ??
      fresh.find((v) => v.prompt !== q.prompt);
    if (alt) {
      used.add(alt.id);
      next.push(freezeQuestion(alt));
    }
  }
  return next;
}
function snapshot(book: Book, id: string) {
  const question = standalone(book, id);
  if (!question) throw new Error("练习题无法独立作答");
  return freezeQuestion(question);
}

function emptyExam(plan: Plan): Drill["exam"] {
  return { stage: "answer", sheets: plan.questions.map(() => ({ choice: null })) };
}
export function makeDrill(book: Book, plan: Plan, mode: Mode): Drill {
  if (!validPlan(plan, book, mode)) throw new Error("练习范围与教材不匹配");
  return {
    id: crypto.randomUUID(),
    book: book.id,
    version: book.version,
    mode,
    plan: { ...plan, questions: [...plan.questions], review: plan.review && { ...plan.review } },
    ...(mode === "exam" ? { exam: emptyExam(plan) } : {}),
    questions: plan.questions.map((id) => snapshot(book, id)),
    variant: plan.review && snapshot(book, plan.review.variant),
    index: 0,
    answers: [],
    choice: null,
    hint: false,
    peek: false,
    summary: false,
  };
}

export const checked = (state: Drill) => state.answers.length > state.index;
const validChoice = (n: number, q: Question) =>
  Number.isInteger(n) && n >= 0 && !!q.options && n < q.options.length;
const answerId = (session: string, index: number) => session + "-" + index;

export function validSheet(q: Question, sheet: Sheet, final: boolean, exam = false): boolean {
  if (!sheet) return false;
  return q.parts
    ? sheet.choice === null && (sheet.work === undefined ? !final : validWork(q, sheet.work, final, exam))
    : sheet.work === undefined && (sheet.choice === null ? !final : validChoice(sheet.choice, q));
}
export const answered = (a: Sheet) => a.choice !== null || a.work !== undefined;
export function completion(d: Drill) {
  if (d.summary && d.questions.every(isRubric)) return "已核对 " + d.answers.length + " 题";
  if (d.summary)
    return "答对 " + d.answers.filter((a) => a.correct).length + " / " + d.questions.length + " 题";
  const count = d.exam
    ? d.questions.filter((q, i) => validSheet(q, d.exam!.sheets[i], true, true)).length
    : d.answers.length;
  return "已答 " + count + " / " + d.questions.length + " 题";
}

export function canSubmit(d: Drill) {
  const q = d.questions[d.index];
  return q.parts ? ready(q, d.work, d.mode === "exam") : validSheet(q, d, true);
}
export function responseLabel(q: Question, answer?: Sheet) {
  if (q.parts)
    return q.parts
      .map((p, i) => display(p, answer ? (answer.work?.values[i] ?? null) : undefined))
      .join("，");
  return answer ? (answer.choice === null ? "未作答" : q.options[answer.choice]) : q.options[q.correct];
}
function score(q: Question, sheet: Sheet, exam: boolean) {
  if (!validSheet(q, sheet, true, exam)) throw Error("作答未完成");
  if (q.parts) {
    const results = grade(q, sheet.work!, exam);
    return { choice: null, work: sheet.work, results, correct: results.every((r) => r.correct) };
  }
  return { choice: sheet.choice, correct: sheet.choice === q.correct };
}
export function record(
  q: Question,
  sheet: Sheet,
  meta: Pick<
    Evidence,
    "session" | "index" | "plan" | "book" | "version" | "mode" | "hint" | "at" | "seenAnswer"
  >,
): Evidence {
  return {
    ...meta,
    id: answerId(meta.session, meta.index),
    question: q,
    grading: q.parts ? "parts-v1" : "single-choice-v1",
    peek: false,
    ...score(q, sheet, meta.mode === "exam"),
  };
}
export function submit(state: Drill): { state: Drill; event?: Evidence } {
  const question = state.questions[state.index];
  if (checked(state) || state.mode === "exam" || !canSubmit(state)) return { state };
  if (question.parts) {
    const step = checkpoint(question, state.work);
    if (step) return { state: { ...state, work: step } };
  }
  const answer: Answer = {
    id: answerId(state.id, state.index),
    at: Date.now(),
    hint: state.hint,
    peek: state.peek,
    ...(state.revealed?.includes(question.id) ? { seenAnswer: true } : {}),
    ...score(question, state, false),
  };
  const next = { ...state, answers: [...state.answers, answer] };
  if (state.mode === "free") return { state: next };
  return {
    state: next,
    event: {
      ...answer,
      book: state.book,
      version: state.version,
      session: state.id,
      plan: state.plan.id,
      index: state.index,
      mode: "daily",
      grading: question.parts ? "parts-v1" : "single-choice-v1",
      question,
    },
  };
}

export function selectExam(
  d: Drill,
  index: number,
  stage: "answer" | "review" | "confirm" = "answer",
): Drill {
  if (!d.exam || d.summary || !Number.isInteger(index) || !d.questions[index]) return d;
  const sheets = d.exam.sheets.slice();
  sheets[d.index] = { choice: d.choice, work: d.work };
  const next = sheets[index];
  if (stage === "confirm" && !sheets.every((sheet, i) => validSheet(d.questions[i], sheet, true, true)))
    return d;
  return { ...d, index, choice: next.choice, work: next.work, exam: { stage, sheets } };
}
export function storeDraft(d: Drill) {
  return d.exam && !d.summary
    ? selectExam(d, d.index, d.exam.stage === "finished" ? "review" : d.exam.stage)
    : d;
}
export function handIn(d: Drill): { state: Drill; events: Evidence[] } {
  if (
    !d.exam ||
    d.exam.stage !== "confirm" ||
    d.summary ||
    d.mode !== "exam" ||
    !d.exam.sheets.every((a, i) => validSheet(d.questions[i], a, true, true))
  )
    return { state: d, events: [] };
  const at = Date.now();
  const answers: Answer[] = d.questions.map((q, i) => ({
    id: answerId(d.id, i),
    at,
    // Exam controls never disclose feedback. Carry only help obtained
    // on this same item in a concurrent task, without changing its score.
    hint: !!d.hinted?.includes(q.id),
    ...(d.revealed?.includes(q.id) ? { seenAnswer: true } : {}),
    peek: false,
    ...score(q, d.exam!.sheets[i], true),
  }));
  const events: Evidence[] = answers.map((answer, i) => ({
    ...answer,
    book: d.book,
    version: d.version,
    session: d.id,
    plan: d.plan.id,
    index: i,
    mode: "exam",
    grading: d.questions[i].parts ? "parts-v1" : "single-choice-v1",
    question: d.questions[i],
  }));
  return { state: { ...d, exam: { ...d.exam, stage: "finished" }, answers, summary: true }, events };
}

// Reconstruct an intact hand-in from the journal. Opening a result never
// calls the generator, appends evidence, or infers responses for missing rows.
export function lastExam(book: Book, plan: Plan, evidence: Evidence[]): Drill | undefined {
  if (plan.mode !== "exam") return;
  let latest: Evidence | undefined;
  for (let i = evidence.length - 1; i >= 0; i--) {
    const item = evidence[i];
    if (
      item.book === book.id &&
      item.version === book.version &&
      item.mode === "exam" &&
      item.plan === plan.id
    ) {
      latest = item;
      break;
    }
  }
  if (!latest) return;
  const events = evidence.filter((e) => e.session === latest.session).sort((a, b) => a.index - b.index);
  if (
    events.length !== plan.questions.length ||
    events.some(
      (e, i) =>
        e.at !== latest.at ||
        e.index !== i ||
        e.mode !== "exam" ||
        e.plan !== plan.id ||
        e.book !== book.id ||
        e.version !== book.version ||
        e.question.id !== plan.questions[i],
    )
  )
    return;
  const revealed = events.filter((e) => e.seenAnswer).map((e) => e.question.id);
  const hinted = events.filter((e) => e.hint).map((e) => e.question.id);
  const answers = events.map(({ id, choice, correct, hint, seenAnswer, peek, at, work, results }) => ({
    ...(seenAnswer ? { seenAnswer: true } : {}),
    id,
    choice,
    correct,
    hint,
    peek,
    at,
    work,
    results,
  }));
  const sheets = answers.map(({ choice, work }) => ({ choice, work }));
  const summary: Drill = {
    id: latest.session,
    book: book.id,
    version: book.version,
    mode: "exam",
    plan,
    questions: events.map((e) => e.question),
    ...(revealed.length ? { revealed } : {}),
    ...(hinted.length ? { hinted } : {}),
    answers,
    index: 0,
    ...sheets[0],
    hint: false,
    peek: false,
    summary: true,
    exam: { stage: "finished", sheets },
  };
  return validateDrill(summary, book) ? summary : undefined;
}

export function viewed(state: Drill): Drill {
  if (state.mode !== "free" || checked(state) || !state.peek || state.choice !== null || state.summary)
    return state;
  const item = {
    id: answerId(state.id, state.index),
    choice: null,
    correct: false,
    hint: state.hint,
    peek: true,
    skippedWork: state.work,
    at: Date.now(),
  };
  return advance({ ...state, work: undefined, answers: [...state.answers, item] });
}

export function sameDrill(drill: Drill, plan: Plan, mode: Drill["mode"]) {
  if (drill.mode !== mode || drill.plan.id !== plan.id) return false;
  // A partial answer can re-rank the pool. The user chose a scope and count,
  // not the incidental ordering of the next pool. Keep the frozen paper.
  if (plan.id === "practice:all" || plan.id.startsWith("lecture:") || plan.id.startsWith("topic:"))
    return drill.plan.questions.length === plan.questions.length;
  return sameList(drill.plan.questions, plan.questions);
}

// Seen answers are a fact about the specific problem in a concurrent task.
// A new seed yielding the same address is still the same problem. An answer
// already committed before exposure is never retrospectively downgraded.
type Help = { question: Question; hint: boolean; answer: boolean };
const problemKey = (q: Question) => q.id + "#" + (q.instance?.address ?? q.captured?.frames ?? "");
// Both destinations consume this same index. An external hint is not the
// same as opening the hint panel on the receiving surface.
export function sharedHelp(
  task: { id?: string; book: string; version: string },
  others: Drill[],
  inline: Help[] = [],
) {
  const shown = new Set<string>();
  const hints = new Set<string>();
  const key = problemKey;
  for (const part of inline) {
    if (part.answer) shown.add(key(part.question));
    if (part.hint) hints.add(key(part.question));
  }
  for (const other of others) {
    if (
      other.id === task.id ||
      other.book !== task.book ||
      other.version !== task.version ||
      (other.mode === "exam" && !other.summary)
    )
      continue;
    // Recap rows only show prompts and outcomes. They disclose an answer
    // when explicitly expanded. Never propagate all of a past paper's
    // historical help flags to another attempt just for opening its score.
    if (other.summary) {
      if (other.detail !== undefined) shown.add(key(other.questions[other.detail]));
      continue;
    }
    // Only the current feedback is still exposed. Pending drafts received
    // the original disclosure in saveDrill. A new independent attempt after
    // leaving that feedback must not inherit the entire answer history.
    const item = other.questions[other.index];
    if (other.answers[other.index]) {
      if (other.answers[other.index].hint) hints.add(key(item));
      shown.add(key(item));
    }
    if (other.peek || other.work?.locks.length || compared(item?.parts?.[0], other.work?.values[0]))
      shown.add(key(item));
    if (other.hint) hints.add(key(other.questions[other.index]));
    // A pending question may have received a flag from a different
    // session. Such a receipt belongs to its original attempt only.
    // It cannot disclose a solution to a later, independent retry.
  }
  return { shown, hints };
}
// Match a live, visible disclosure, not an old receipt of assistance.
// Do not guess the identity of a future generated or captured item.
export function activeHelpSource(book: Book, drafts: Drill[], items: Question[], exclude?: string) {
  const keys = new Set(
    items.filter((q) => !(q.generator && !q.instance) && !(q.capture && !q.captured)).map(problemKey),
  );
  if (!keys.size) return;
  for (const d of drafts) {
    if (d.id === exclude || d.summary || d.exam) continue;
    const item = d.questions[d.index];
    if (!item || !keys.has(problemKey(item))) continue;
    const help = sharedHelp({ book: book.id, version: book.version }, [d]);
    if (help.shown.has(problemKey(item)) || help.hints.has(problemKey(item))) return d;
  }
}

export function inlineExposure(question: Question, help: ReturnType<typeof sharedHelp>) {
  const key = problemKey(question);
  return {
    ...(question.parts?.[0]?.kind !== "self-assess" && help.shown.has(key)
      ? { seenAnswer: true as const }
      : {}),
    ...(help.hints.has(key) ? { outsideHint: true as const } : {}),
  };
}
export function withExposure(task: Drill, others: Drill[], inline: Help[] = []): Drill {
  if (task.mode === "free" || task.summary || (!others.length && !inline.length)) return task;
  const { shown, hints } = sharedHelp(task, others, inline);
  const key = problemKey;
  if (!shown.size && !hints.size) return task;
  const revealed = new Set(task.revealed);
  const hinted = new Set(task.hinted);
  const pending = task.questions.slice(task.answers.length);
  if (task.variant && task.index < task.questions.length - 1) pending.push(task.variant);
  for (const item of pending) {
    if (item.parts?.[0]?.kind !== "self-assess" && shown.has(key(item))) revealed.add(item.id);
    if (hints.has(key(item))) hinted.add(item.id);
  }
  if (revealed.size === (task.revealed?.length ?? 0) && hinted.size === (task.hinted?.length ?? 0))
    return task;
  return {
    ...task,
    ...(revealed.size ? { revealed: [...revealed] } : {}),
    ...(hinted.size ? { hinted: [...hinted] } : {}),
    hint: task.mode === "daily" && (task.hint || hinted.has(task.questions[task.index].id)),
  };
}

function reviewDue(state: Drill) {
  const review = state.plan.review;
  if (state.mode !== "daily" || !review || !state.variant) return false;
  const source = state.plan.questions.indexOf(review.missed);
  return (
    source >= 0 &&
    source < state.questions.length - 1 &&
    !!state.answers[source] &&
    mistaken(state.answers[source])
  );
}

export function advance(state: Drill): Drill {
  if (!checked(state) || state.summary) return state;
  const index = state.index + 1;
  if (index === state.questions.length) return { ...state, summary: true };
  const questions =
    index === state.questions.length - 1 && reviewDue(state)
      ? [...state.questions.slice(0, -1), state.variant!]
      : state.questions;
  return {
    ...state,
    index,
    questions,
    explanation: undefined,
    work: undefined,
    choice: null,
    hint: !!state.hinted?.includes(questions[index].id),
    peek: false,
  };
}

export const mistaken = (a: Answer) =>
  answered(a) && (a.results ? a.results.some((v) => objective(v) && !v.correct) : !a.correct);

export function mistakePlan(book: Book, evidence: Evidence[]): Plan | undefined {
  const missed = new Set<string>();
  for (const item of evidence) {
    if (item.book !== book.id || item.version !== book.version || item.question.scope !== "standalone")
      continue;
    if (mistaken(item)) missed.add(item.question.id);
    else if (item.correct && !item.hint && !item.seenAnswer) missed.delete(item.question.id);
  }
  if (missed.size) return { id: "practice:mistakes", title: "重练错题", questions: [...missed] };
}

// Restores are restricted to the same trusted edition, including the grading rubric.
// Compare fields rather than serialized key order: native storage may reorder keys.
function sameQuestion(q: Question, book: Book, id: string) {
  return matchesQuestion(
    q,
    book.questions.find((v) => v.id === id),
    book,
  );
}

function sameScore(a: Answer, q: Question, mode: Mode) {
  if (a.skippedWork !== undefined && (answered(a) || !q.parts || !validWork(q, a.skippedWork, false)))
    return false;
  if (!answered(a)) return mode === "free" && a.peek && a.correct === false && a.results === undefined;
  if (!validSheet(q, a, true, mode === "exam")) return false;
  const expected = score(q, a, mode === "exam");
  return (
    a.correct === expected.correct && equal(a.results, "results" in expected ? expected.results : undefined)
  );
}

function validAnswer(answer: Answer, q: Question, session: string, index: number, mode: Mode) {
  return (
    !!answer &&
    answer.id === answerId(session, index) &&
    sameScore(answer, q, mode) &&
    (answer.seenAnswer === undefined || (mode !== "free" && answer.seenAnswer === true)) &&
    typeof answer.hint === "boolean" &&
    typeof answer.peek === "boolean" &&
    (mode === "free" || !answer.peek) &&
    Number.isSafeInteger(answer.at) &&
    answer.at >= 0
  );
}

const validSession = (id: string) =>
  typeof id === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);

export function validateEvidence(value: unknown, book: Book): value is Evidence {
  const e = value as Evidence;
  if (
    !e ||
    e.book !== book.id ||
    e.version !== book.version ||
    !validSession(e.session) ||
    (e.mode !== "daily" && e.mode !== "assessment" && e.mode !== "exam") ||
    e.grading !== (e.question?.parts ? "parts-v1" : "single-choice-v1") ||
    !Number.isInteger(e.index) ||
    e.index < 0 ||
    !e.question ||
    !sameQuestion(e.question, book, e.question.id) ||
    !validAnswer(e, e.question, e.session, e.index, e.mode === "exam" ? "exam" : "daily")
  )
    return false;
  if (e.mode === "assessment")
    return (
      e.index === 0 &&
      e.plan === "activity:" + e.question.id &&
      book.lectures
        .find((l) => l.id === e.question.lecture)
        ?.sections.some(
          (s) =>
            s.anchor === e.question.anchor &&
            s.blocks.some((b) => b.kind === "activity" && b.record && b.question === e.question.id),
        ) === true
    );
  if (e.question.scope !== "standalone") return false;
  if (rubricOrigin(e.plan) && (e.index !== 0 || e.mode !== "daily" || !e.seenAnswer)) return false;
  const plan = book.plans.find((p) => p.id === e.plan);
  if (e.mode === "exam") return plan?.mode === "exam" && plan.questions[e.index] === e.question.id;
  if (!plan) {
    return (
      e.index < book.questions.length &&
      validPlan({ id: e.plan, title: "", questions: [e.question.id] }, book, "daily")
    );
  }
  return (
    plan.mode !== "exam" &&
    (e.question.id === plan.questions[e.index] ||
      (e.index === plan.questions.length - 1 && e.question.id === plan.review?.variant))
  );
}

export function validateDrill(value: unknown, book: Book): value is Drill {
  const d = value as Drill;
  if (
    !d ||
    !validSession(d.id) ||
    d.book !== book.id ||
    d.version !== book.version ||
    (d.mode !== "free" && d.mode !== "daily" && d.mode !== "exam") ||
    !validPlan(d.plan, book, d.mode) ||
    !Array.isArray(d.questions) ||
    d.questions.length !== d.plan.questions.length ||
    !Number.isInteger(d.index) ||
    d.index < 0 ||
    d.index >= d.questions.length ||
    [d.revealed, d.hinted].some(
      (list) =>
        list !== undefined &&
        (d.mode === "free" ||
          !Array.isArray(list) ||
          new Set(list).size !== list.length ||
          !list.every((id) => d.plan.questions.includes(id) || id === d.plan.review?.variant)),
    ) ||
    (d.mode === "daily" && d.hinted?.includes(d.questions[d.index]?.id) && !d.hint) ||
    (d.detail !== undefined &&
      (!d.summary || !Number.isSafeInteger(d.detail) || d.detail < 0 || d.detail >= d.questions.length)) ||
    (d.explanation !== undefined && typeof d.explanation !== "boolean") ||
    typeof d.summary !== "boolean" ||
    typeof d.hint !== "boolean" ||
    typeof d.peek !== "boolean" ||
    (d.mode !== "free" && d.peek) ||
    !Array.isArray(d.answers) ||
    (d.mode !== "exam" && d.answers.length !== d.index && d.answers.length !== d.index + 1) ||
    (d.summary && d.answers.length !== d.questions.length)
  )
    return false;
  if (rubricOrigin(d.plan.id) && d.mode === "daily" && !d.revealed?.includes(d.plan.questions[0]))
    return false;
  if (d.plan.review ? !sameQuestion(d.variant!, book, d.plan.review.variant) : d.variant !== undefined)
    return false;
  const last = d.questions.length - 1;
  if (
    !d.questions.every((q, i) =>
      sameQuestion(
        q,
        book,
        i === last && d.index === last && reviewDue(d) ? d.variant!.id : d.plan.questions[i],
      ),
    )
  )
    return false;
  if (
    !d.answers.every(
      (answer, i) =>
        validAnswer(answer, d.questions[i], d.id, i, d.mode) &&
        (d.mode === "exam"
          ? !!d.hinted?.includes(d.questions[i].id) === answer.hint
          : !d.hinted?.includes(d.questions[i].id) || answer.hint) &&
        !!answer.seenAnswer === !!d.revealed?.includes(d.questions[i].id),
    )
  )
    return false;
  const q = d.questions[d.index];
  if (d.mode === "exam") {
    const x = d.exam;
    if (
      !x ||
      d.hint ||
      d.peek ||
      !Array.isArray(x.sheets) ||
      x.sheets.length !== d.questions.length ||
      (d.summary
        ? x.stage !== "finished"
        : !["answer", "review", "confirm"].includes(x.stage) || d.answers.length > 0)
    )
      return false;
    return (
      x.sheets.every(
        (a, i) =>
          validSheet(d.questions[i], a, d.summary || x.stage === "confirm", true) &&
          (!d.summary || (d.answers[i].choice === a.choice && equal(d.answers[i].work, a.work))),
      ) &&
      d.choice === x.sheets[d.index].choice &&
      equal(d.work, x.sheets[d.index].work)
    );
  }
  if (d.exam !== undefined || !validSheet(q, d, false)) return false;
  const submitted = d.answers[d.index];
  return submitted
    ? d.choice === submitted.choice &&
        equal(d.work, submitted.work) &&
        d.hint === submitted.hint &&
        d.peek === submitted.peek
    : true;
}
