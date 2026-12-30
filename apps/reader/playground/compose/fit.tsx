// A board keeps what the steps show and the buttons of the steps on one screen. What is
// higher than the room there is gives way in this order: the buttons stay at the foot of
// the screen while the board is there, long code shows only the lines around the step,
// and last the pictures take turns.
import { Text, View, cleanup, computed, context, effect, safeArea, signal, untracked, windowSize, type JSX, type ViewRef } from "nsh";
import { Action } from "../../src/ui/design/button";
import { ink, scaled, stageCorner, t, tool } from "../../src/ui/design/theme";
import { Segmented } from "../../src/ui/design/segmented";
import { Fade } from "../content/fade";
import { kindOf, type Thing } from "./views";
import { tr } from "../../src/ui/words";

/** The page a board lies on: how much of it is seen at once, and how far it is scrolled. */
export type Page = {
  height: () => number;
  y?: () => number;
  /** What floats over its foot while no board keeps its buttons there. */
  foot?: () => number;
  /** From where to where a board with held buttons lies in the window, or nothing. What else floats down there steps aside. */
  lies?: (board: string, at?: { top: number; bottom: number }) => void;
};
export const Sight = context<Page>({ height: () => windowSize().height - safeArea().top - t.space[48] - t.space[16] });

/** One thing on a board. `strip`: low enough to stay when the others take turns. */
export type Picture = { id: string; thing?: Thing; now: string };
export type Fit = {
  /** The buttons stay in sight. */
  held: () => boolean;
  /** This picture makes do with so many rows. */
  rows: (id: string) => number | undefined;
  /** It is this one's turn. */
  shown: (id: string) => boolean;
  turns: () => boolean;
  names: () => string[];
  turn: () => number;
  choose: (index: number) => void;
  measure: (id: string, height: number) => void;
  /** How high the board has come out. */
  stands: (height: number) => void;
  width: () => number;
  inset: () => number;
  /** Taking turns they all stand in the same room, so that nothing under them moves. */
  least: (id: string) => number;
};
const row = t.space[48] + t.gap.block;
const few = 5;
/** What the buttons need, with the words of the step. */
export const foots = { row: t.space[48] * 2, bar: 2 * t.space[48] + t.space[32] + t.space[48] };

export function fit(props: { width: () => number; inset: () => number; foot: number; keep: () => string | undefined; pictures: () => readonly Picture[] }): Fit {
  const sight = Sight();
  const seen = signal<Record<string, number>>({});
  const turn = signal(0);
  const kind = (it: Picture) => it.thing && kindOf(it.thing);
  // Before anything is drawn it is told, afterwards it is measured. Never what is folded.
  const high = (it: Picture, rows?: number) => kind(it)?.high?.(it.thing!, props.width(), it.id === props.keep() ? undefined : rows) || seen()[it.id] || 0;
  const all = (rows?: number) => props.pictures().reduce((sum, it) => sum + high(it, rows) + t.gap.block, 0);
  const room = () => sight.height() - props.foot;
  const over = computed(() => all() > room());
  // The task and the edges of the board come on top.
  const above = () => (seen()[""] ?? 0) + 2 * props.inset() + tool.prompt.lineHeight + t.gap.paragraph;
  // Nearly always this is known before anything is drawn. Where it was a little short, the board itself tells.
  const place = () => props.width() + " " + (sight.height() - (sight.foot?.() ?? 0));
  const short = signal("");
  const held = computed(() => all() + above() > room() || short() === place());
  const some = () => props.pictures().filter((it) => !kind(it)?.strip && it.id !== props.keep());
  const turns = computed(() => some().length > 1 && all(few) > room());
  // What the others leave to the one whose turn it is.
  const left = () => room() - row - props.pictures().filter((it) => !some().some((x) => x.id === it.id)).reduce((sum, it) => sum + high(it, few) + t.gap.block, 0);
  const at = () => Math.max(0, Math.min(turn(), some().length - 1));
  // A step that changes nothing in this picture but something in another shows the other.
  let before: Record<string, string> | undefined;
  effect(() => {
    const now = some().map((it) => [it.id, it.now] as const);
    untracked(() => {
      const changed = now.map(([id, x]) => before?.[id] !== undefined && x !== before[id]);
      before = Object.fromEntries(now);
      if (changed.some(Boolean) && !changed[at()]) turn.set(changed.indexOf(true));
    });
  });
  return {
    held,
    turns,
    rows: (id) => {
      const it = props.pictures().find((x) => x.id === id);
      if (!it || id === props.keep()) return undefined;
      // A row costs the least when it is folded, so it goes first.
      if (kind(it)?.strip) return held() ? few : undefined;
      if (!over()) return undefined;
      if (!turns()) return few;
      return high(it) > left() ? Math.max(few, Math.floor((left() - t.hit.touch - t.space[4]) / scaled(t.type.code.lineHeight))) : undefined;
    },
    least: (id) => (turns() && some().some((x) => x.id === id) ? Math.max(0, Math.min(left(), Math.max(...some().map((x) => high(x))))) : 0),
    shown: (id) => !turns() || !some().some((x) => x.id === id) || some()[at()].id === id,
    names: () => {
      const names = some().map((x) => tr(kind(x)?.name ?? "lesson.kind.picture"));
      return names.map((name, i) => (names.indexOf(name) === names.lastIndexOf(name) ? name : name + " " + (names.slice(0, i).filter((x) => x === name).length + 1)));
    },
    turn: at,
    choose: turn.set,
    measure: (id, height) => {
      if (untracked(seen)[id] !== height) seen.update((x) => ({ ...x, [id]: height }));
    },
    stands: (height) => untracked(() => {
      if (!held() && height > sight.height() - (sight.foot?.() ?? 0)) short.set(place());
    }),
    width: props.width,
    inset: props.inset,
  };
}

