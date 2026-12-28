// The rules of the learning flow, without any view. Everything lives in memory:
// the specimen never touches a reader's records.
import { batch, signal } from "nsh";
import { empty, passed, type Given } from "../compose/judge";
import { isTold, quizzes, type Quiz } from "./quizzes";
import {
  books,
  isPoint,
  sectionsOf,
  stepsOf,
  teaches,
  written,
  type Book,
  type Drill,
  type Point,
  type Section,
  type Step,
} from "./outline";

// `unsure` is an answer the reader asked to see. It is not wrong, but it comes back.
export type Outcome = "right" | "hinted" | "wrong" | "unsure";
export type Kind = "step" | "mix" | "mistakes" | "section" | "exam";
// Where a set was opened, and so where it returns.
export type Origin = "map" | "practice" | "mine";
export type Answer = { given: Given; checked: boolean; hint: boolean };
export type Round = {
  id: string;
  kind: Kind;
  title: string;
  questions: Quiz[];
  answers: Answer[];
  index: number;
  finished: boolean;
  origin: Origin;
};
// Where the reader left a page.
export type Visit = { y: number };
type Progress = {
  done: string[];
  // Sets the reader passed over. They stay open on the map, and are not offered again.
  skipped: string[];
  // The step the reader was in last, finished or not.
  last?: string;
  visits: Record<string, Visit>;
  outcomes: Record<string, Outcome>;
  // Question ids, oldest first.
  order: string[];
  rounds: Record<string, Round>;
  exam?: { right: number; total: number };
};
export type Tab = "learn" | "practice" | "mine";
export type Route =
  | { page: Tab }
  | { page: "search" }
  | { page: "point"; id: string }
  | { page: "drill"; round: string }
  | { page: "exam" };

export const roundSize = 5;
const fresh = (): Progress => ({ done: [], skipped: [], visits: {}, outcomes: {}, order: [], rounds: {} });
const missed = (outcome?: Outcome) => outcome === "wrong" || outcome === "unsure";
// Nothing given means the reader asked to see it. A question told in the
// reader's own words has no outcome.
export const outcome = (q: Quiz, a: Answer): Outcome | undefined =>
  isTold(q) ? undefined : empty(a.given) ? "unsure" : !passed(q.task, a.given) ? "wrong" : a.hint ? "hinted" : "right";

// The specimen opens in the middle of the book, where a real reader would be:
// everything before page replacement is finished, and one question is not yet known.
function midway(): Progress {
  const steps = stepsOf(books[0]);
  const at = steps.findIndex((s) => s.id === "why");
  const done = steps.slice(0, at).map((s) => s.id);
  return {
    ...fresh(),
    done,
    last: done.at(-1),
    outcomes: { translate: "right", offset: "right", lookup: "wrong" },
    order: ["translate", "offset", "lookup"],
  };
}

