import {
  PanResponder,
  Text,
  View,
  colorScheme,
  createAnimatedValue,
  effect,
  fontScale,
  keymap,
  signal,
  type JSX,
  type ViewRef,
  type ViewStyle,
} from "nsh";
import { Button } from "nsh/base";
import { Icon } from "../../src/ui/icons";
import { Action } from "../../src/ui/design/button";
import { Mark } from "../../src/ui/design/choice";
import { Heading, sentence } from "../../src/ui/design/type";
import { respond, glide, press, pressing, rejoice, settle, teach } from "../../src/ui/design/motion";
import type { Hue } from "../../src/ui/design/block";
import { compact, depth, digit, ink, mix, reduced, ring, type Shown, solid, stageCorner, stageInset, t, tint, tool } from "../../src/ui/design/theme";
import { Stage } from "../stage";

export type Box = { x: number; y: number; w: number; h: number };
export type Verdict = "right" | "wrong" | undefined;
export type Pigment = (typeof t.fifo.pages)[keyof typeof t.fifo.pages];
export const pigments: readonly Pigment[] = Object.values(t.fifo.pages);
export const pigmentInk = (p: Pigment) => (colorScheme() === "dark" ? p.darkInk : p.ink);
export const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
// Native text grows with the system setting, so computed boxes grow with it.
export const scaled = (n: number) => Math.ceil(n * Math.max(1, fontScale()));

// How tall a piece has to be for the longest of these. A full-width glyph is one em.
export const tall = (labels: readonly string[], room: number) => {
  const em = scaled(tool.content.fontSize);
  const wide = (text: string) => [...text].reduce((sum, c) => sum + (c < "\u2e80" ? 0.6 : 1), 0) * em;
  return Math.max(...labels.map((text) => Math.ceil(wide(text) / Math.max(em, room - em / 2)))) * scaled(tool.content.lineHeight) + t.space[16] + t.pilot.block.edge;
};

type PieceProps = {
  id: string;
  label: string;
  // Spoken after the label: where the piece is, and what a press will do.
  place: string;
  box: () => Box;
  width: () => number;
  held: () => boolean;
  locked: () => boolean;
  verdict?: () => Verdict;
  // When everything is right all of them jump, each in its turn, in ms.
  cheer?: () => boolean;
  turn?: () => number;
  // Only where the reader has to tell one from another.
  hue?: Hue;
  grip?: boolean;
  // A row moves sideways only, and leaves a vertical swipe to the page.
  sideways?: boolean;
  centered?: boolean;
  // Operators need the weight of the words beside them.
  glyph?: boolean;
  onPress: () => void;
  onLift?: () => void;
  onDrag: (x: number, y: number) => void;
  // False puts the piece back where the drag began.
  onDrop: (x: number, y: number, finished: boolean) => void;
  // Live only while the piece is held, wherever the focus went.
  keys?: Record<string, () => void>;
  nodeRef?: (node: ViewRef) => void;
  // State sheet only.
  show?: Shown;
};

