import type { Asset, Book, Lecture, Section } from "../learning/content";
import { makeDrill, selectExam, examItems } from "../learning/drill-state";
import { equal } from "../learning/behavior";
import { reconcilePreviewTraces } from "../learning/bindings";
import { decode, empty, nodeKey, type Anchor, type Visit, type State, type Storage } from "../learning/state";
import type { Edition, Source } from "./model";

type Manuscript = { book: Book; manifest: Source; assets: Asset[] };
type Snapshot = { state: State; evidence: unknown[]; restarted?: string };
export type Draft = {
  restarted?: string;
  book: Book;
  storage: Storage;
  digest: string;
  snapshot: () => Snapshot;
};

// After a deletion prefer the closest surviving neighbour in the old order.
// This is a reading aid in a disposable preview, never an identity mapping
// for the reader's evidence.
function nearest<T>(before: T[], after: T[], key: (item: T) => string, id: string) {
  const found = new Map(after.map((item) => [key(item), item]));
  const index = before.findIndex((item) => key(item) === id);
  if (found.has(id)) return found.get(id)!;
  for (let i = 1; i < before.length; i++) {
    for (const old of [before[index + i], before[index - i]]) {
      if (old && found.has(key(old))) return found.get(key(old))!;
    }
  }
  return after[Math.max(0, Math.min(index, after.length - 1))];
}

function moved(anchor: Anchor, before: Section, after: Section): Anchor {
  const index = anchor.block;
  if (index === undefined || anchor.offset === 0 || !before.blocks[index]) return anchor;
  const same = (n: number) => equal(before.blocks[index], after.blocks[n]);
  const unchanged =
    before.title === after.title &&
    before.blocks.slice(0, index + 1).every((block, i) => equal(block, after.blocks[i]));
  if (unchanged) return anchor;
  // Preserve the paragraph when preceding blocks were added or removed.
  // If the paragraph itself was edited, its former place is the fallback.
  let block = Math.min(index, after.blocks.length - 1);
  for (let i = 0; i < Math.max(before.blocks.length, after.blocks.length); i++) {
    if (same(index + i) || same(index - i)) {
      block = same(index + i) ? index + i : index - i;
      break;
    }
  }
  if (block < 0) return { lecture: anchor.lecture, section: anchor.section, offset: 0 };
  // A real measured line width cannot be fractional. Ask Reading to restore
  // from the block, not the now stale pixel offset even on the same screen.
  return { ...anchor, block, layout: 0.5 };
}

export function relocate(anchor: Anchor, before: Book, after: Book): Anchor {
  const lecture = nearest(before.lectures, after.lectures, (item) => item.id, anchor.lecture);
  const old = before.lectures.find((l) => l.id === anchor.lecture);
  if (!old || old.id !== lecture.id)
    return { lecture: lecture.id, section: lecture.sections[0].anchor, offset: 0 };
  const section = nearest(old.sections, lecture.sections, (s) => s.anchor, anchor.section);
  const origin = old.sections.find((s) => s.anchor === section.anchor);
  return origin && section.anchor === anchor.section
    ? moved(anchor, origin, section)
    : { lecture: lecture.id, section: section.anchor, offset: 0 };
}

function activityLayout(book: Book) {
  return book.lectures.flatMap((l) =>
    l.sections.flatMap((s) => s.blocks.filter((item) => item.kind === "activity")),
  );
}

function trace(lectures: Lecture[], key: string) {
  const [lecture, id] = key.split(":");
  return lectures
    .find((l) => l.id === lecture)
    ?.sections.flatMap((section) => section.blocks)
    .find((block) => block.kind === "trace" && block.id === id);
}

