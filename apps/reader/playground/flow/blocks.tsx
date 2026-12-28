// A point of the book as the map draws it, small enough to stand among others.
// Blue with a check is known, a ring to come back to is not, gray was never asked.
// Read again since, it turns blue, and still waits for its check.
import { Text, View, createAnimatedValue, inputModality, signal, type JSX } from "nsh";
import { Button } from "nsh/base";
import { press, teaching, wave } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { compact, ink, over, reduced, ring, t, tint, tool } from "../../src/ui/design/theme";
import { sentence } from "../../src/ui/design/type";
import type { Flow, Mark } from "./course";
import type { Point } from "./outline";
import { Caption } from "./parts";

const node = t.hit.touch + t.space[8];
const glyph: Record<Mark, SymbolName> = { known: "check", missed: "reset", reread: "book", new: "book" };
const fill = (mark: Mark) => (mark === "known" || mark === "reread" ? "selected" : "experiment");
const spoken: Record<Mark, string> = { known: "会", missed: "还不会", reread: "还不会", new: "没做过" };
const edge = (travel = 0) => "inset 0 -" + (t.component.primary.edge - travel) + "px 0 " + tint("divider");
const face = (size: number) => ({
  width: size,
  height: size,
  borderRadius: size < node ? t.radius.control : t.pilot.stage.compactCorner,
  borderCurve: "continuous" as const,
});

// Laid over what was there before, one after the other in reading order.
export function Turn(props: { index: number; count: number; still?: boolean; alone?: boolean; children: JSX.Element }) {
  const shown = createAnimatedValue(props.still || reduced() ? 1 : 0);
  if (!props.still && !reduced()) void shown.timing(1, teaching(wave(props.index, props.count)));
  return (
    <View class={props.alone ? undefined : "absolute left-0 top-0"} style={{ opacity: shown, transform: [{ scale: shown }] }}>
      {props.children}
    </View>
  );
}

// `raised` lies on a tray of its own gray.
export function Block(props: { mark: Mark; size?: number; raised?: boolean }) {
  return (
    <View
      class="items-center justify-center"
      style={{
        ...face(props.size ?? node),
        backgroundColor: props.raised && fill(props.mark) === "experiment" ? tint("tile") : ink(fill(props.mark)),
        boxShadow: edge(),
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
  const down = signal(false);
  const focused = signal(false);
  const rest = () => fill(mark());
  const travel = () => (down() && !reduced() ? t.component.primary.travel : 0);
  return (
    <Button
      testID={"learn-" + point.id}
      accessibilityLabel={[point.title, spoken[mark()], note()].filter(Boolean).join("，")}
      onPress={props.onPress}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPressDown={() => down.set(true)}
      onPressUp={() => down.set(false)}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      style={{ width: third(), paddingRight: t.space[8], gap: t.space[8] }}
    >
      <Turn {...(props.turn ?? { index: 0, count: 1, still: true })} alone>
      <View
        class="items-center justify-center"
        style={{
          ...face(node),
          backgroundColor: down() ? over(rest(), "pressed") : hovered() ? over(rest(), "hover") : ink(rest()),
          boxShadow: focused() && inputModality() === "keyboard" ? ring(edge(travel())) : edge(travel()),
          transform: [{ translateY: travel() }],
          transitionProperty: "background-color, box-shadow, transform",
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
export function Named(props: { mark: Mark; title: string; small?: boolean }) {
  const size = props.small ? t.space[32] : t.hit.touch;
  return (
    <View class="flex-row items-center" style={{ gap: props.small ? t.space[8] : t.space[12] }}>
      <Block mark={props.mark} size={size} raised={!props.small} />
      <Text style={{ ...(props.small ? t.type.nav : tool.content), color: ink("title"), flexShrink: 1 }}>{sentence(props.title)}</Text>
    </View>
  );
}
