// A board keeps what the steps show and the buttons of the steps on one screen. What is
// higher than the room there is gives way in this order: the buttons stay at the foot of
// the screen while the board is there, long code shows only the lines around the step,
// and last the pictures take turns.
import { Text, View, computed, context, effect, safeArea, signal, untracked, windowSize } from "nsh";
import { Action } from "../../src/ui/design/button";
import { ink, scaled, stageCorner, t, tool } from "../../src/ui/design/theme";
import { Segmented } from "../../src/ui/design/segmented";
import { Fade } from "../content/fade";
import { kindOf, kinds, type Thing } from "./views";

/** How much of a page is seen at once, and what lies over its lower edge. */
export const Sight = context<{ height: () => number; foot: () => number }>({
  height: () => windowSize().height - safeArea().top - t.space[48] - t.space[16],
  foot: () => 0,
});

export type Fit = {
  /** The buttons stay in sight. */
  held: () => boolean;
  /** This picture makes do with so many rows. */
  rows: (id: string) => number | undefined;
  /** It is this one's turn. */
  shown: (id: string) => boolean;
  tabs: () => boolean;
  names: () => string[];
  turn: () => number;
  choose: (index: number) => void;
  /** The height of what cannot say it beforehand. */
  measure: (id: string, height: number) => void;
  foot: () => number;
  width: () => number;
  inset: () => number;
  /** Taking turns they all stand in the same room, so that nothing under them moves. */
  least: () => number;
};
const bar = t.space[48] * 2;
const row = t.space[48] + t.gap.block;
const few = 5;

export function fit(props: { width: () => number; inset: () => number; things: () => readonly Thing[]; lit: (thing: Thing) => string }): Fit {
  const sight = Sight();
  const seen = signal<Record<string, number>>({});
  const turn = signal(0);
  const high = (thing: Thing, rows?: number) => (kinds[thing.kind] && kindOf(thing).high?.(thing, props.width(), rows)) || seen()[thing.id] || 0;
  const all = (rows?: number) => props.things().reduce((sum, thing) => sum + high(thing, rows) + t.gap.block, 0);
  const room = () => sight.height() - sight.foot() - bar;
  const over = computed(() => all() > room());
  // The task and the edges of the board come on top.
  const above = () => (seen()[""] ?? 0) + 2 * props.inset() + tool.prompt.lineHeight + t.gap.paragraph;
  const held = computed(() => all() + above() > room());
  const tabs = computed(() => props.things().length > 1 && all(few) > room());
  const at = () => Math.min(turn(), props.things().length - 1);
  // A step that changes nothing in this picture but something in another shows the other.
  let before: string[] | undefined;
  effect(() => {
    const now = props.things().map(props.lit);
    untracked(() => {
      const changed = now.map((x, i) => before !== undefined && x !== before[i]);
      before = now;
      if (changed.some(Boolean) && !changed[at()]) turn.set(changed.indexOf(true));
    });
  });
  return {
    held,
    tabs,
    rows: (id) => {
      const thing = props.things().find((x) => x.id === id);
      if (!thing || !over()) return undefined;
      if (!tabs()) return few;
      return high(thing) + row > room() ? Math.max(few, Math.floor((room() - row - t.hit.touch - t.space[4]) / scaled(t.type.code.lineHeight))) : undefined;
    },
    least: () => (tabs() ? Math.min(room() - row, Math.max(...props.things().map((x) => high(x)))) : 0),
    shown: (id) => !tabs() || props.things()[at()]?.id === id,
    names: () => {
      const names = props.things().map((x) => kinds[x.kind]?.name ?? "图");
      return names.map((name, i) => (names.indexOf(name) === names.lastIndexOf(name) ? name : name + " " + (names.slice(0, i).filter((x) => x === name).length + 1)));
    },
    turn: at,
    choose: turn.set,
    measure: (id, height) => {
      if (untracked(seen)[id] !== height) seen.update((x) => ({ ...x, [id]: height }));
    },
    foot: sight.foot,
    width: props.width,
    inset: props.inset,
  };
}

export function Turns(props: { id: string; fit: Fit }) {
  return (
    <If when={props.fit.tabs()}>
      <Segmented id={props.id + "-turn"} label="看哪一样" labels={props.fit.names()} value={props.fit.turn()} choose={props.fit.choose} />
    </If>
  );
}

/** Words and buttons in one row at the foot of the screen, as long as the board is there. */
export function Held(props: { id: string; fit: Fit; text: string; first: boolean; last: boolean; previous: () => void; next: () => void }) {
  const inset = () => props.fit.inset();
  const corner = () => stageCorner(props.fit.width() + 2 * inset());
  return (
    <View
      testID={props.id + "-held"}
      style={{
        position: "sticky",
        bottom: props.fit.foot(),
        marginHorizontal: -inset(),
        marginTop: -t.space[12],
        marginBottom: -inset(),
        paddingHorizontal: inset(),
        paddingTop: t.space[8],
        paddingBottom: Math.max(t.space[12], props.fit.foot() ? 0 : safeArea().bottom),
        backgroundColor: ink("experiment"),
        borderBottomLeftRadius: corner(),
        borderBottomRightRadius: corner(),
      }}
    >
      <Fade up />
      <View class="flex-row items-center" style={{ gap: t.space[4], minHeight: 2 * tool.content.lineHeight }}>
        <Text testID={props.id + "-label"} accessibilityLiveRegion="polite" style={{ ...tool.content, flex: 1, marginRight: t.space[8], color: ink("title") }}>
          {/* A number stays with its unit. */}
          {props.text.replace(/(\d) (?=\p{Script=Han})/gu, "$1\u00a0")}
        </Text>
        <Action id={props.id + "-prev"} icon="back" iconOnly={props.fit.width() < t.container.sequence} label="上一步" size="large" variant="quiet" disabled={props.first} onPress={props.previous} />
        <Action id={props.id + "-next"} icon="next" label="下一步" variant="primary" disabled={props.last} onPress={props.next} />
      </View>
    </View>
  );
}