// A block on the board. It follows the pointer one to one, and springs
// to whatever box the board gives it once it is let go.
export function Piece(props: PieceProps) {
  const start = props.box();
  const x = createAnimatedValue(start.x);
  const y = createAnimatedValue(start.y);
  const dragging = signal(false);
  let from = start;
  let last = start;
  let measured = props.width();
  let suppress = false;
  let button: ViewRef | undefined;
  let travelled = { x: 0, y: 0 };
  effect(() => {
    const box = props.box();
    const resized = measured !== props.width();
    measured = props.width();
    const moved = box.x !== last.x || box.y !== last.y;
    last = box;
    if (dragging()) return;
    if (resized || reduced()) {
      x.set(box.x);
      y.set(box.y);
    } else if (moved || suppress) {
      // Only the one just let go may overshoot. The others make room and stop.
      if (suppress) {
        void settle(x, box.x);
        void settle(y, box.y);
      } else {
        glide(x, box.x);
        glide(y, box.y);
      }
    }
    suppress = false;
  });
  effect(() => {
    if (!props.held() || !props.keys) return;
    return keymap.bind(props.keys, { when: "notEditing", overFocused: true });
  });
  const middle = (dx: number, dy: number) => [from.x + dx + from.w / 2, from.y + dy + from.h / 2] as const;
  const finish = (dx: number, dy: number, done: boolean) => {
    if (!dragging()) return;
    suppress = true;
    props.onDrop(...middle(dx, dy), done);
    dragging.set(false);
  };
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => 
      !props.locked() && Math.hypot(g.dx, g.dy) > t.space[4] && (!props.sideways || Math.abs(g.dx) >= Math.abs(g.dy)),
    onPanResponderGrant: () => {
      travelled = { x: 0, y: 0 };
      from = props.box();
      dragging.set(true);
      // Caught mid-flight, the block continues from where the eye sees it.
      void Promise.all([x.stop(), y.stop()]).then(([left, top]) => {
        if (!dragging()) return;
        from = { ...from, x: left.value, y: top.value };
        x.set(from.x + travelled.x);
        y.set(from.y + travelled.y);
      });
      props.onLift?.();
    },
    onPanResponderMove: (_, g) => {
      travelled = { x: g.dx, y: g.dy };
      x.set(from.x + g.dx);
      y.set(from.y + g.dy);
      props.onDrag(...middle(g.dx, g.dy));
    },
    onPanResponderRelease: (_, g) => finish(g.dx, g.dy, true),
    onPanResponderTerminate: (_, g) => finish(g.dx, g.dy, false),
    onPanResponderTerminationRequest: () => false,
  });
  const up = () => dragging() || props.held();
  const verdict = () => props.verdict?.();
  const won = () => verdict() === "right";
  const tap = pressing(() => (props.locked() ? 0 : t.pilot.block.sink));
  const jump = rejoice(
    () => won() && !!props.cheer?.(),
    props.centered ? t.pilot.block.hop : t.space[4],
    () => props.turn?.() ?? 0,
  );
  const color = () => solid(props.hue ?? "plain");
  const face = () => (won() && !props.hue ? ink("correctSurface") : color().face);
  const rim = () => (verdict() ? ink(won() ? "success" : "error") : props.held() ? ink("action") : undefined);
  const sunk = () => (tap.down() && !props.locked()) || props.show === "active";
  const sides = () =>
    (up() ? depth("lift") + ", " : "") +
    "inset 0 0 0 " + (props.held() && !verdict() ? t.component.focus.width : t.optical.step) + "px " + (rim() ?? color().edge) +
    ", inset 0 -" + (t.pilot.block.edge - (sunk() ? t.pilot.block.sink : 0)) + "px 0 " + (rim() ?? color().edge);
  const pressed = () => (props.locked() ? {} : { backgroundColor: mix(face(), tint("pressed")) });
  // In the hand it hangs a little to one side. A long one tilts less.
  const tilt = () => (dragging() && !reduced() ? Math.min(2, (Math.atan(t.pilot.tilt / props.box().w) * 180) / Math.PI) : 0);
  return (
    <View
      testID={props.id + "-place"}
      class="absolute"
      {...pan.panHandlers}
      style={{
        left: 0,
        top: 0,
        width: props.box().w,
        height: props.box().h,
        zIndex: up() ? 2 : 1,
        transform: [{ translateX: x }, { translateY: y }, { translateY: tap.sink }, { translateY: jump }],
      }}
    >
      <Button
        ref={(node) => {
          button = node;
          props.nodeRef?.(node);
        }}
        testID={props.id}
        accessibilityLabel={
          props.label + "，" + props.place + (verdict() ? (verdict() === "right" ? "，正确" : "，不对") : "")
        }
        selected={props.held()}
        disabled={props.locked()}
        {...tap.on}
        onPress={() => {
          props.onPress();
          // A pointer press leaves focus behind. A lifted piece needs the keys.
          if (props.held()) button?.focus();
        }}
        class="flex-row items-center w-full h-full"
        style={{
          cursor: props.locked() ? "default" : dragging() ? "grabbing" : "grab",
          gap: t.space[8],
          justifyContent: props.centered ? "center" : "flex-start",
          paddingHorizontal: props.centered ? t.space[4] : t.space[12],
          paddingBottom: t.pilot.block.edge,
          borderRadius: t.radius.control,
          borderCurve: "continuous",
          backgroundColor: face(),
          boxShadow: sides(),
          transform: [{ scale: up() && !reduced() ? 1 + t.pilot.lift / props.box().w : 1 }, { rotate: tilt() + "deg" }],
          transitionProperty: won() ? "transform, box-shadow, background-color" : "transform, box-shadow",
          transitionDuration: won() ? teach() : sunk() ? press(true) : respond(),
          transitionDelay: won() ? (props.turn?.() ?? 0) : 0,
          ...(props.show === "active" ? pressed() : props.show === "focus" ? { boxShadow: ring(sides()) } : {}),
        }}
        focusable={props.show ? false : undefined}
        activeStyle={pressed()}
        focusVisibleStyle={{ boxShadow: ring(sides()) }}
      >
        <Text
          style={{
            ...(props.centered && props.hue ? digit(props.box().w < t.fifo.width) : tool.content),
            ...(props.glyph ? { fontSize: t.pilot.type.regular.heading.fontSize } : {}),
                        fontVariant: "tabular-nums",
            flexGrow: props.centered ? 0 : 1,
            flexShrink: 1,
            color: props.hue ? color().ink : ink("title"),
          }}
        >
          {props.label}
        </Text>
        <If when={!!verdict() && !props.centered}>
          <View style={markPlace(props.box().w)}>
            <Mark id={props.id + "-mark"} chosen correct={verdict() === "right"} delay={props.turn?.()} />
          </View>
        </If>
        <If when={!!verdict() && props.centered && !!props.hue}>
          <View
            class="absolute"
            style={{ top: 0, right: 0, width: t.component.icon.size, height: t.component.icon.size }}
          >
            <Mark id={props.id + "-mark"} chosen correct={verdict() === "right"} delay={props.turn?.()} />
          </View>
        </If>
        <If when={props.grip && !verdict()}>
          <Grip />
        </If>
      </Button>
    </View>
  );
}

