// Bringing a course in: which file, what came of it, and what to do when it did not work.
import { Scroll, View, cleanup, signal } from "nsh";
import { Ask, type Question } from "../../src/ui/design/floating";
import { Row } from "../../src/ui/design/row";
import { waiting } from "../../src/ui/design/motion";
import { t } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import type { Flow } from "./course";
import type { Book } from "./outline";
import { Panel, panelPad } from "./parts";

const slow = 2500;
// 1.10 comes after 1.9. What follows the numbers, as in 1.0-beta, only says that it is another one.
const parts = (version: string) => version.split(/[-+]/)[0].split(".").map((n) => parseInt(n, 10) || 0);
export function older(a: string, b: string) {
  const [x, y] = [parts(a), parts(b)];
  const i = Array.from({ length: Math.max(x.length, y.length) }, (_, n) => n).find((n) => (x[n] ?? 0) !== (y[n] ?? 0));
  return i !== undefined && (x[i] ?? 0) < (y[i] ?? 0);
}

// Why a file is turned away. `next` is what the reader can do about it here; without one, there is nothing to press.
const troubles = {
  broken: { file: "flow.bring.fileBroken", title: "flow.bring.broken", why: "flow.bring.brokenWhy", next: "flow.bring.another" },
  alien: { file: "flow.bring.fileAlien", title: "flow.bring.alien", why: "flow.bring.alienWhy", next: "flow.bring.another" },
  ahead: { file: "flow.bring.fileAhead", title: "flow.bring.ahead", why: "flow.bring.aheadWhy", next: undefined },
  behind: { file: "flow.bring.fileBehind", title: "flow.bring.behind", why: "flow.bring.behindWhy", next: undefined },
  full: { file: "flow.bring.fileFull", title: "flow.bring.full", why: "flow.bring.fullWhy", next: "flow.bring.again" },
} as const;
type Trouble = keyof typeof troubles;
type File = { id: string; name: string } & ({ book: Book } | { trouble: Trouble });

// The specimen reads no file. These stand for all that can be picked in the window of the system.
function filesFor(flow: Flow): File[] {
  const mine = flow.shelf()[0];
  const other = (step: number): Book => ({ ...mine, version: mine.version.replace(/\.(\d+)\./, (_, n) => "." + (+n + step) + ".") });
  return [
    ...flow.sample!.missing().map((book) => ({ id: book.id, name: book.title + ".lectio", book })),
    ...(mine
      ? [
          { id: "newer", name: tr("flow.bring.fileNewer", { title: mine.title }), book: other(1) },
          { id: "same", name: tr("flow.bring.fileSame", { title: mine.title }), book: mine },
          { id: "older", name: tr("flow.bring.fileOlder", { title: mine.title }), book: other(-1) },
        ]
      : []),
    ...(Object.keys(troubles) as Trouble[]).map((trouble) => ({ id: trouble, name: tr(troubles[trouble].file), trouble })),
  ];
}

// Every place that brings a course in says the same while it waits, and when it is done.
// `then` is what that place does once the course is there.
export function importer(flow: Flow, then?: (book: Book) => void) {
  const picking = signal(false);
  const question = signal<Question | undefined>(undefined);
  const open = signal(false);
  const fresh = signal<Book | undefined>(undefined);
  // Said on the line of the course itself: nothing has to be answered, so nothing is in the way.
  const news = signal<{ book: Book; says: string } | undefined>(undefined);
  const wait = waiting();
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  const bring = () => {
    if (wait.on()) return;
    news.set(undefined);
    picking.set(true);
  };
  const has = (book: Book) => flow.shelf().some((b) => b.id === book.id);
  function land(book: Book, says?: string) {
    if (!has(book)) fresh.set(book);
    flow.bring(book);
    news.set(says ? { book, says } : undefined);
    then?.(book);
  }
  function read(file: File) {
    if ("trouble" in file) {
      const { title, why, next } = troubles[file.trouble];
      return say({ title: tr(title), body: tr(why), act: next && tr(next), run: bring });
    }
    const { book } = file;
    if (!has(book)) return land(book);
    const now = flow.find(book.id)!;
    if (book.version === now.version && book.print === now.print) return land(now, tr("flow.bring.same"));
    if (!older(book.version, now.version)) return land(book, tr("flow.bring.updated", { version: book.version }));
    say({
      title: tr("flow.bring.olderAsk", { title: book.title }),
      body: tr("flow.bring.olderWhy", { now: now.version, file: book.version }),
      act: tr("flow.bring.olderDo"),
      run: () => land(book, tr("flow.bring.wentBack", { version: book.version })),
    });
  }
  function pick(file: File) {
    picking.set(false);
    if (flow.sample?.files() !== "slow") return read(file);
    wait.start();
    timer = setTimeout(() => wait.done(() => read(file)), slow);
  }
  const Notice = () => (
    <>
      <Panel open={picking()} title={tr("flow.bring.pick")} close={() => picking.set(false)}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24] }}>
            <View style={{ gap: t.space[4] }}>
              <Each of={filesFor(flow)} key={(file) => file.id}>
                {(file) => <Row id={"file-" + file().id} title={file().name} onPress={() => pick(file())} />}
              </Each>
            </View>
          </View>
        </Scroll>
      </Panel>
      <Ask open={open()} question={question()} close={() => open.set(false)} />
    </>
  );
  return { fresh, bring, busy: wait.told, newsOf: (book: Book) => (news()?.book.id === book.id ? news()?.says : undefined), hush: () => news.set(undefined), Notice };
}
export type Importer = ReturnType<typeof importer>;
