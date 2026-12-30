// The learning record as one file: kept somewhere safe, and taken back from there.
// Courses are not in it. They are files already.
import { Scroll, View, cleanup, signal } from "nsh";
import { Ask, type Question } from "../../src/ui/design/floating";
import { Row, Rows } from "../../src/ui/design/row";
import { waiting } from "../../src/ui/design/motion";
import { t } from "../../src/ui/design/theme";
import { listed, tr } from "../../src/ui/words";
import type { Backup, Flow } from "../../src/flow/course";
import type { Book } from "../../src/flow/outline";
import { Caption, Panel, panelPad } from "../../src/flow/parts";
import { files, slow } from "./world";

const dated = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
// Two are named. With more, the first stands for them all.
const named = (books: Book[]) =>
  books.length > 2
    ? tr("flow.backup.many", { title: books[0].title, n: books.length })
    : listed(books.map((b) => tr("flow.backup.title", { title: b.title })));

const troubles = {
  broken: { file: "flow.backup.fileBroken", title: "flow.backup.broken", why: "flow.backup.brokenWhy", next: "flow.bring.another" },
  alien: { file: "flow.backup.fileAlien", title: "flow.backup.alien", why: "flow.backup.alienWhy", next: "flow.bring.another" },
  ahead: { file: "flow.backup.fileAhead", title: "flow.bring.ahead", why: "flow.backup.aheadWhy", next: undefined },
} as const;
type Trouble = keyof typeof troubles;
type File = { id: string; name: string; holds: Backup | Trouble };

function filesFor(flow: Flow, elsewhere: Backup): File[] {
  const of = (id: string, from: Backup, key: "flow.backup.fileMine" | "flow.backup.fileOther") => ({ id, name: tr(key, { day: dated(from.day) }), holds: from });
  const mine = flow.saved();
  return [
    ...(mine ? [of("mine", mine, "flow.backup.fileMine")] : []),
    of("other", elsewhere, "flow.backup.fileOther"),
    ...(Object.keys(troubles) as Trouble[]).map((id) => ({ id, name: tr(troubles[id].file), holds: id })),
  ];
}

export function Backups(props: { flow: Flow; elsewhere: () => Backup }) {
  const { flow } = props;
  const picking = signal(false);
  const open = signal(false);
  const question = signal<Question | undefined>(undefined);
  // What came of it, on the line that was pressed.
  const news = signal<{ of: "save" | "restore"; says: string } | undefined>(undefined);
  const said = (of: "save" | "restore") => (news()?.of === of ? news()?.says : undefined);
  const saving = waiting();
  const reading = waiting();
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  const after = (wait: typeof saving, run: () => void) => {
    if (files() !== "slow") return run();
    wait.start();
    timer = setTimeout(() => wait.done(run), slow);
  };
  const idle = () => !saving.on() && !reading.on();

  function save() {
    if (!idle()) return;
    news.set(undefined);
    if (!flow.recorded().length) return say({ title: tr("flow.backup.nothing"), body: tr("flow.backup.nothingWhy") });
    if (files() === "bad") return say({ title: tr("flow.backup.unsaved"), body: tr("flow.backup.unsavedWhy"), act: tr("flow.shelf.elsewhere"), run: () => {} });
    after(saving, () => {
      flow.save();
      news.set({ of: "save", says: tr("flow.backup.saved", { titles: named(flow.recorded()) }) });
    });
  }
  function choose() {
    if (!idle()) return;
    news.set(undefined);
    picking.set(true);
  }
  function restore(from: Backup) {
    flow.restore(from);
    const lost = from.books.filter((b) => !flow.shelf().some((x) => x.id === b.id));
    news.set({
      of: "restore",
      says: lost.length ? tr("flow.backup.restoredSome", { titles: named(from.books), lost: named(lost) }) : tr("flow.backup.restored", { titles: named(from.books) }),
    });
  }
  function read(holds: File["holds"]) {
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
      <Panel open={picking()} title={tr("flow.bring.pick")} close={() => picking.set(false)}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24], gap: t.space[4] }}>
            <Each of={filesFor(flow, props.elsewhere())} key={(file) => file.id}>
              {(file) => (
                <Row
                  id={"backup-" + file().id}
                  title={file().name}
                  onPress={() => {
                    const { holds } = file();
                    picking.set(false);
                    after(reading, () => read(holds));
                  }}
                />
              )}
            </Each>
          </View>
        </Scroll>
      </Panel>
      <Ask open={open()} question={question()} close={() => open.set(false)} />
    </View>
  );
}
