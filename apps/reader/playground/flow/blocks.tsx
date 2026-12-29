// A point of the book as the map draws it, small enough to stand among others.
// Blue with a check is known, a ring to come back to is not, gray was never asked.
// Read again since, it turns blue, and still waits for its check.
import { Text, View, createAnimatedValue, inputModality, signal, type JSX } from "nsh";
import { Button } from "nsh/base";
import { press, pressing, sprout, wave } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { compact, ink, mix, ring, solid, t, tint, tool } from "../../src/ui/design/theme";
import { sentence } from "../../src/ui/design/type";
import type { Flow, Mark } from "./course";
import type { Point } from "./outline";
import { Caption } from "./parts";

const node = t.hit.touch + t.space[8];
const glyph: Record<Mark, SymbolName> = { known: "check", missed: "reset", reread: "book", new: "book" };
const learnt = (mark: Mark) => mark === "known" || mark === "reread";
const fill = (mark: Mark) => (learnt(mark) ? solid(1).face : solid("quiet").face);
const spoken: Record<Mark, string> = { known: "会", missed: "还不会", reread: "还不会", new: "没做过" };
/** The side of a block that has one color all over. */
export const side = (color: string, down = false) => "inset 0 -" + (t.pilot.block.edge - (down ? t.pilot.block.sink : 0)) + "px 0 " + color;
const edge = (mark: Mark, down = false) => side(learnt(mark) ? solid(1).edge : solid("quiet").edge, down);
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

// A chapter at a glance: where the reader has been, and where the holes are.
// It stays on one line, and one square is as wide in every chapter.
export function Strip(props: { flow: Flow; chapter: number }) {
  const { flow } = props;
  const points = (c: number) => flow.steps().filter((s): s is Point => s.kind === "point" && s.chapter === c);
  const chapters = flow.book().chapters;
  const most = Math.max(...chapters.map((_, c) => points(c).length));
  const rest = most - points(props.chapter).length;
  const [size, gap] = [t.space[8], t.optical.limit];
  return (
    <View
      testID={"strip-" + props.chapter}
      accessible={false}
      class="flex-row"
      style={{ gap: t.space[8], maxWidth: most * (size + gap) + chapters.length * t.space[8], pointerEvents: "none" }}
    >
      {chapters[props.chapter].sections.map((section) => {
        const own = section.steps.filter((s): s is Point => s.kind === "point");
        return (
          <View class="flex-row" style={{ gap, flexGrow: own.length, flexShrink: 1, flexBasis: 0 }}>
            {own.map((point) => {
              const mark = () => flow.mark(point.id);
              const missed = () => mark() === "missed" || mark() === "reread";
              return (
                <View
                  style={{
                    flexGrow: 1,
                    flexShrink: 1,
                    flexBasis: 0,
                    height: size,
                    borderRadius: t.optical.limit,
                    backgroundColor: mark() === "known" ? ink("action") : missed() ? "transparent" : ink("pressed"),
                    boxShadow: missed() ? "inset 0 0 0 " + t.optical.step + "px " + ink("action") : undefined,
                  }}
                />
              );
            })}
          </View>
        );
      })}
      <If when={rest > 0}>
        <View style={{ flexGrow: rest, flexShrink: 1, flexBasis: 0 }} />
      </If>
    </View>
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
    !point.lesson && mark() === "missed" ? "样张没写讲义" : flow.own().said[point.id] === "reread" ? "看过了" : "";
  const hovered = signal(false);
  const { down, on, sink } = pressing(() => t.pilot.block.sink);
  const focused = signal(false);
  const rest = () => fill(mark());
  return (
    <Button
      testID={"learn-" + point.id}
      accessibilityLabel={[point.title, spoken[mark()], note()].filter(Boolean).join("，")}
      onPress={props.onPress}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      {...on}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      style={{ width: third(), paddingRight: t.space[8], gap: t.space[8] }}
    >
      <Turn {...(props.turn ?? { index: 0, count: 1, still: true })} alone>
      <View
        class="items-center justify-center"
        style={{
          ...face(node),
          backgroundColor: down() ? mix(rest(), tint("pressed")) : hovered() ? mix(rest(), tint("hover")) : rest(),
          boxShadow: focused() && inputModality() === "keyboard" ? ring(edge(mark(), down())) : edge(mark(), down()),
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
    </Button>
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