/** Where the verdict stands on a slip. On a narrow one it goes to the corner where
 *  the last line ends, so that the words stay as they were. */
export const markPlace = (width: number): ViewStyle => ({
  width: t.component.icon.size,
  height: t.component.icon.size,
  ...(width < t.space[48] * 2 + t.space[16] ? { position: "absolute", bottom: t.space[4], right: t.space[4] } : {}),
});

// Six dots say the row can be picked up.
function Grip() {
  return (
    <View accessible={false} class="flex-row" style={{ gap: t.space[4], pointerEvents: "none" }}>
      {[0, 1].map(() => (
        <View style={{ gap: t.space[4] }}>
          {[0, 1, 2].map(() => (
            <View
              class="rounded-full"
              style={{ width: t.optical.limit, height: t.optical.limit, backgroundColor: ink("outline") }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function useTask() {
  const checked = signal(false);
  return { checked };
}

type TrayProps = {
  id: string;
  // Left out where the page itself asks.
  task?: string;
  // Left out where nothing is checked: then there is no last row either.
  status?: string;
  ready?: boolean;
  checked?: boolean;
  passed?: boolean;
  onCheck?: () => void;
  onRetry?: () => void;
  // Work without a right answer names its own two actions.
  labels?: readonly [string, string];
  // Turning a page is not a check, so it carries no tick.
  icons?: readonly ["check" | "next" | "reset", "check" | "next" | "reset"];
  // Only what the reader has moved can be put back.
  onClear?: () => void;
  dirty?: boolean;
  children: (width: () => number) => JSX.Element;
};
// The board every primitive is laid on: one sentence of task, the thing to
// handle, and one place for the result and the action.
export function Bench(props: TrayProps & { title: string; task: string }) {
  return (
    <View style={{ gap: t.gap.block }}>
      <Heading title={props.title} label="交互原语" id="primitive-title" />
      <Tray {...props} />
    </View>
  );
}
export function Tray(props: TrayProps) {
  const width = signal(0);
  const inset = () => stageInset(width());
  const inner = () => Math.max(0, width() - 2 * inset());
  return (
      <Stage>
        <View
          testID={props.id}
          selectable={false}
          onLayout={(e) => width.set(e.bounds.size.width)}
          style={{
            gap: t.gap.paragraph,
            padding: inset(),
            borderRadius: stageCorner(width()),
            borderCurve: "continuous",
            backgroundColor: ink("experiment"),
          }}
        >
          <If when={props.task !== undefined}>
            <Text
              testID={props.id + "-task"}
              style={{ ...tool.prompt, color: ink("title") }}
            >
              {sentence(props.task ?? "")}
            </Text>
          </If>
          <If when={inner() > 0}>{props.children(inner)}</If>
          <If when={props.status !== undefined}>
          <View
            class="flex-row items-center justify-between"
            style={{ gap: t.gap.inline, minHeight: t.component.primary.height }}
          >
            <Text
              testID={props.id + "-status"}
              accessibilityLiveRegion="polite"
              style={{
                ...t.type.nav,
                flexShrink: 1,
                color: ink(props.checked ? (props.passed ? "success" : "title") : "secondary"),
              }}
            >
              {props.status}
            </Text>
            <View class="flex-row items-center" style={{ gap: t.gap.label }}>
              <If when={props.dirty && !props.checked && !!props.onClear}>
                <Action
                  id={props.id + "-clear"}
                  label="从头开始"
                  icon="reset"
                  iconOnly
                  onPress={() => props.onClear?.()}
                />
              </If>
              <If when={!!props.onCheck}>
                <Action
                  id={props.id + "-check"}
                  swapLabel
                  size="large"
                  variant={props.checked ? "quiet" : "primary"}
                  icon={(props.icons ?? ["check", "reset"])[props.checked ? 1 : 0]}
                  label={(props.labels ?? ["检查答案", "再试一次"])[props.checked ? 1 : 0]}
                  disabled={!props.ready && !props.checked}
                  onPress={() => (props.checked ? props.onRetry?.() : props.onCheck?.())}
                />
              </If>
            </View>
          </View>
          </If>
        </View>
      </Stage>
  );
}

// Glyph kept beside the static text of a wrong answer, never color alone.
export function Correction(props: { children: string }) {
  return (
    <View class="flex-row items-center" style={{ gap: t.gap.label }}>
      <Icon name="next" size={t.component.icon.inline} ink="muted-foreground" />
      <Text style={{ ...t.type.nav, color: ink("body"), flexShrink: 1 }}>{props.children}</Text>
    </View>
  );
}
