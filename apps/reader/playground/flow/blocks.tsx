// A point of the book as the map draws it, small enough to stand among others.
// Blue with a check is known, a ring to come back to is not, gray was never asked.
import { Text, View, createAnimatedValue, inputModality, signal, type JSX } from "nsh";
import { Button } from "nsh/base";
import { press, teaching, wave } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { compact, ink, over, reduced, ring, t, tint, tool } from "../../src/ui/design/theme";
import type { Flow, Mark } from "./course";
import type { Point } from "./outline";
import { Caption } from "./parts";

const node = t.hit.touch + t.space[8];
const glyph: Record<Mark, SymbolName> = { known: "check", missed: "reset", new: "book" };
const spoken: Record<Mark, string> = { known: "会", missed: "还不会", new: "没做过" };
const edge = (travel = 0) => "inset 0 -" + (t.component.primary.edge - travel) + "px 0 " + tint("divider");
const face = (size: number) => ({
  width: size,
  height: size,
  borderRadius: size < node ? t.radius.control : t.pilot.stage.compactCorner,
  borderCurve: "continuous" as const,
});

// Laid over what was there before, one after the other in reading order.
export function Turn(props: { index: number; count: number; still?: boolean; children: JSX.Element }) {
  const shown = createAnimatedValue(props.still || reduced() ? 1 : 0);
  if (!props.still && !reduced()) void shown.timing(1, teaching(wave(props.index, props.count)));
  return (
    <View class="absolute left-0 top-0" style={{ opacity: shown, transform: [{ scale: shown }] }}>
      {props.children}
    </View>
  );
}

export function Block(props: { mark: Mark; size?: number; children?: JSX.Element }) {
  return (
    <View
      class="items-center justify-center"
      style={{
        ...face(props.size ?? node),
        backgroundColor: ink(props.mark === "known" ? "selected" : "experiment"),
        boxShadow: edge(),
      }}
    >
      <SymbolIcon name={glyph[props.mark]} active={props.mark !== "new"} />
    </View>
  );
}

// A chapter at a glance: where the reader has been, and where the holes are.
// The gaps between sections are wider, so its shape can be recognized.
export function Strip(props: { flow: Flow; chapter: number }) {
  const { flow } = props;
  const size = t.space[8];
  return (
    <View accessible={false} class="flex-row flex-wrap" style={{ columnGap: t.space[8], rowGap: t.space[4], pointerEvents: "none" }}>
      {flow.book().chapters[props.chapter].sections.map((section) => (
        <View class="flex-row" style={{ gap: t.space[4] }}>
          {section.steps
            .filter((s): s is Point => s.kind === "point")
            .map((point) => {
              const mark = () => flow.mark(point.id);
              return (
                <View
                  style={{
                    width: size,
                    height: size,
                    borderRadius: t.optical.limit,
                    backgroundColor: mark() === "known" ? ink("action") : mark() === "missed" ? "transparent" : ink("pressed"),
                    boxShadow: mark() === "missed" ? "inset 0 0 0 " + t.optical.limit + "px " + ink("action") : undefined,
                  }}
                />
              );
            })}
        </View>
      ))}
    </View>
  );
}

export const third = () => (compact() ? "33.33%" : t.space[32] * 4);

// The block with its name, to be pressed. As on the map, only the block answers.
export function Tile(props: { flow: Flow; point: Point; onPress: () => void }) {
  const { flow, point } = props;
  const mark = () => flow.mark(point.id);
  const note = () =>
    !point.lesson && mark() === "missed" ? "样张没写讲义" : flow.own().said[point.id] === "reread" ? "看过了" : "";
  const hovered = signal(false);
  const down = signal(false);
  const focused = signal(false);
  const rest = () => (mark() === "known" ? "selected" : "experiment");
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
      <View>
        <Text style={{ ...t.type.nav, color: ink(mark() === "new" ? "body" : "title") }}>{point.title}</Text>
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

// Named, but not to be pressed: what a review is about to ask.
export function Named(props: { mark: Mark; title: string }) {
  return (
    <View class="flex-row items-center" style={{ gap: t.space[12] }}>
      <View style={{ ...face(t.hit.touch), backgroundColor: tint("tile"), boxShadow: edge() }} class="items-center justify-center">
        <SymbolIcon name={props.mark === "missed" ? "reset" : "book"} active />
      </View>
      <Text style={{ ...tool.content, color: ink("title"), flexShrink: 1 }}>{props.title}</Text>
    </View>
  );
}