function resume(book: Book, theme: State["appearance"], prev?: Draft): Snapshot {
  const state = empty([book]);
  state.appearance = theme;
  state.route = "lesson";
  const p = state.progress[book.id];
  const start = book.lectures[0];
  p.main = { lecture: start.id, section: start.sections[0].anchor, offset: 0 };
  const fresh = { state, evidence: [] };
  if (!prev) return fresh;
  const { state: last, evidence } = prev.snapshot();
  state.appearance = last.appearance;
  state.expanded = last.expanded;
  state.scale = last.scale;
  state.quiet = last.quiet;
  state.interactive = last.interactive;
  const before = prev.book;
  if (before.id !== book.id) return fresh;
  const old = last.progress[book.id];
  if (old.main) p.main = relocate(old.main, before, book);
  const ids = new Set(book.lectures.map((l) => l.id));
  p.bookmarks = Object.fromEntries(
    Object.entries(old.bookmarks ?? {})
      .filter(([id]) => ids.has(id))
      .map(([id, point]) => [id, relocate(point, before, book)]),
  );
  p.reflections = {};
  for (const [key, value] of Object.entries(old.reflections ?? {})) {
    const [lecture, section, id] = key.split(":");
    const blocks = (b: Book) =>
      b.lectures.find((l) => l.id === lecture)?.sections.find((s) => s.anchor === section)?.blocks ?? [];
    const original = blocks(before);
    const item = original[Number(id.slice(section.length + 1))];
    if (item?.kind !== "reflect") continue;
    const match = (block: Section["blocks"][number]) => block.kind === "reflect" && equal(item, block);
    const next = blocks(book);
    if (original.filter(match).length !== 1 || next.filter(match).length !== 1) continue;
    p.reflections[lecture + ":" + section + ":" + section + "-" + next.findIndex(match)] = value;
  }
  p.tab = old.tab;
  p.fromMap = old.fromMap;
  p.scroll = old.scroll;
  p.lookup = old.lookup;
  if (book.path.some((n) => nodeKey(n) === old.node)) p.node = old.node;
  if (book.path.some((n) => nodeKey(n) === old.studyNode)) p.studyNode = old.studyNode;
  p.traces = Object.fromEntries(
    Object.entries(old.traces ?? {}).filter(([key]) => {
      const original = trace(before.lectures, key);
      return !!original && equal(original, trace(book.lectures, key));
    }),
  );
  // A changed binding or source can invalidate a retained peer's position.
  reconcilePreviewTraces(book, p.traces);
  state.route = last.route === "drill" ? "practice" : last.route;

  // Keep trial answers across unrelated prose edits only. In particular,
  // an ungraded answer must never turn into evidence by editing an Activity.
  if (
    before.version === book.version &&
    equal(before.questions, book.questions) &&
    equal(before.plans, book.plans) &&
    equal(before.concepts, book.concepts) &&
    equal(activityLayout(before), activityLayout(book))
  ) {
    const progress = {
      ...old,
      ...p,
      drafts: old.drafts,
      practiced: old.practiced,
      read: old.read.filter((id) => ids.has(id)),
    };
    const candidate = { state: { ...state, route: last.route, progress: { [book.id]: progress } }, evidence };
    try {
      return decode(JSON.stringify(candidate), [book]);
    } catch {
      // A deleted source can invalidate even an unchanged exercise draft.
    }
  }
  // Re-open only the question identity in a completely new trial. Never
  // copy a score, the answers, a generated instance or the old assessment.
  const previous = last.route === "drill" && old.drafts[0]?.drill;
  if (previous && !previous.summary) {
    const id = previous.questions[previous.index]?.id;
    const current = book.questions.find((q) => q.id === id && q.scope === "standalone");
    if (current) {
      const exam =
        previous.mode === "exam" &&
        book.plans.find(
          (plan) => plan.id === previous.plan.id && plan.mode === "exam" && plan.questions.includes(id),
        );
      const drill = exam
        ? selectExam(makeDrill(book, exam, "exam"), exam.questions.indexOf(id))
        : previous.mode !== "exam" && !examItems(book).has(id)
          ? makeDrill(book, { id: "practice:all", title: "重新试答", questions: [id] }, previous.mode)
          : undefined;
      if (drill) {
        p.drafts = [{ origin: "practice", drill }];
        state.route = "drill";
        return { ...fresh, restarted: "题目已更新，重新试答" };
      }
    }
    return { ...fresh, restarted: "题目或范围已变更，试答已重置" };
  }
  return fresh;
}

export function draft(
  source: Manuscript,
  digest: string,
  theme: State["appearance"],
  previous?: Draft,
): Draft {
  const { book, manifest, assets } = source;
  let { state, evidence, restarted } = resume(book, theme, previous);
  const entry: Edition = {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    version: book.version,
    key: digest,
    lectures: book.lectures.length,
    concepts: book.concepts.length,
    questions: book.questions.length,
    limited: 0,
    archived: false,
  };
  const catalog = { root: "作者预览，仅保留本次试读", selected: digest, books: [entry], preferences: null };
  const snapshot = () => ({ state, evidence });
  // Keep the transient expanded view only while its actual trace and the
  // owning lecture still agree. This never enters the learner's vault.
  const visits: Visit[] = [];
  if (
    previous &&
    previous.book.id === book.id &&
    !restarted &&
    previous.snapshot().state.route === state.route
  ) {
    // An edited passage can move with the text. A deleted destination
    // closes just that lookup and its descendants, not the original task.
    for (const visit of previous.storage.desktop?.previewVisits?.() ?? []) {
      const [lecture, section] = visit.target.split(":");
      if (!book.lectures.find((l) => l.id === lecture)?.sections.some((s) => s.anchor === section)) break;
      const at = relocate(visit.at, previous.book, book);
      visits.push({ target: visit.target, sourceLink: visit.sourceLink, at });
    }
  }
  const open = previous?.storage.desktop?.previewTrace;
  const key = open && open.lecture + ":" + open.id;
  const original = previous && key && trace(previous.book.lectures, key);
  const previewTrace =
    open &&
    original &&
    key &&
    previous?.book.id === book.id &&
    (visits.length
      ? visits.at(-1)?.at.lecture === open.lecture
      : state.route === "lesson" && state.progress[book.id].main?.lecture === open.lecture) &&
    equal(original, trace(book.lectures, key))
      ? open
      : undefined;
  const storage: Storage = {
    desktop: {
      preview: true,
      previewInput: {
        restore:
          previous &&
          !restarted &&
          previous.book.id === book.id &&
          previous.snapshot().state.route === state.route &&
          equal(previous.book.questions, book.questions) &&
          visits.length === previous.storage.desktop?.previewVisits?.().length
            ? previous.storage.desktop?.previewInput?.current
            : undefined,
      },
      previewTrace,
      previewVisits: () => visits,
      key: digest,
      source: manifest,
      assets,
      root: catalog.root,
      catalog: () => catalog,
      manage() {},
      add() {},
      switchTo() {},
    },
    load: () => JSON.stringify(snapshot()),
    save(value, records) {
      state = JSON.parse(value);
      evidence.push(...JSON.parse(records));
    },
  };
  return { book, storage, digest, snapshot, restarted };
}