/** Tells the page where the board lies as long as its buttons are held. */
export function lies(board: string, it: Fit, view: () => ViewRef | null | undefined) {
  const page = Sight();
  if (!page.lies) return () => {};
  const look = () => {
    if (!untracked(it.held)) return page.lies!(board);
    void view()?.measure().then((at) => {
      if (at && untracked(it.held)) page.lies!(board, { top: at.pagePosition.y, bottom: at.pagePosition.y + at.bounds.size.height });
    });
  };
  effect(() => {
    page.y?.();
    it.held();
    untracked(look);
  });
  cleanup(() => page.lies!(board));
  return look;
}

export function Turns(props: { id: string; fit: Fit }) {
  return (
    <If when={props.fit.turns()}>
      <Segmented id={props.id + "-turn"} label={tr("lesson.kind.which")} labels={props.fit.names()} value={props.fit.turn()} choose={props.fit.choose} />
    </If>
  );
}

/** The foot of a board. It stays at the foot of the screen as long as the board is there. */
export function Held(props: { id: string; fit: Fit; children: JSX.Element }) {
  const inset = () => props.fit.inset();
  const corner = () => stageCorner(props.fit.width() + 2 * inset());
  return (
    <View
      testID={props.id + "-held"}
      style={{
        position: "sticky",
        bottom: 0,
        marginHorizontal: -inset(),
        marginTop: -t.space[12],
        marginBottom: -inset(),
        paddingHorizontal: inset(),
        paddingTop: t.space[8],
        paddingBottom: Math.max(t.space[12], safeArea().bottom),
        gap: t.space[4],
        backgroundColor: ink("experiment"),
        borderBottomLeftRadius: corner(),
        borderBottomRightRadius: corner(),
      }}
    >
      <Fade side="up" />
      {props.children}
    </View>
  );
}

/** Words and buttons in one row. */
export function InRow(props: { id: string; fit: Fit; text: string; first: boolean; last: boolean; previous: () => void; next: () => void }) {
  return (
    <View class="flex-row items-center" style={{ gap: t.space[4], minHeight: 2 * tool.content.lineHeight }}>
      <Text testID={props.id + "-label"} accessibilityLiveRegion="polite" style={{ ...tool.content, flex: 1, marginRight: t.space[8], color: ink("title") }}>
        {/* A number stays with its unit. */}
        {props.text.replace(/(\d) (?=\p{Script=Han})/gu, "$1\u00a0")}
      </Text>
      <Action id={props.id + "-prev"} icon="back" iconOnly={props.fit.width() < t.container.sequence} label={tr("lesson.previous")} size="large" variant="quiet" disabled={props.first} onPress={props.previous} />
      <Action id={props.id + "-next"} icon="next" label={tr("lesson.next")} variant="primary" disabled={props.last} onPress={props.next} />
    </View>
  );
}
