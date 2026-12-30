// The rules of the learning flow, without any view. Which courses there are, and what is
// known of the reader, comes from outside.
import type { Passage } from "../compose/manifest";
import { batch, computed, signal } from "nsh";
import { empty, passed, type Given } from "../compose/judge";
import { dayOf, review, type Memory } from "./memory";
import {
  indexOf,
  isPoint,
  isTold,
  stepsOf,
  written,
  type Book,
  type Drill,
  type Exam,
  type Point,
  type Quiz,
  type Section,
  type Step,
} from "./outline";
import type { Host } from "./host";
import { tr } from "../ui/words";

export type Kind = "step" | "owed" | "review" | "pass" | "set";
// What stood before a question was judged, so that the reader may take it back.
type Before = { point: string; done: boolean; memory?: Memory };
// What the reader said last about a point, whichever page asked. Reading its
// lesson again settles nothing: only another question does.
export type Said = "known" | "unknown" | "reread";
export type Mark = "known" | "missed" | "reread" | "new";
// One question of a set. Until it is handed in, only whether it was answered.
export type Scored = "right" | "wrong" | "blank" | "given" | "open";
// Points opened from a list lead on to the next one in it, and back to it.
export type Trail = { points: string[]; back: Route };
export type Answer = {
  given: Given;
  checked: boolean;
  hint: boolean;
  // Whether the reader knows it. Their word counts, tried or not.
  knew?: boolean;
  before?: Before;
};
export type Round = {
  id: string;
  kind: Kind;
  // Empty where the app names it, see `nameOf`.
  title: string;
  questions: Quiz[];
  answers: Answer[];
  index: number;
  finished: boolean;
  // The result was shown once. It does not play again.
  seen?: boolean;
  // Where it was opened, and so where it returns. Left out: the map.
  back?: Route;
};
/** A round of the app's own is named in the language shown now, not in the one it was begun in. */
export const nameOf = (round: Round) => round.title || tr(round.kind === "review" ? "flow.practice.review" : "flow.result.again");
// Where the reader left a page.
export type Visit = { y: number };
export type Progress = {
  done: string[];
  // Sets the reader passed over. They stay open on the map, and are not offered again.
  skipped: string[];
  // The step the reader was in last, finished or not.
  last?: string;
  visits: Record<string, Visit>;
  // By point: how well it is remembered, and when to ask again.
  memory: Record<string, Memory>;
  // By point. The map, the lists and the rounds all go by this.
  said: Record<string, Said>;
  // By question: what the reader said last.
  knew: Record<string, boolean>;
  // Question ids, oldest first.
  order: string[];
  // Where the book was left, for the shelf. Empty once it is finished.
  place?: string;
  rounds: Record<string, Round>;
  // By set: the last result.
  results: Record<string, { right: number; total: number }>;
};
export type Named = { id: string; title: string };
/** The records of some courses, as they were on a day. */
export type Backup = { day: number; books: Named[]; progress: Record<string, Progress> };
export type Tab = "learn" | "practice" | "shelf";
export type Route =
  | { page: Tab }
  // Before anything else, once.
  | { page: "welcome" }
  | { page: "search" }
  | { page: "settings" }
  // `found`: come from a search, to the place in the lesson if it was that that was found.
  | { page: "point"; id: string; trail?: Trail; found?: { passage?: Passage } }
  | { page: "drill"; round: string }
  | { page: "chapter"; index: number }
  | { page: "set"; id: string };

// A long absence must not end in an endless round. What is left is offered again.
export const reviewSize = 10;
export const blank = (): Progress => ({ done: [], skipped: [], visits: {}, memory: {}, said: {}, knew: {}, order: [], rounds: {}, results: {} });

/** To be written down. Of the questions of a round only the ids, as the rest is in the course. */
export function packed(now: Progress): object {
  const rounds = Object.values(now.rounds).map((r) => [r.id, { ...r, questions: r.questions.map((q) => ({ id: q.id })) }]);
  return { ...now, rounds: Object.fromEntries(rounds) };
}
// A round goes on with the questions as they are in the book now, if it still has all of them.
function fitted(now: Progress, book: Book): Progress {
  const rounds = Object.values(now.rounds).filter((r) => r.questions.every((q) => book.quizzes[q.id]));
  return { ...now, rounds: Object.fromEntries(rounds.map((r) => [r.id, { ...r, questions: r.questions.map((q) => book.quizzes[q.id]) }])) };
}

