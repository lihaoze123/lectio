// The rules of the learning flow, without any view. Everything lives in memory:
// the specimen never touches a reader's records.
import { batch, signal } from "nsh";
import { quizzes, type Pick, type Quiz } from "./lessons";
import {
  books,
  isPoint,
  sectionsOf,
  stepsOf,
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
export type Answer = { value: number | null; text: string; checked: boolean; hint: boolean };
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
// What the reader has done with one act of a lesson. `shown` is an answer they
// asked to see. `wrong` waits for another try.
export type Work = { value?: unknown; state: "open" | "wrong" | "right" | "shown" };
export const settled = (work?: Work) => work?.state === "right" || work?.state === "shown";
// How far a lesson has unfolded, and where the reader left it.
export type Visit = { stage: number; y: number; work: Record<number, Work> };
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

// An answer as it is graded, from a set or from the end of a lesson.
type Given = { value: number | null; hint?: boolean };

export const roundSize = 5;
const fresh = (): Progress => ({ done: [], skipped: [], visits: {}, outcomes: {}, order: [], rounds: {} });
const missed = (outcome?: Outcome) => outcome === "wrong" || outcome === "unsure";
export const isPick = (q: Quiz): q is Pick => q.kind === "pick";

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
  const picks = (ids: string[]) => ids.filter((id) => isPick(quizzes[id]));

  // Questions answered anywhere count here too: a set is done when each of its
  // questions has an answer, whichever page asked for it.
  const isDone = (s: Step) =>
    own().done.includes(s.id) ||
    (s.kind === "drill" && written(s) && picks(s.questions).every((q) => own().outcomes[q] !== undefined));
  // What a step still owes: questions answered, but not yet right.
  const owed = (s: Step) =>
    (isPoint(s) ? (s.check ? [s.check] : []) : s.questions).filter((q) => missed(own().outcomes[q]));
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

  const visit = (id: string): Visit => own().visits[id] ?? { stage: 0, y: 0, work: {} };
  function keep(id: string, values: Partial<Visit>) {
    change({ visits: { ...own().visits, [id]: { ...visit(id), ...values } } });
  }

  function begin(id: string, kind: Kind, title: string, ids: string[], origin: Origin) {
    const old = own().rounds[id];
    let round: Round | undefined;
    if (old && !old.finished) {
      // Questions answered elsewhere in the meantime are not asked again.
      const left = old.questions
        .map((q, i) => ({ q, a: old.answers[i] }))
        .filter(({ q, a }) => kind !== "step" || a.checked || !isPick(q) || own().outcomes[q.id] === undefined);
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
      answers: ids.map(() => ({ value: null, text: "", checked: false, hint: false })),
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
  const owner = (id: string) => step(quizzes[id].point);
  // Only what has been taught is asked.
  const reached = () => {
    const known = new Set<string>(Object.keys(own().outcomes));
    for (const s of steps()) {
      if (isPoint(s) && s.check && isDone(s)) known.add(s.check);
      if (s.kind === "drill")
        for (const q of picks(s.questions)) {
          const from = owner(q);
          if (from && written(from) && isDone(from)) known.add(q);
        }
    }
    return [...known];
  };
  // What went wrong comes first, then what needed a hint, then what is new. What
  // was right waits until nothing else is left, the longest ago first.
  function mix() {
    const rank = (id: string) => {
      const o = own().outcomes[id];
      return missed(o) ? 0 : o === "hinted" ? 1 : !o ? 2 : 3;
    };
    const all = reached().sort(
      (a, b) => rank(a) - rank(b) || own().order.indexOf(a) - own().order.indexOf(b),
    );
    const due = all.filter((id) => rank(id) < 3);
    return (due.length ? due : all).slice(0, roundSize);
  }
  function pending(id: string) {
    const round = own().rounds[id];
    return round && !round.finished ? round : undefined;
  }
  const practice = () => begin("mix", "mix", "练习", mix(), "practice");
  const redo = (origin: Origin = "practice") =>
    begin("mistakes", "mistakes", "错题", mistakes().slice(0, roundSize), origin);
  // Every question of a section, its lessons' own included.
  const ofSection = (section: Section) =>
    section.steps.flatMap((s) => (isPoint(s) ? (s.check ? [s.check] : []) : picks(s.questions)));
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
  const exam = () => begin("exam", "exam", book().exam!.title, book().exam!.questions, "practice");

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
  // A question told in the reader's own words has no outcome.
  const outcome = (q: Quiz, a: Given): Outcome | undefined =>
    !isPick(q) ? undefined : a.value === null ? "unsure" : a.value !== q.correct ? "wrong" : a.hint ? "hinted" : "right";
  function grade(q: Quiz, a: Given) {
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
      answer({ value: null });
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
    pending,
    practice,
    redo,
    ofSection,
    practiceSection,
    exam,
    round,
    answer,
    outcome,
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
    // The sections a reader can practise now.
    practicable: () => sectionsOf(book()).filter((s) => ofSection(s).some((q) => reached().includes(q))),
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
        offered.set(undefined);
        chapter.set(next()?.chapter ?? 0);
      });
    },
  };
}

export type Flow = ReturnType<typeof createFlow>;
