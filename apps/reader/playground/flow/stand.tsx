// What the specimen has in place of files, a server and a second device.
import { Scroll, View, batch, platform, signal } from "nsh";
import { Row, Rows } from "../../src/ui/design/row";
import { t } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import { backups } from "./backup";
import type { Backup, Flow } from "../../src/flow/course";
import type { Courses, Got, Host, Trouble } from "../../src/flow/host";
import type { Book } from "../../src/flow/outline";
import { Caption, Choices, Panel, panelPad } from "../../src/flow/parts";
import { Launches, News, UpdatePanel, Updates, version } from "./update";
import { files, kinds, later, trouble, troubles } from "./world";

const names = { broken: "flow.bring.fileBroken", alien: "flow.bring.fileAlien", ahead: "flow.bring.fileAhead", behind: "flow.bring.fileBehind", full: "flow.bring.fileFull" } as const;
type File = { id: string; name: string; got: Got };

// These stand for all that can be picked in the window of the system.
function filesFor(flow: Flow): File[] {
  const mine = flow.shelf()[0];
  const other = (step: number): Book => ({ ...mine, version: mine.version.replace(/\.(\d+)\./, (_, n) => "." + (+n + step) + ".") });
  return [
    ...flow.all().filter((b) => !flow.shelf().includes(b)).map((book) => ({ id: book.id, name: book.title + ".lectio", got: { book } })),
    ...(mine
      ? [
          { id: "newer", name: tr("flow.bring.fileNewer", { title: mine.title }), got: { book: other(1) } },
          { id: "same", name: tr("flow.bring.fileSame", { title: mine.title }), got: { book: mine } },
          { id: "older", name: tr("flow.bring.fileOlder", { title: mine.title }), got: { book: other(-1) } },
        ]
      : []),
    ...(Object.keys(names) as Trouble[]).map((id) => ({ id, name: tr(names[id]), got: { trouble: id } })),
  ];
}

function courses(flow: Flow): Courses {
  const picking = signal(false);
  let answer: ((file?: File) => void) | undefined;
  const pick = (file?: File) => {
    picking.set(false);
    answer?.(file);
    answer = undefined;
  };
  return {
    async pick() {
      picking.set(true);
      const file = await new Promise<File | undefined>((done) => (answer = done));
      return file && (async () => {
        if (files() === "slow") await later();
        return file.got;
      });
    },
    List: () => (
      <Panel open={picking()} title={tr("flow.bring.pick")} close={() => pick()}>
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
    ),
  };
}

export type Doors = { exit?: () => void; anew?: () => void };
function Tools(props: Doors & { flow: Flow }) {
  const { flow } = props;
  return (
    <View style={{ gap: t.gap.label }}>
      <Caption>{tr("flow.settings.specimen")}</Caption>
      <Choices
        id="files"
        label={tr("flow.settings.files")}
        items={[tr("flow.settings.fine"), tr("flow.settings.slow"), tr("flow.settings.bad")]}
        index={kinds.indexOf(files())}
        select={(i) => files.set(kinds[i])}
      />
      <Choices
        id="lessons"
        label={tr("flow.settings.lessons")}
        items={[tr("flow.settings.fine"), tr("flow.settings.stops"), tr("flow.settings.blank")]}
        index={troubles.indexOf(trouble())}
        select={(i) =>
          batch(() => {
            trouble.set(troubles[i]);
            // As if it had been brought in again, so that its lessons start anew.
            if (flow.shelf().length) flow.bring({ ...flow.book() });
          })
        }
      />
      <Rows>
        <Row
          id="wait"
          title={tr("flow.settings.wait")}
          onPress={() => {
            flow.wait(3);
            flow.go("practice");
          }}
        />
        <Launches flow={flow} />
        <If when={!!props.anew}>
          <Row id="anew" title={tr("flow.settings.anew")} onPress={() => props.anew?.()} />
        </If>
        <If when={!!props.exit}>
          <Row id="flow-exit" title={tr("flow.settings.exit")} onPress={() => props.exit?.()} />
        </If>
      </Rows>
    </View>
  );
}

export const stand = (elsewhere: () => Backup, doors: Doors = {}): Host => ({
  courses,
  exports: () => ({
    forms: ["android", "ios"].includes(platform.os) ? ["lectio"] : ["lectio", "html", "pdf"],
    ask: async () => async () => {
      if (files() === "bad") throw Error("no room");
      if (files() === "slow") await later();
      return "done";
    },
    stop() {},
  }),
  backups: backups(elsewhere),
  Updates,
  News,
  Over: UpdatePanel,
  Tools: (props) => <Tools flow={props.flow} {...doors} />,
  version,
});
