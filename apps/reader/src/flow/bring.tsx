// Bringing a course in: which file, what came of it, and what to do when it did not work.
import { cleanup, signal } from "nsh";
import { Ask, type Question } from "../ui/design/floating";
import { waiting } from "../ui/design/motion";
import { tr } from "../ui/words";
import type { Flow } from "./course";
import type { Got, Trouble } from "./host";
import type { Book } from "./outline";

// 1.10 comes after 1.9. What follows the numbers, as in 1.0-beta, only says that it is another one.
const parts = (version: string) => version.split(/[-+]/)[0].split(".").map((n) => parseInt(n, 10) || 0);
export function older(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  const i = Array.from({ length: Math.max(x.length, y.length) }, (_, n) => n).find((n) => (x[n] ?? 0) !== (y[n] ?? 0));
  return i !== undefined && (x[i] ?? 0) < (y[i] ?? 0);
}

// Why a file is turned away. `next` is what the reader can do about it here; without one, there is nothing to press.
const troubles = {
  broken: { title: "flow.bring.broken", why: "flow.bring.brokenWhy", next: "flow.bring.another" },
  alien: { title: "flow.bring.alien", why: "flow.bring.alienWhy", next: "flow.bring.another" },
  ahead: { title: "flow.bring.ahead", why: "flow.bring.aheadWhy", next: undefined },
  behind: { title: "flow.bring.behind", why: "flow.bring.behindWhy", next: undefined },
  full: { title: "flow.bring.full", why: "flow.bring.fullWhy", next: "flow.bring.again" },
} as const satisfies Record<Trouble, object>;

// Every place that brings a course in says the same while it waits, and when it is done.
// `then` is what that place does once the course is there.
type Load = () => Promise<Got>;
export function importer(flow: Flow, then?: (book: Book) => void) {
  const question = signal<Question | undefined>(undefined);
  const open = signal(false);
  const fresh = signal<Book | undefined>(undefined);
  // Said on the line of the course itself: nothing has to be answered, so nothing is in the way.
  const news = signal<{ book: Book; says: string } | undefined>(undefined);
  const wait = waiting();
  const { pick, List } = flow.host.courses(flow);
  let choosing = false;
  let gone = false;
  cleanup(() => (gone = true));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  const bring = async () => {
    if (wait.on() || choosing) return;
    news.set(undefined);
    choosing = true;
    const load = await pick().finally(() => (choosing = false));
    if (load && !gone) await begin(load);
  };
  async function begin(load: Load) {
    wait.start();
    const got = await load();
    if (!gone) wait.done(() => read(got));
  }
  // Those that came by themselves, one after another: each may have something to ask.
  const line: Load[] = [];
  const next = () => {
    if (wait.on() || choosing || open() || gone) return;
    const load = line.shift();
    if (load) void begin(load);
  };
  const take = (load: Load) => {
    line.push(load);
    next();
  };
  const has = (book: Book) => flow.shelf().some((b) => b.id === book.id);
  async function land(book: Book, says?: string, keep?: () => Promise<boolean>) {
    // On the device first: a course that is gone the next day was never brought in.
    if (keep && !(await keep())) return gone ? undefined : trouble("full");
    if (gone) return flow.bring(book);
    if (!has(book)) fresh.set(book);
    flow.bring(book);
    news.set(says ? { book, says } : undefined);
    then?.(book);
    next();
  }
  function trouble(kind: Trouble) {
    const { title, why, next } = troubles[kind];
    say({ title: tr(title), body: tr(why), act: next && tr(next), run: bring });
  }
  function read(file: Got) {
    if ("trouble" in file) return trouble(file.trouble);
    const { book, keep } = file;
    if (!has(book)) return land(book, undefined, keep);
    const now = flow.find(book.id)!;
    if (book.version === now.version && book.print === now.print) return land(now, tr("flow.bring.same"));
    if (!older(book.version, now.version)) return land(book, tr("flow.bring.updated", { version: book.version }), keep);
    say({
      title: tr("flow.bring.olderAsk", { title: book.title }),
      body: tr("flow.bring.olderWhy", { now: now.version, file: book.version }),
      act: tr("flow.bring.olderDo"),
      run: () => void land(book, tr("flow.bring.wentBack", { version: book.version }), keep),
    });
  }
  const Notice = () => (
    <>
      {List ? <List /> : <></>}
      <Ask open={open()} question={question()} close={() => { open.set(false); next(); }} />
    </>
  );
  return { fresh, bring, take, busy: wait.told, tell: (book: Book, says: string) => news.set({ book, says }), newsOf: (book: Book) => (news()?.book.id === book.id ? news()?.says : undefined), hush: () => news.set(undefined), Notice };
}
export type Importer = ReturnType<typeof importer>;
