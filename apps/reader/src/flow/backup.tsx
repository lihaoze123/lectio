// The learning record as one file: kept somewhere safe, and taken back from there.
// Courses are not in it. They are files already.
import { View, cleanup, signal } from "nsh";
import { Ask, type Question } from "../ui/design/floating";
import { waiting } from "../ui/design/motion";
import { Row, Rows } from "../ui/design/row";
import { t } from "../ui/design/theme";
import { listed, tr } from "../ui/words";
import { blank, packed, type Backup, type Flow, type Named, type Progress } from "./course";
import type { Backups } from "./host";
import { Caption } from "./parts";

export const dated = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

const format = 1;
type File = { lectio: "backup"; format: number; day: number; courses: (Named & { progress: object })[] };
export function written({ day, books, progress }: Backup): string {
  const courses = books.map(({ id, title }) => ({ id, title, progress: packed(progress[id]) }));
  return JSON.stringify({ lectio: "backup", format, day, courses } satisfies File);
}

const group = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
// Each part is of the kind it should be. A part this version does not know stays as it is.
function sound(p: object): p is Partial<Progress> {
  const like = blank();
  return Object.entries(p).every(([key, value]) => {
    const own = (like as Record<string, unknown>)[key];
    return own === undefined || (Array.isArray(own) ? Array.isArray(value) && value.every((x) => typeof x === "string") : group(value));
  });
}
export function readBack(text: string): Backup | "broken" | "alien" | "ahead" {
  let file: File;
  try {
    file = JSON.parse(text);
  } catch {
    // Cut off, it still begins as one. Of a download that never began nothing is there at all.
    return !text || text.startsWith('{"lectio":"backup"') ? "broken" : "alien";
  }
  if (!group(file) || file.lectio !== "backup") return "alien";
  if (file.format > format) return "ahead";
  const { day, courses } = file;
  if (!Number.isInteger(day) || !Array.isArray(courses)) return "broken";
  const progress: Backup["progress"] = {};
  for (const c of courses) {
    if (!group(c) || typeof c.id !== "string" || typeof c.title !== "string" || !group(c.progress) || !sound(c.progress)) return "broken";
    progress[c.id] = { ...blank(), ...c.progress };
  }
  return { day, books: courses.map(({ id, title }) => ({ id, title })), progress };
}

// Two are named. With more, the first stands for them all.
const named = (books: Named[]) =>
  books.length > 2
    ? tr("flow.backup.many", { title: books[0].title, n: books.length })
    : listed(books.map((b) => tr("flow.backup.title", { title: b.title })));

const troubles = {
  broken: { title: "flow.backup.broken", why: "flow.backup.brokenWhy", next: "flow.bring.another" },
  alien: { title: "flow.backup.alien", why: "flow.backup.alienWhy", next: "flow.bring.another" },
  ahead: { title: "flow.bring.ahead", why: "flow.backup.aheadWhy", next: undefined },
} as const;

export function BackupRows(props: { flow: Flow; at: Backups }) {
  const { flow } = props;
  const { save: put, pick, List } = props.at;
  const open = signal(false);
  const question = signal<Question | undefined>(undefined);
  // What came of it, on the line that was pressed.
  const news = signal<{ of: "save" | "restore"; says: string } | undefined>(undefined);
  const said = (of: "save" | "restore") => (news()?.of === of ? news()?.says : undefined);
  const saving = waiting();
  const reading = waiting();
  let choosing = false;
  let gone = false;
  cleanup(() => (gone = true));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  // One window of the system at a time.
  async function chosen<T>(ask: () => Promise<T>) {
    if (choosing || saving.on() || reading.on()) return undefined;
    news.set(undefined);
    choosing = true;
    return ask().finally(() => (choosing = false));
  }
  const unsaved = () => say({ title: tr("flow.backup.unsaved"), body: tr("flow.backup.unsavedWhy"), act: tr("flow.shelf.elsewhere"), run: save });

  async function save() {
    if (!flow.recorded().length) return say({ title: tr("flow.backup.nothing"), body: tr("flow.backup.nothingWhy") });
    const from = flow.backup();
    let write;
    try {
      write = await chosen(() => put(from));
    } catch (error) {
      console.warn("No place to save: " + (error as Error).message);
      return gone ? undefined : unsaved();
    }
    if (!write || gone) return;
    saving.start();
    const done = await write().then(
      () => true,
      (error) => void console.warn("Not saved: " + error.message),
    );
    if (gone) return;
    saving.done(() => (done ? news.set({ of: "save", says: tr("flow.backup.saved", { titles: named(from.books) }) }) : unsaved()));
  }
  function restore(from: Backup) {
    flow.restore(from);
    const lost = from.books.filter((b) => !flow.shelf().some((x) => x.id === b.id));
    news.set({
      of: "restore",
      says: lost.length ? tr("flow.backup.restoredSome", { titles: named(from.books), lost: named(lost) }) : tr("flow.backup.restored", { titles: named(from.books) }),
    });
  }
  async function choose() {
    const load = await chosen(pick);
    if (!load || gone) return;
    reading.start();
    const holds = await load();
    if (!gone) reading.done(() => read(holds));
  }
  function read(holds: Backup | keyof typeof troubles) {
    if (typeof holds === "string") {
      const { title, why, next } = troubles[holds];
      return say({ title: tr(title), body: tr(why), act: next && tr(next), run: choose });
    }
    // Nothing is lost where there was nothing.
    const both = holds.books.filter((b) => flow.recorded().some((x) => x.id === b.id));
    if (!both.length) return restore(holds);
    say({
      title: tr("flow.backup.ask", { day: dated(holds.day) }),
      body: tr("flow.backup.askWhy", { titles: named(both) }),
      act: tr("flow.backup.askDo"),
      danger: true,
      run: () => restore(holds),
    });
  }
  return (
    <View style={{ gap: t.gap.label }}>
      <Caption>{tr("flow.backup.name")}</Caption>
      <Rows>
        <Row id="backup" title={tr("flow.backup.save")} hint={tr(saving.told() ? "flow.backup.saving" : "flow.backup.saveHint")} news={said("save")} onPress={save} />
        <Row id="restore" title={tr("flow.backup.restore")} hint={tr(reading.told() ? "flow.backup.restoring" : "flow.backup.restoreHint")} news={said("restore")} onPress={choose} />
      </Rows>
      {List ? <List /> : <></>}
      <Ask open={open()} question={question()} close={() => open.set(false)} />
    </View>
  );
}
