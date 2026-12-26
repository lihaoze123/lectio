import { validWork, type Part, type Reflection, type Work } from "./behavior";
import type { Book, Composite, Plan, Question } from "./content";
import type { Answer, Drill, Evidence } from "./drill-state";

type RubricQuestion = Composite & { parts: [Extract<Part, { kind: "rubric" }>] };
export function isRubric(q: Question | undefined): q is RubricQuestion {
  return q?.parts?.length === 1 && q.parts[0].kind === "rubric";
}

// Keep the new edit buffer, including its index array, separate from the
// submitted snapshot. An explicit empty assessment is different from a draft.
export function copyRubric(q: Question, work?: Work): Work | undefined {
  if (!isRubric(q) || !work || !validWork(q, work, true)) return;
  const { text, criteria, revealed } = work.values[0] as Reflection;
  return { values: [{ text, criteria: [...criteria], revealed }], locks: [] };
}

// The host namespace is outside the package's ID alphabet. The source is
// a specific answer, including its slot, never a topic, date or prompt.
export function rubricOrigin(id: string) {
  return typeof id === "string" &&
    /^rubric:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}-(?:0|[1-9]\d*)$/.test(id)
    ? id.slice("rubric:".length)
    : undefined;
}

export function rubricTime(at: number) {
  const date = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getMonth() +
    1 +
    " 月 " +
    date.getDate() +
    " 日 " +
    [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(":")
  );
}

export function rubricPlan(q: Question, answer: Answer): Plan {
  return { id: "rubric:" + answer.id, title: "修订 " + rubricTime(answer.at) + " 的稿件", questions: [q.id] };
}

export function dailyRubric(book: Book, e: Evidence) {
  return (
    e.book === book.id &&
    e.version === book.version &&
    e.mode === "daily" &&
    e.question.scope === "standalone" &&
    isRubric(e.question) &&
    e.results?.[0]?.source === "review"
  );
}

export function pendingRevision(drafts: Drill[], answer: string) {
  return drafts.find((d) => !d.answers.length && rubricOrigin(d.plan.id) === answer);
}

export function sameSource(book: Book, parent: Evidence | undefined, question: Question, hint: boolean) {
  return (
    !!parent && dailyRubric(book, parent) && parent.question.id === question.id && (!parent.hint || hint)
  );
}