export function createFlow(start: "midway" | "empty" = "midway") {
  const active = signal(0);
  // Goes up when the records are cleared, and with them what was done in the lessons.
  const era = signal(0);
  const progress = signal<Record<string, Progress>>(start === "midway" ? { [books[0].id]: midway() } : {});
  const route = signal<Route>({ page: "learn" });
  // The step whose bubble the map should already show.
  const offered = signal<string | undefined>(undefined);
  // The chapter on the map, and a section or a step to bring into view.
  const chapter = signal(0);
  const target = signal<string | undefined>(undefined);
  const book = () => books[active()];
  const steps = () => stepsOf(book());
  const step = (id: string) => steps().find((s) => s.id === id);
  const own = () => progress()[book().id] ?? fresh();
  const change = (values: Partial<Progress>) => progress.set({ ...progress(), [book().id]: { ...own(), ...values } });
  const graded = (ids: string[]) => ids.filter((id) => !isTold(quizzes[id]));

  // Questions answered anywhere count here too: a set is done when each of its
  // questions has an answer, whichever page asked for it.
  const isDone = (s: Step) =>
    own().done.includes(s.id) ||
    (s.kind === "drill" && written(s) && graded(s.questions).every((q) => own().outcomes[q] !== undefined));
  // What a set still owes: questions answered, but not yet right. Reading owes nothing.
  const owed = (s: Step) => (isPoint(s) ? [] : s.questions.filter((q) => missed(own().outcomes[q])));
  const begun = (s: Step) => (isPoint(s) ? !!own().visits[s.id] : !!pending(s.id)) && !isDone(s);

  // Where "continue" leads: back to what was left unfinished, wherever that is.
  // Otherwise on from the last thing done, and only then to what lies before it.
  function next(): Step | undefined {
    const all = steps();
    const open = (s: Step) => written(s) && !isDone(s) && !own().skipped.includes(s.id);
    const at = all.findIndex((s) => s.id === own().last);
    if (at >= 0 && open(all[at])) return all[at];
    return all.slice(at + 1).find(open) ?? all.find(open);
  }
  // The page after this one, inside the same section.
  function following(s: Step): Step | undefined {
    const all = steps();
    const after = all[all.findIndex((x) => x.id === s.id) + 1];
    return after && after.section === s.section && written(after) ? after : undefined;
  }
  function finish(id: string) {
    if (!own().done.includes(id)) change({ done: [...own().done, id] });
  }
  function skip(s: Step) {
    if (!isDone(s) && !own().skipped.includes(s.id)) change({ skipped: [...own().skipped, s.id] });
  }

  const visit = (id: string): Visit => own().visits[id] ?? { y: 0 };
  function keep(id: string, now: Visit) {
    change({ visits: { ...own().visits, [id]: now } });
  }

  function begin(id: string, kind: Kind, title: string, ids: string[], origin: Origin) {
    const old = own().rounds[id];
    let round: Round | undefined;
    if (old && !old.finished) {
      // Questions answered elsewhere in the meantime are not asked again.
      const left = old.questions
        .map((q, i) => ({ q, a: old.answers[i] }))
        .filter(({ q, a }) => kind !== "step" || a.checked || isTold(q) || own().outcomes[q.id] === undefined);
      const open = left.findIndex(({ a }) => !a.checked);
      if (left.length && (kind === "exam" || open >= 0))
        round = {
          ...old,
          origin,
          questions: left.map((x) => x.q),
          answers: left.map((x) => x.a),
          index: kind === "exam" ? old.index : open,
        };
    }
    round ??= {
      id,
      kind,
      title,
      origin,
      index: 0,
      finished: false,
      questions: ids.map((q) => quizzes[q]),
      answers: ids.map(() => ({ given: [], checked: false, hint: false })),
    };
    batch(() => {
      offered.set(undefined);
      change({ rounds: { ...own().rounds, [id]: round } });
      route.set({ page: "drill", round: id });
    });
  }
  function drill(s: Drill, only: "all" | "owed" = "all") {
    batch(() => {
      change({ last: s.id });
      if (only === "owed") return begin(s.id + "-owed", "mistakes", "没做对的题", owed(s), "map");
      const left = s.questions.filter((q) => own().outcomes[q] === undefined);
      begin(s.id, "step", s.title, isDone(s) || !left.length ? s.questions : left, "map");
    });
  }
  function open(s: Step) {
    if (!written(s)) return;
    if (s.kind === "drill") return drill(s);
    batch(() => {
      offered.set(undefined);
      // The visit begins now, so leaving at once still counts as being here.
      change({ last: s.id, visits: { ...own().visits, [s.id]: visit(s.id) } });
      route.set({ page: "point", id: s.id });
    });
  }
  function show(s: Step | undefined, section?: string) {
    batch(() => {
      target.set(section);
      offered.set(section ? undefined : s?.id);
      if (s) chapter.set(s.chapter);
      route.set({ page: "learn" });
    });
  }
  // Back from the middle of something: the map lies where it was, and offers nothing.
  function leaveTo(s: Step | undefined) {
    batch(() => {
      show(s);
      offered.set(undefined);
      target.set(s?.id);
    });
  }
  const home = () => show(next() ?? step(own().last ?? ""));
  function resume() {
    const s = next();
    if (s) open(s);
    else route.set({ page: "practice" });
  }
  // The last button of a page: on to the next one, or back to the map with it lit.
  function leavePoint(s: Point) {
    finish(s.id);
    const after = following(s);
    if (after) open(after);
    else home();
  }

  const mistakes = () => own().order.filter((id) => missed(own().outcomes[id]));
  const owner = (id: string) => steps().find((s) => teaches(s, quizzes[id]));
  // Only what has been taught is asked.
  const reached = () => {
    const known = new Set<string>(Object.keys(own().outcomes));
    for (const q of Object.keys(quizzes)) {
      const from = owner(q);
      if (!isTold(quizzes[q]) && from && written(from) && isDone(from)) known.add(q);
    }
    return [...known];
  };
  // What went wrong comes first, then what needed a hint, then what is new. What
  // was right waits until nothing else is left, the longest ago first.
  const rank = (id: string) => {
    const o = own().outcomes[id];
    return missed(o) ? 0 : o === "hinted" ? 1 : !o ? 2 : 3;
  };
  function mix() {
    const all = reached().sort(
      (a, b) => rank(a) - rank(b) || own().order.indexOf(a) - own().order.indexOf(b),
    );
    const due = all.filter((id) => rank(id) < 3);
    return (due.length ? due : all).slice(0, roundSize);
  }
  // What the next round is made of, for the line under its button.
  function makeup() {
    const ids = mix();
    const n = (r: number) => ids.filter((id) => rank(id) === r).length;
    if (!ids.length) return "";
    if (n(3)) return "学过的题都做对过了，挑最久没做的 " + ids.length + " 题。";
    const from = [
      [n(0), "上次没做对的"],
      [n(1), "看过提示的"],
      [n(2), "没做过的"],
    ].filter(([many]) => many);
    return ids.length + " 题" + (from.length === 1 ? (ids.length > 1 ? "，都是" : "，是") + from[0][1] : "：" + from.map(([many, what]) => many + " 道" + what).join("，")) + "。";
  }
  function pending(id: string) {
    const round = own().rounds[id];
    return round && !round.finished ? round : undefined;
  }
  const practice = () => begin("mix", "mix", "练习", mix(), "practice");
  const redo = () => begin("mistakes", "mistakes", "错题", mistakes().slice(0, roundSize), "mine");
  const ofSection = (section: Section) =>
    graded(Object.keys(quizzes)).filter((q) => owner(q)?.section === section.id);
  const practiceSection = (section: Section) => {
    const ids = ofSection(section);
    const weight = (id: string) => (missed(own().outcomes[id]) ? 0 : own().outcomes[id] ? 2 : 1);
    begin(
      "section-" + section.id,
      "section",
      section.title,
      [...ids].sort((a, b) => weight(a) - weight(b)).slice(0, roundSize),
      "practice",
    );
  };
  const examTitle = () => "第 " + (book().exam!.chapter + 1) + " 章测验";
  const exam = () => begin("exam", "exam", examTitle(), book().exam!.questions, "practice");

  const round = () => {
    const at = route();
    return at.page === "drill" ? own().rounds[at.round] : undefined;
  };
  const patch = (values: Partial<Round>) => {
    const now = round()!;
    change({ rounds: { ...own().rounds, [now.id]: { ...now, ...values } } });
  };
  function answer(values: Partial<Answer>) {
    const now = round()!;
    patch({ answers: now.answers.map((a, i) => (i === now.index ? { ...a, ...values } : a)) });
  }
  function record(id: string, outcome: Outcome) {
    change({
      outcomes: { ...own().outcomes, [id]: outcome },
      order: [...own().order.filter((other) => other !== id), id],
    });
  }
  function grade(q: Quiz, a: Answer) {
    const o = outcome(q, a);
    if (o) record(q.id, o);
  }
  function check() {
    const now = round()!;
    batch(() => {
      grade(now.questions[now.index], now.answers[now.index]);
      answer({ checked: true });
    });
  }
  function giveUp() {
    batch(() => {
      answer({ given: [] });
      check();
    });
  }
  function advance() {
    const now = round()!;
    if (now.index + 1 < now.questions.length) return patch({ index: now.index + 1 });
    batch(() => {
      if (now.kind === "exam") {
        now.questions.forEach((q, i) => grade(q, now.answers[i]));
        const right = now.questions.filter((q, i) => outcome(q, now.answers[i]) === "right").length;
        change({ exam: { right, total: now.questions.length } });
      }
      patch({ finished: true });
      if (now.kind === "step") finish(now.id);
    });
  }
  const goBack = () => patch({ index: Math.max(0, round()!.index - 1) });
  // Leaving in the middle keeps the round. Leaving its result goes on.
  function leave() {
    const now = round()!;
    if (now.origin !== "map") return route.set({ page: now.origin });
    if (now.finished) return home();
    leaveTo(step(own().last ?? ""));
  }

  chapter.set(next()?.chapter ?? 0);
  return {
    books,
    book,
    era,
    steps,
    step,
    own,
    route,
    offered,
    chapter,
    target,
    next,
    following,
    begun,
    isDone,
    owed,
    finish,
    skip,
    visit,
    keep,
    drill,
    open,
    show,
    leaveTo,
    home,
    resume,
    leavePoint,
    record,
    mistakes,
    reached,
    mix,
    makeup,
    owner,
    examTitle,
    pending,
    practice,
    redo,
    ofSection,
    practiceSection,
    exam,
    round,
    answer,
    check,
    giveUp,
    advance,
    goBack,
    leave,
    // How many points of a book, or of one chapter, are learnt.
    count: (b: Book, c?: number) => {
      const done = progress()[b.id]?.done ?? [];
      const all = stepsOf(b).filter((s) => isPoint(s) && (c === undefined || s.chapter === c));
      return { done: all.filter((s) => done.includes(s.id)).length, all: all.length };
    },
    // What a reader can practise now, by chapter, the one being learnt first.
    // An exam belongs to its chapter, and opens before anything there is learnt.
    practicable: () => {
      const known = reached();
      const here = (next() ?? step(own().last ?? ""))?.chapter ?? 0;
      return book()
        .chapters.map((chapter, index) => ({
          index,
          title: "第 " + (index + 1) + " 章 " + chapter.title,
          sections: chapter.sections.filter((s) => ofSection(s).some((q) => known.includes(q))),
          exam: book().exam?.chapter === index,
        }))
        .filter((c) => c.sections.length || c.exam)
        .sort((a, b) => Number(b.index === here) - Number(a.index === here) || a.index - b.index);
    },
    go: (tab: Tab) => {
      batch(() => {
        offered.set(undefined);
        target.set(undefined);
        route.set({ page: tab });
      });
    },
    switchTo: (index: number) => {
      batch(() => {
        active.set(index);
        offered.set(undefined);
        target.set(undefined);
        chapter.set(next()?.chapter ?? 0);
        route.set({ page: "learn" });
      });
    },
    clear: () => {
      batch(() => {
        progress.set({});
        era.set(era() + 1);
        offered.set(undefined);
        chapter.set(next()?.chapter ?? 0);
      });
    },
  };
}

export type Flow = ReturnType<typeof createFlow>;