export type Setup = {
  // All that is at hand. What is on the shelf goes by id, the one being read first.
  books: Book[];
  shelf: string[];
  // The one that comes with the app.
  starter: string;
  // Nobody has been here before.
  first?: boolean;
  progress?: Record<string, Progress>;
  // What the courses are called that have a record and are not at hand.
  names?: Record<string, string>;
  host: Host;
};
export function createFlow(setup: Setup, clock: () => number = Date.now) {
  // Days the specimen was moved forward, to see what comes back.
  const ahead = signal(0);
  const today = () => dayOf(clock()) + ahead();
  const all = signal(setup.books);
  const find = (id: string) => all().find((b) => b.id === id);
  const active = signal(setup.shelf[0] ?? setup.starter);
  // The one being read comes first, then the last opened.
  const shelf = signal<string[]>(setup.shelf);
  // Goes up when the records of a book are cleared, and with them what was done in its lessons.
  const eras = signal<Record<string, number>>({});
  const progress = signal<Record<string, Progress>>(
    Object.fromEntries(Object.entries(setup.progress ?? {}).map(([id, now]) => {
      const book = find(id);
      return [id, book ? fitted(now, book) : now];
    })),
  );
  const names = signal(setup.names ?? {});
  const titleOf = (id: string) => find(id)?.title ?? names()[id] ?? id;
  const recorded = (): Named[] => Object.keys(progress()).map((id) => ({ id, title: titleOf(id) }));
  const route = signal<Route>({ page: setup.first ? "welcome" : "learn" });
  // What was last looked for. It is there again on the way back from a lesson.
  const query = signal("");
  // The step whose bubble the map should already show.
  const offered = signal<string | undefined>(undefined);
  // What was just finished. The map shows it once, and forgets it.
  const fresh = signal<string | undefined>(undefined);
  // The chapter on the map, and a section or a step to bring into view.
  const chapter = signal(0);
  const target = signal<string | undefined>(undefined);
  const book = () => find(active())!;
  const steps = () => stepsOf(book());
  const step = (id: string) => indexOf(book()).step.get(id);
  const own = () => progress()[book().id] ?? blank();
  const change = (values: Partial<Progress>) => progress.set({ ...progress(), [book().id]: { ...own(), ...values } });

  // Questions answered anywhere count here too: a set is done when each of its
  // questions has an answer, whichever page asked for it.
  const isDone = (s: Step) =>
    own().done.includes(s.id) ||
    (s.kind === "drill" && written(s) && s.questions.every((q) => own().knew[q] !== undefined));
  const known = (point: string) => own().said[point] === "known";
  // How a point is drawn wherever it stands among others.
  const mark = (point: string): Mark => {
    const said = own().said[point];
    return said === "known" || (!said && own().done.includes(point)) ? "known" : said === "unknown" ? "missed" : (said ?? "new");
  };
  // Learnt once, and not known when it was last asked.
  const again = (s: Step) => (isPoint(s) && isDone(s) && !known(s.id) ? own().said[s.id] : undefined);
  // What a set still owes: questions the reader did not know, unless the point has
  // been known since. Reading owes nothing.
  const owed = (s: Step) =>
    isPoint(s) ? [] : s.questions.filter((q) => own().knew[q] === false && !known(owner(q)!.id));
  const begun = (s: Step) => (isPoint(s) ? !!own().visits[s.id] : !!pending(s.id)) && !isDone(s);

  const askedOf = (point: string) => indexOf(book()).asked.get(point) ?? [];
  // A set about nothing but points the reader has already answered for, elsewhere.
  function proven(s: Step) {
    return !isPoint(s) && !pending(s.id) && s.questions.every((q) => known(owner(q)!.id));
  }

  // Where "continue" leads: back to what was left unfinished, wherever that is.
  // Otherwise on from the last thing done, and only then to what lies before it.
  // Every step on the map asks, so it is worked out once for each change.
  const next = computed((): Step | undefined => {
    const all = steps();
    const open = (s: Step) => written(s) && !isDone(s) && !own().skipped.includes(s.id) && !proven(s);
    const at = all.findIndex((s) => s.id === own().last);
    if (at >= 0 && open(all[at])) return all[at];
    return all.slice(at + 1).find(open) ?? all.find(open);
  });
  // The page after this one, inside the same section. Learning goes past what is
  // known already, reading again does not.
  function following(s: Step, trail?: Trail): Step | undefined {
    if (trail) {
      const id = trail.points.slice(trail.points.indexOf(s.id) + 1).find((x) => own().said[x] === "unknown" && x !== s.id);
      return id ? step(id) : undefined;
    }
    const rest = steps().filter((x) => x.section === s.section);
    const after = rest.slice(rest.findIndex((x) => x.id === s.id) + 1);
    const to = isDone(s) ? after[0] : after.find((x) => !written(x) || (!isDone(x) && !proven(x)));
    return to && written(to) ? to : undefined;
  }
  // With a section behind: the first lesson not learnt yet in a later one.
  function beyond(): Step | undefined {
    const to = next();
    const all = steps();
    const here = step(own().last ?? "");
    return to?.kind === "point" && here && to.section !== here.section && all.indexOf(to) > all.indexOf(here) ? to : undefined;
  }
  // Read to the end. From here on it is kept in mind.
  function finish(id: string) {
    if (own().said[id] === "unknown") change({ said: { ...own().said, [id]: "reread" } });
    if (own().done.includes(id)) return;
    fresh.set(id);
    change({ done: [...own().done, id], memory: { ...own().memory, [id]: own().memory[id] ?? review(undefined, true, today()) } });
  }
  function skip(s: Step) {
    if (!isDone(s) && !own().skipped.includes(s.id)) change({ skipped: [...own().skipped, s.id] });
  }

  const visit = (id: string): Visit => own().visits[id] ?? { y: 0 };
  function keep(id: string, now: Visit) {
    change({ visits: { ...own().visits, [id]: now } });
  }

  function begin(id: string, kind: Kind, title: string, ids: string[], back?: Route) {
    const old = own().rounds[id];
    let round: Round | undefined;
    // What is owed changes with every answer, so that round is always made anew.
    if (old && !old.finished && kind !== "owed") {
      // Questions answered elsewhere in the meantime are not asked again.
      const left = old.questions
        .map((q, i) => ({ q, a: old.answers[i] }))
        .filter(({ q, a }) => kind !== "step" || a.knew !== undefined || own().knew[q.id] === undefined);
      const open = left.findIndex(({ a }) => a.knew === undefined);
      if (left.length && (kind === "set" || open >= 0))
        round = {
          ...old,
          back,
          questions: left.map((x) => x.q),
          answers: left.map((x) => x.a),
          index: kind === "set" ? old.index : open,
        };
    }
    round ??= {
      id,
      kind,
      title,
      back,
      index: 0,
      finished: false,
      questions: ids.map((q) => book().quizzes[q]),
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
      if (only === "owed") return begin(s.id + "-owed", "owed", s.title, owed(s));
      const left = s.questions.filter((q) => own().knew[q] === undefined);
      begin(s.id, "step", s.title, isDone(s) || !left.length ? s.questions : left);
    });
  }
  function open(s: Step, trail?: Trail) {
    if (!written(s)) return;
    if (s.kind === "drill") return drill(s);
    batch(() => {
      offered.set(undefined);
      // The visit begins now, so leaving at once still counts as being here.
      change({ last: s.id, visits: { ...own().visits, [s.id]: visit(s.id) } });
      route.set({ page: "point", id: s.id, trail });
    });
  }
  // A name leads to the lesson as the map does. A sentence is only looked up: that
  // moves neither the place to go on from, nor the place kept in that lesson.
  function lookUp(s: Point, passage?: Passage) {
    batch(() => {
      if (!passage) open(s);
      route.set({ page: "point", id: s.id, found: { passage } });
    });
  }
  function search() {
    batch(() => {
      query.set("");
      route.set({ page: "search" });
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
  // Leafed through before its end, it stays to be learnt.
  function leavePoint(s: Point, trail?: Trail, read = true) {
    const after = following(s, trail);
    if (read) finish(s.id);
    if (after) open(after, trail);
    else if (trail) route.set(trail.back);
    else home();
  }

  const owner = (id: string) => indexOf(book()).owner.get(id);
  // Another question than last time, so that an answer cannot be learnt by heart.
  const oneOf = (point: string) => {
    const when = (q: string) => own().order.indexOf(q);
    return [...askedOf(point)].sort((a, b) => when(a) - when(b))[0];
  };
  const asks = (list: readonly Step[]) => list.filter(isPoint).filter((p) => askedOf(p.id).length);

  // What was learnt and is about to be forgotten, the longest due first.
  // Only as many as one round takes.
  function due(): Point[] {
    const at = (p: Point) => own().memory[p.id]?.due ?? Infinity;
    return asks(steps())
      .filter((p) => at(p) <= today())
      .sort((a, b) => at(a) - at(b))
      .slice(0, reviewSize);
  }
  const practicePage: Route = { page: "practice" };
  const reviewDue = () =>
    begin("review", "review", "", due().map((p) => oneOf(p.id)), practicePage);
  // One question for each point, learnt or not. Whoever knows them is through in no time.
  function pass(list: Step[], id: string, title: string) {
    const points = asks(list);
    begin("pass-" + id, "pass", title, points.map((p) => oneOf(p.id)), { page: "chapter", index: points[0].chapter });
  }
  const stepsIn = (c: number) => steps().filter((s) => s.chapter === c);
  const passChapter = (c: number) => pass(stepsIn(c), String(c), book().chapters[c].title);
  const passSection = (s: Section) => pass(s.steps, s.id, s.title);
  const openSet = (set: Exam) => begin("set-" + set.id, "set", set.title, set.questions, practicePage);
  // Seen again, now asked again: only these, one question each.
  const retest = (points: Point[], back?: Route) =>
    begin("again", "owed", points.length > 1 ? "" : points[0].title, points.map((p) => oneOf(p.id)), back);
  // The points of a chapter the reader did not know when last asked.
  const unsure = (c: number) => stepsIn(c).filter(isPoint).filter((p) => own().said[p.id] && !known(p.id));
  function pending(id: string) {
    const round = own().rounds[id];
    return round && !round.finished ? round : undefined;
  }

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
  // What the reader says about a question holds for the point it is about: known,
  // it needs no lesson. Not known, a point once learnt is asked again soon.
  function record(id: string, knew: boolean, taken?: Before): Before {
    const point = owner(id)!.id;
    const before = taken ?? { point, done: own().done.includes(point), memory: own().memory[point] };
    const done = own().done.filter((x) => x !== point);
    const { [point]: _, ...memory } = own().memory;
    if (before.memory || knew) memory[point] = review(before.memory, knew, today());
    // Rounds left unfinished elsewhere need not ask about it any more.
    const here = round()?.id;
    const rounds = Object.values(own().rounds).flatMap((r) => {
      if (r.id === here || r.finished || (r.kind !== "review" && r.kind !== "pass")) return [r];
      const kept = r.questions.map((_, i) => i).filter((i) => r.answers[i].knew !== undefined || owner(r.questions[i].id)?.id !== point);
      if (kept.every((i) => r.answers[i].knew !== undefined)) return [];
      return [{ ...r, questions: kept.map((i) => r.questions[i]), answers: kept.map((i) => r.answers[i]) }];
    });
    change({
      rounds: Object.fromEntries(rounds.map((r) => [r.id, r])),
      said: { ...own().said, [point]: knew ? "known" : "unknown" },
      done: before.done || knew ? [...done, point] : done,
      memory,
      knew: { ...own().knew, [id]: knew },
      order: [...own().order.filter((other) => other !== id), id],
    });
    return before;
  }
  function say(knew: boolean) {
    const now = round()!;
    const { before, knew: said } = now.answers[now.index];
    if (said !== knew) answer({ knew, before: record(now.questions[now.index].id, knew, before) });
  }
  // To review is to compare: the answer is shown before the reader says anything.
  const look = () => answer({ given: [], checked: true });
  function check() {
    const now = round()!;
    const q = now.questions[now.index];
    batch(() => {
      if (!isTold(q)) say(passed(q.task, now.answers[now.index].given));
      answer({ checked: true });
    });
  }
  // Known at a glance, or after all.
  const know = () => batch(() => { say(true); advance(); });
  // Not known. The answer is shown first, unless it lies there already.
  function giveUp() {
    const shown = round()!.answers[round()!.index].checked;
    batch(() => {
      say(false);
      if (shown) advance();
      else answer({ given: [], checked: true });
    });
  }
  function advance() {
    const now = round()!;
    if (now.index + 1 < now.questions.length) return patch({ index: now.index + 1 });
    batch(() => {
      if (now.kind === "set") {
        const right = now.questions.map((q, i) => passed(q.task, now.answers[i].given));
        // Of two questions about one point, the one that went wrong has the last word.
        for (const good of [true, false]) now.questions.forEach((q, i) => right[i] === good && record(q.id, good));
        const id = now.id.slice("set-".length);
        change({ results: { ...own().results, [id]: { right: right.filter(Boolean).length, total: right.length } } });
      }
      if (now.kind === "step") fresh.set(now.id);
      patch({ finished: true });
    });
  }
  const goBack = () => patch({ index: Math.max(0, round()!.index - 1) });
  // The points of a round the reader does not know by now, each once.
  const unknown = (now: Round) => {
    const ids = now.questions.map((q) => owner(q.id)!);
    return ids.filter((p, i) => own().said[p.id] && !known(p.id) && ids.findIndex((x) => x.id === p.id) === i);
  };
  // The points a round was about, in its order, each once.
  const covered = (now: Round) => now.questions.map((q) => owner(q.id)!).filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i);
  // What was known: shown by a right answer, or by the reader's word alone.
  function tally(now: Round) {
    const knew = now.questions.filter((_, i) => now.answers[i].knew);
    const right = knew.filter((q) => {
      const { checked, given } = now.answers[now.questions.indexOf(q)];
      return checked && !isTold(q) && !empty(given) && passed(q.task, given);
    }).length;
    return { right, claimed: knew.length - right };
  }
  const scores = (now: Round): Scored[] =>
    now.questions.map((q, i) => {
      const { given } = now.answers[i];
      if (!now.finished) return empty(given) ? "open" : "given";
      return passed(q.task, given) ? "right" : empty(given) ? "blank" : "wrong";
    });
  function seen(id: string) {
    const now = own().rounds[id];
    if (now?.finished && !now.seen) change({ rounds: { ...own().rounds, [id]: { ...now, seen: true } } });
  }
  // Leaving in the middle keeps the round. Leaving its result goes on.
  function leave() {
    const now = round()!;
    if (now.back) return route.set(now.back);
    if (now.finished) return home();
    leaveTo(step(own().last ?? ""));
  }

  // The section a book is at, or nothing if it was never begun.
  function place(b: Book): string | undefined {
    const at = progress()[b.id];
    if (!at || (!at.last && !at.order.length && !Object.keys(at.rounds).length)) return undefined;
    if (b.id !== active()) return at.place || tr("flow.finished");
    const to = next();
    const section = to && b.chapters[to.chapter].sections.find((x) => x.id === to.section);
    return section ? section.number + " " + section.title : tr("flow.finished");
  }
  // Sets a book aside with its place, and takes up another.
  function take(id: string) {
    const at = place(book());
    if (at) change({ place: next() ? at : "" });
    active.set(id);
    offered.set(undefined);
    target.set(undefined);
    chapter.set(next()?.chapter ?? 0);
  }

  // The book that came with the app is all there is, and it is finished: now is the time for a real one.
  const wantsBook = () => shelf().length === 1 && active() === setup.starter && !next();

  chapter.set(next()?.chapter ?? 0);
  return {
    wantsBook,
    // Straight into the first lesson. The map comes after it.
    tryOut: () => {
      const first = next();
      if (first) open(first);
    },
    shelf: () => shelf().map((id) => find(id)!),
    find,
    starter: () => find(setup.starter)!,
    all,
    host: setup.host,
    book,
    era: (id: string) => eras()[id] ?? 0,
    place,
    steps,
    step,
    own,
    route,
    query,
    search,
    lookUp,
    offered,
    fresh,
    chapter,
    target,
    next,
    following,
    beyond,
    begun,
    isDone,
    mark,
    again,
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
    tally,
    record,
    owner,
    due,
    reviewDue,
    asks,
    passChapter,
    passSection,
    openSet,
    pending,
    unknown,
    covered,
    seen,
    scores,
    unsure,
    retest,
    wait: (days: number) => ahead.update((n) => n + days),
    round,
    answer,
    look,
    check,
    know,
    giveUp,
    advance,
    goBack,
    leave,
    // How many points of a book, or of one chapter, are learnt.
    count: (b: Book, c?: number) => {
      const done = new Set(progress()[b.id]?.done);
      const { points } = indexOf(b);
      const all = c === undefined ? points.flat() : points[c];
      return { done: all.filter((s) => done.has(s.id)).length, all: all.length };
    },
    go: (tab: Tab) => {
      batch(() => {
        offered.set(undefined);
        target.set(undefined);
        route.set({ page: tab });
      });
    },
    switchTo: (b: Book) => {
      batch(() => {
        take(b.id);
        shelf.set([b.id, ...shelf().filter((id) => id !== b.id)]);
        route.set({ page: "learn" });
      });
    },
    records: () => progress(),
    titleOf,
    recorded,
    backup: (): Backup => ({ day: today(), books: recorded(), progress: progress() }),
    // Only the courses in it. The others keep what they have.
    restore: (from: Backup) => {
      batch(() => {
        const now = Object.entries(from.progress).map(([id, p]) => {
          const book = find(id);
          return [id, book ? fitted(p, book) : p];
        });
        progress.set({ ...progress(), ...Object.fromEntries(now) });
        names.set({ ...names(), ...Object.fromEntries(from.books.map((b) => [b.id, b.title])) });
        eras.set({ ...eras(), ...Object.fromEntries(from.books.map((b) => [b.id, (eras()[b.id] ?? 0) + 1])) });
        offered.set(undefined);
        chapter.set(next()?.chapter ?? 0);
      });
    },
    // A new book, or another edition of one that is there. The record is not touched.
    bring: (b: Book) => {
      const id = b.id;
      batch(() => {
        const was = find(id);
        // Its lessons start again, as they may not be the same.
        if (was && was !== b) eras.set({ ...eras(), [id]: (eras()[id] ?? 0) + 1 });
        // It may have a record from an earlier time.
        const now = progress()[id];
        if (now && was !== b) progress.set({ ...progress(), [id]: fitted(now, b) });
        all.set(was ? all().map((x) => (x.id === id ? b : x)) : [...all(), b]);
        const first = !shelf().length;
        // The one being read keeps the top.
        const [top, ...rest] = shelf();
        if (first) shelf.set([id]);
        else if (top !== id) shelf.set([top, id, ...rest.filter((x) => x !== id)]);
        if (first || (was && id === active())) take(id);
      });
    },
    // The record stays, so a book that comes back goes on where it was.
    remove: (b: Book) => {
      batch(() => {
        shelf.set(shelf().filter((id) => id !== b.id));
        if (b.id === active() && shelf().length) take(shelf()[0]);
      });
    },
    clear: (b: Book) => {
      batch(() => {
        const { [b.id]: _, ...rest } = progress();
        progress.set(rest);
        eras.set({ ...eras(), [b.id]: (eras()[b.id] ?? 0) + 1 });
        offered.set(undefined);
        if (b.id === active()) chapter.set(next()?.chapter ?? 0);
      });
    },
  };
}

export type Flow = ReturnType<typeof createFlow>;
