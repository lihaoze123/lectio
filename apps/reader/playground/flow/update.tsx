// The specimen has no server. What a check finds is chosen in the settings.
import { View, appInfo, signal } from "nsh";
import { Row } from "../../src/ui/design/row";
import { t } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import type { Flow } from "../../src/flow/course";
import { Panel, panelPad } from "../../src/flow/parts";
import { createUpdates, type Feed } from "../../src/flow/update";

const next = "0.2.0";
const size = 16;

const worlds = ["none", "found", "breaks", "elsewhere", "offline"] as const;
type World = (typeof worlds)[number];
const world = signal<World>("none");
const installed = signal<string | undefined>(undefined);
// The download has been cut off once.
let broke = false;
let done = 0;

export const version = () => installed() ?? appInfo().version ?? "";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const feed: Feed = {
  async check() {
    if (world() === "offline") throw Error("offline");
    if (world() === "none" || version() === next) return undefined;
    const lines = [tr("flow.update.logA"), tr("flow.update.logB"), tr("flow.update.logC")];
    const notes = [...lines.map((line) => "- " + line), "", "## " + tr("flow.update.mind"), "- " + tr("flow.update.mindA")].join("\n");
    return { version: next, notes, size: size * 1e6, here: world() !== "elsewhere" };
  },
  async load(on, stop) {
    if (!broke) done = 0;
    while (done < size) {
      await wait(250);
      if (stop.aborted) return void (done = 0);
      on(++done * 1e6, size * 1e6);
      if (world() === "breaks" && !broke && done >= size / 2) {
        broke = true;
        throw Error("cut off");
      }
    }
  },
  later: async () => {},
  // The real app starts again here, or hands over to the system.
  async now(flow) {
    installed.set(next);
    setTimeout(() => {
      updates.forget();
      flow.go("learn");
    });
  },
};
export const updates = createUpdates(feed);

/** Only in the specimen: what the check at the next launch comes back with. */
export function Launches(props: { flow: Flow }) {
  const listed = signal(false);
  const names = { none: "flow.update.asNone", found: "flow.update.asFound", breaks: "flow.update.asBreaks", elsewhere: "flow.update.asElsewhere", offline: "flow.update.asOffline" } as const;
  return (
    <>
      <Row id="launch" title={tr("flow.update.sample")} onPress={() => listed.set(true)} />
      <Panel open={listed()} title={tr("flow.update.sample")} close={() => listed.set(false)}>
        <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24], gap: t.space[4] }}>
          {worlds.map((kind) => (
            <Row
              id={"launch-" + kind}
              title={tr(names[kind])}
              onPress={() => {
                listed.set(false);
                world.set(kind);
                installed.set(undefined);
                broke = false;
                updates.forget();
                void updates.start();
                props.flow.go("learn");
              }}
            />
          ))}
        </View>
      </Panel>
    </>
  );
}
