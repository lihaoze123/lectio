// What was done here stays when the app is closed: a file for each course, and one for the
// settings and the shelf. The files themselves are in ext/lesson-native/src/keep.rs.
import { effect, lifecycle, untracked } from "nsh";
import { Application } from "nsh/desktop";
import { Books, Keep } from "lesson-native";
import { bookFrom } from "./book";
import { blank, type Flow, type Progress, type Setup } from "./course";
import type { Book } from "./outline";
import { choices, type Choice } from "./settings";

type Settings = { format: 1; welcomed: boolean; shelf: string[]; choices: Choice };
// Of the questions of a round only the ids. The rest is in the course.
type Record1 = { format: 1; id: string; progress: Progress };
type Kept = { settings: Settings | null; records: Record1[]; courses: string[] };
// Without a folder, as in a test, nothing is written either.
let able = false;

/** What the flow starts with. The choices take hold at once. */
export function kept(): Omit<Setup, "host"> {
  const own = bookFrom(Books.starter())!;
  const text = Keep.load();
  able = text !== null;
  const { settings, records, courses }: Kept = text ? JSON.parse(text) : { settings: null, records: [], courses: [] };
  const files = courses.map((c) => bookFrom(c)).filter((b): b is Book => !!b);
  // Another edition of it may have been brought in since.
  const books = files.some((b) => b.id === own.id) ? files : [own, ...files];
  const order = (settings?.shelf ?? [own.id]).filter((id) => books.some((b) => b.id === id));
  if (settings) choices.apply(settings.choices);
  return {
    books,
    // A course that was put away just before the end may not have come onto the shelf.
    shelf: [...order, ...files.map((b) => b.id).filter((id) => !order.includes(id))],
    starter: own.id,
    first: !settings?.welcomed,
    progress: Object.fromEntries(records.map((r) => [r.id, { ...blank(), ...r.progress }])),
  };
}

/** Puts the file of a course away for the next start. It says whether that worked. */
export async function putAway(book: Book, bytes: Uint8Array) {
  try {
    if (able) await Keep.add(book.id, bytes);
    return true;
  } catch (error) {
    console.warn("Not kept: " + (error as Error).message);
    return false;
  }
}

// Long enough for what happens at once to become one write, short enough to lose nothing by.
const pause = 400;

/** Writes down whatever changes from now on. */
export function keepUp(flow: Flow) {
  if (!able) return;
  // By course, and "" for the settings: what to write, or nothing to erase it.
  const due = new Map<string, () => object | undefined>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Later ones win, also over those of a run before this one.
  let turn = Date.now();
  function write(now: boolean) {
    clearTimeout(timer);
    timer = undefined;
    const all = [...due];
    due.clear();
    for (const [id, make] of all) {
      const what = untracked(make);
      const args = [id || null, what ? JSON.stringify(what) : null, ++turn] as const;
      const failed = (error: unknown) => {
        console.warn("Not kept: " + (error as Error).message);
        // Tried again with the next change, or when the reader leaves.
        if (!due.has(id)) due.set(id, make);
      };
      if (!now) Keep.write(...args).catch(failed);
      else
        try {
          Keep.writeNow(...args);
        } catch (error) {
          failed(error);
        }
    }
  }
  function soon(id: string, make: () => object | undefined) {
    due.set(id, make);
    timer ??= setTimeout(() => write(false), pause);
  }

  let was = untracked(flow.records);
  effect(() => {
    const now = flow.records();
    for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[id] !== now[id]) soon(id, () => record(id));
    was = now;
  });
  const record = (id: string): Record1 | undefined => {
    const now = flow.records()[id];
    if (!now) return undefined;
    const rounds = Object.values(now.rounds).map((r) => [r.id, { ...r, questions: r.questions.map((q) => ({ id: q.id })) }]);
    return { format: 1, id, progress: { ...now, rounds: Object.fromEntries(rounds) } };
  };

  const settings = (): Settings => ({
    format: 1,
    welcomed: flow.route().page !== "welcome",
    shelf: flow.shelf().map((b) => b.id),
    choices: choices.read(),
  });
  let last = untracked(() => JSON.stringify(settings()));
  let shelf = untracked(settings).shelf;
  effect(() => {
    const now = settings();
    for (const id of shelf) if (!now.shelf.includes(id)) Keep.remove(id);
    shelf = now.shelf;
    const text = JSON.stringify(now);
    if (text !== last) soon("", settings);
    last = text;
  });

  // A phone may end an app that is not in front without a word.
  effect(() => {
    if (lifecycle() !== "active") untracked(() => write(true));
  });
  Application.on("quit", () => write(true));
}
