// A point of the book as the map draws it, small enough to stand among others.
// Blue with a check is known, a ring to come back to is not, gray was never asked.
// Read again since, it turns blue, and still waits for its check.
import { Canvas, Text, View, createAnimatedValue, type CanvasRenderingContext2D, type JSX } from "nsh";
import { press, sprout, wave } from "../ui/design/motion";
import { SymbolIcon, type SymbolName } from "../ui/design/symbols";
import { compact, ink, mix, solid, t, tint } from "../ui/design/theme";
import { sentence } from "../ui/design/type";
import { Tap, side } from "../ui/design/tap";
import type { Flow, Mark } from "./course";
import { indexOf, isPoint, type Point } from "./outline";
import { Caption } from "./parts";
import { joined, tr } from "../ui/words";

const node = t.hit.touch + t.space[8];
const glyph: Record<Mark, SymbolName> = { known: "check", missed: "reset", reread: "book", new: "book" };
const learnt = (mark: Mark) => mark === "known" || mark === "reread";
const fill = (mark: Mark) => (learnt(mark) ? solid(1).face : solid("quiet").face);
const spoken = { known: "flow.state.known", missed: "flow.state.missed", reread: "flow.state.missed", new: "flow.state.fresh" } as const;
const edge = (mark: Mark, down = false) => side("block", learnt(mark) ? solid(1).edge : solid("quiet").edge, down);
const face = (size: number) => ({
  width: size,
  height: size,
  borderRadius: size < node ? t.radius.control : t.pilot.stage.compactCorner,
  borderCurve: "continuous" as const,
});

// Laid over what was there before, one after the other in reading order.
export function Turn(props: { index: number; count: number; still?: boolean; alone?: boolean; children: JSX.Element }) {
  const shown = createAnimatedValue(props.still ? 1 : 0);
  if (!props.still) sprout(shown, wave(props.index, props.count));
  return (
    <View class={props.alone ? undefined : "absolute left-0 top-0"} style={{ opacity: shown, transform: [{ scale: shown }] }}>
      {props.children}
    </View>
  );
}

// Only what can be pressed shows a side. This one lies flat, on the page or on a gray `tray`.
export function Block(props: { mark: Mark; size?: number; tray?: boolean }) {
  return (
    <View
      class="items-center justify-center"
      style={{
        ...face(props.size ?? node),
        backgroundColor: props.tray && !learnt(props.mark) ? tint("tile") : fill(props.mark),
      }}
    >
      <SymbolIcon name={glyph[props.mark]} active={props.mark !== "new"} />
    </View>
  );
}

// Small squares, drawn at once. A long book has hundreds of them on one page, and a view
// for each would keep the reader waiting for the page.
type Look = "full" | "dim" | "hollow" | "none";
export function square(c: CanvasRenderingContext2D, look: Look, x: number, y: number, width: number, height: number) {
  const line = look === "hollow" ? t.optical.step : 0;
  c.beginPath();
  c.roundRect(x + line / 2, y + line / 2, width - line, height - line, t.optical.limit);
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = ink("action");
    c.stroke();
  } else {
    c.fillStyle = ink(look === "full" ? "action" : look === "dim" ? "secondary" : "pressed");
    c.fill();
  }
}

// A chapter at a glance: where the reader has been, and where the holes are.
// It stays on one line, and one square is as wide in every chapter.
export function Strip(props: { flow: Flow; chapter: number }) {
  const { flow } = props;
  const { points } = indexOf(flow.book());
  const most = Math.max(...points.map((p) => p.length));
  const rest = most - points[props.chapter].length;
  const [size, gap, wide] = [t.space[8], t.optical.limit, t.space[8]];
  const groups = flow.book().chapters[props.chapter].sections.map((s) => s.steps.filter(isPoint)).filter((own) => own.length);
  const look: Record<Mark, Look> = { known: "full", missed: "hollow", reread: "hollow", new: "none" };
  return (
    <Canvas
      testID={"strip-" + props.chapter}
      accessible={false}
      style={{ height: size, maxWidth: most * (size + gap) + points.length * wide, pointerEvents: "none" }}
      draw={(c, { width }) => {
        // What the longest chapter has more is left free at the end.
        const room = (width - wide * (groups.length - (rest ? 0 : 1))) / most;
        let x = 0;
        for (const own of groups) {
          const each = room - (gap * (own.length - 1)) / own.length;
          own.forEach((point, i) => square(c, look[flow.mark(point.id)], x + i * (each + gap), 0, each, size));
          x += room * own.length + wide;
        }
      }}
    />
  );
}

export const half = () => (compact() ? "50%" : t.space[32] * 6);
export const third = () => (compact() ? "33.33%" : t.space[32] * 4);

// The block with its name, to be pressed. As on the map, only the block answers.
type Turned = { index: number; count: number; still?: boolean };
export function Tile(props: { flow: Flow; point: Point; turn?: Turned; onPress: () => void }) {
  const { flow, point } = props;
  const mark = () => flow.mark(point.id);
  const note = () =>
    !point.lesson && mark() === "missed" ? tr("flow.state.noLesson") : flow.own().said[point.id] === "reread" ? tr("flow.state.read") : "";
  const rest = () => fill(mark());
  return (
    <Tap
      inner
      raised="block"
      id={"learn-" + point.id}
      label={joined(point.title, tr(spoken[mark()]), note())}
      onPress={props.onPress}
      style={{ width: third(), paddingRight: t.space[8], gap: t.space[8] }}
    >
      {({ hovered, down, sink, edge: around }) => (
      <>
      <Turn {...(props.turn ?? { index: 0, count: 1, still: true })} alone>
      <View
        class="items-center justify-center"
        style={{
          ...face(node),
          backgroundColor: down() ? mix(rest(), tint("pressed")) : hovered() ? mix(rest(), tint("hover")) : rest(),
          boxShadow: around(edge(mark(), down())),
          transform: [{ translateY: sink }],
          transitionProperty: "background-color, box-shadow",
          transitionDuration: press(down()),
        }}
      >
        <SymbolIcon name={glyph[mark()]} active={mark() !== "new"} />
      </View>
      </Turn>
      <View>
        <Text style={{ ...t.type.nav, color: ink(mark() === "new" ? "body" : "title") }}>{sentence(point.title)}</Text>
        <If when={!!note()}>
          <Caption>{note()}</Caption>
        </If>
      </View>
      </>
      )}
    </Tap>
  );
}
export function Tiles(props: { children: JSX.Element }) {
  return (
    <View class="flex-row flex-wrap" style={{ rowGap: t.space[16] }}>
      {props.children}
    </View>
  );
}

// Named, but not to be pressed: what a review is about to ask, or what is known already.
export function Named(props: { mark: Mark; title: string; tray?: boolean }) {
  return (
    <View class="flex-row items-center" style={{ gap: t.space[8] }}>
      <Block mark={props.mark} size={t.space[32]} tray={props.tray} />
      <Text style={{ ...t.type.nav, color: ink("title"), flexShrink: 1 }}>{sentence(props.title)}</Text>
    </View>
  );
}
