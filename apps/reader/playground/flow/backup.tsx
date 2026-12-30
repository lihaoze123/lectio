// The files of the specimen: what was saved here, one from elsewhere, and three that are no good.
import { Scroll, View, signal } from "nsh";
import { Row } from "../../src/ui/design/row";
import { t } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import { dated } from "../../src/flow/backup";
import type { Backup } from "../../src/flow/course";
import type { Backups } from "../../src/flow/host";
import { Panel, panelPad } from "../../src/flow/parts";
import { files, later } from "./world";

const bad = { broken: "flow.backup.fileBroken", alien: "flow.backup.fileAlien", ahead: "flow.backup.fileAhead" } as const;
type File = { id: string; name: string; holds: Backup | keyof typeof bad };

export function backups(elsewhere: () => Backup): () => Backups {
  // It outlives the page, as a file would.
  const saved = signal<Backup | undefined>(undefined);
  const all = (): File[] => {
    const of = (id: string, from: Backup, key: "flow.backup.fileMine" | "flow.backup.fileOther") => ({ id, name: tr(key, { day: dated(from.day) }), holds: from });
    const mine = saved();
    return [
      ...(mine ? [of("mine", mine, "flow.backup.fileMine")] : []),
      of("other", elsewhere(), "flow.backup.fileOther"),
      ...(Object.keys(bad) as (keyof typeof bad)[]).map((id) => ({ id, name: tr(bad[id]), holds: id })),
    ];
  };
  return () => {
    const picking = signal(false);
    let answer: ((file?: File) => void) | undefined;
    const pick = (file?: File) => {
      picking.set(false);
      answer?.(file);
      answer = undefined;
    };
    return {
      save: async (from) => async () => {
        if (files() === "bad") throw Error("no room");
        if (files() === "slow") await later();
        saved.set(from);
      },
      async pick() {
        picking.set(true);
        const file = await new Promise<File | undefined>((done) => (answer = done));
        return file && (async () => {
          if (files() === "slow") await later();
          return file.holds;
        });
      },
      List: () => (
        <Panel open={picking()} title={tr("flow.bring.pick")} close={() => pick()}>
          <Scroll style={{ flexShrink: 1 }}>
            <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24], gap: t.space[4] }}>
              <Each of={all()} key={(file) => file.id}>
                {(file) => <Row id={"backup-" + file().id} title={file().name} onPress={() => pick(file())} />}
              </Each>
            </View>
          </Scroll>
        </Panel>
      ),
    };
  };
}
