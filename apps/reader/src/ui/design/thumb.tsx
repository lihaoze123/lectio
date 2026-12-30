import { PanResponder, View, batch, createAnimatedValue, effect, signal, untracked, type GestureResponderEvent } from "nsh";
import { stepped } from "./feel";
import { glide } from "./motion";
import { depth, ink, reduced, t, tint } from "./theme";

type Bounds = { x: number; y: number; width: number; height: number };

// One thumb slides behind a row or a column of choices. They report their own
// bounds, so the control keeps its layout and its hit areas.
// With `choose` a finger can also take hold of it: the thumb follows, `over` is the choice
// it lies on, and only letting go chooses. Away from the row nothing is chosen.
export function slidingThumb(active: () => number, choose?: (index: number) => void, locked: () => boolean = () => false) {
  const bounds = signal<Record<number, Bounds>>({});
  const measure = (index: number) => (e: { bounds: { origin: { x: number; y: number }; size: { width: number; height: number } } }) => {
    const { origin, size } = e.bounds;
    const next = { x: origin.x, y: origin.y, width: size.width, height: size.height };
    const old = bounds()[index];
    if (old && old.x === next.x && old.y === next.y && old.width === next.width && old.height === next.height) return;
    bounds.set({ ...bounds(), [index]: next });
  };
  const held = signal<Bounds | undefined>(undefined);
  const aim = signal<number | undefined>(undefined);
  const over = () => aim() ?? active();
  // Where the finger went down, and what to add to its place on the page. The way a
  // gesture reports starts only when it is taken for one, a little later.
  let origin: { x: number; y: number } | undefined;
  let shift = { x: 0, y: 0 };
  let grip = 0;
  const row = () => Object.values(bounds());
  // Broken over several lines there is no one way to slide.
  const way = () => {
    const [first, ...rest] = row();
    if (!choose || !rest.length || locked()) return undefined;
    return rest.every((b) => b.y === first.y) ? ("x" as const) : rest.every((b) => b.x === first.x) ? ("y" as const) : undefined;
  };
  const span = (b: Bounds, axis: "x" | "y") => (axis === "x" ? b.width : b.height);
  const middle = (b: Bounds, axis: "x" | "y") => b[axis] + span(b, axis) / 2;
  function follow(x: number, y: number) {
    const axis = way();
    if (!axis || !origin) return;
    const boxes = row();
    const [along, across] = axis === "x" ? [x, y] : [y, x];
    const other = axis === "x" ? "y" : "x";
    const near = Math.min(...boxes.map((b) => b[other])) - t.space[24];
    const far = Math.max(...boxes.map((b) => b[other] + span(b, other))) + t.space[24];
    const before = over();
    batch(() => {
      if (across < near || across > far) {
        held.set(undefined);
        aim.set(undefined);
        return;
      }
      const stops = boxes.map((b) => middle(b, axis));
      const c = Math.max(stops[0], Math.min(stops[stops.length - 1], along - grip));
      const i = Math.max(0, Math.min(stops.length - 2, stops.filter((s) => s <= c).length - 1));
      const share = (c - stops[i]) / (stops[i + 1] - stops[i]);
      const mix = (key: keyof Bounds) => boxes[i][key] + (boxes[i + 1][key] - boxes[i][key]) * share;
      held.set({ x: mix("x"), y: mix("y"), width: mix("width"), height: mix("height") });
      aim.set(i + Math.round(share));
    });
    if (over() !== before) stepped();
  }
  const letGo = (chosen?: number) =>
    batch(() => {
      held.set(undefined);
      aim.set(undefined);
      if (chosen !== undefined && chosen !== active()) choose?.(chosen);
    });
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => {
      const axis = way();
      if (!axis || !origin) return false;
      const [along, across] = axis === "x" ? [g.dx, g.dy] : [g.dy, g.dx];
      return Math.abs(along) > t.space[4] && Math.abs(along) >= Math.abs(across);
    },
    onPanResponderGrant: (e) => {
      const axis = way();
      const box = bounds()[active()];
      if (!axis || !origin) return;
      // Taken by the thumb itself it keeps its place under the finger. Otherwise it comes to it.
      const off = box ? origin[axis] - middle(box, axis) : Infinity;
      grip = box && Math.abs(off) <= span(box, axis) / 2 ? off : 0;
      follow(e.pageX + shift.x, e.pageY + shift.y);
    },
    onPanResponderMove: (e) => follow(e.pageX + shift.x, e.pageY + shift.y),
    onPanResponderRelease: () => letGo(aim()),
    onPanResponderTerminate: () => letGo(),
    onPanResponderTerminationRequest: () => false,
  });
  /** On what holds the choices. */
  const track = choose ? { ...pan.panHandlers, onTouchStartCapture: () => { origin = undefined; } } : {};
  /** On each choice. */
  const stop = (index: number) => ({
    onLayout: measure(index),
    onTouchStart: (e: GestureResponderEvent) => {
      const box = bounds()[index];
      if (!box) return;
      origin = { x: box.x + e.locationX, y: box.y + e.locationY };
      shift = { x: origin.x - e.pageX, y: origin.y - e.pageY };
    },
  });
  // `lit` is the blue ground of where one is.
  // With a `height` it lies behind the top of a choice only, where its icon is.
  function Thumb(props: { inset?: number; lit?: boolean; corner?: number; height?: number }) {
    const inset = props.inset ?? 0;
    const [x, y] = [createAnimatedValue(), createAnimatedValue()];
    // What is left of the way to a finger that took hold somewhere else.
    const [restX, restY] = [createAnimatedValue(0), createAnimatedValue(0)];
    let shown: number | undefined;
    let was = false;
    effect(() => {
      const hand = held();
      if (hand) {
        const from = untracked(bounds)[untracked(active)];
        if (!was && from) {
          restX.set(from.x - hand.x);
          restY.set(from.y - hand.y);
          void glide(restX, 0);
          void glide(restY, 0);
        }
        was = true;
        x.set(hand.x);
        y.set(hand.y);
        return;
      }
      const box = bounds()[active()];
      if (!box) return;
      // A resize goes straight to place. Only a new choice travels.
      if (shown === undefined || (shown === active() && !was) || reduced()) {
        x.set(box.x);
        y.set(box.y);
      } else {
        void glide(x, box.x);
        void glide(y, box.y);
      }
      shown = active();
      was = false;
    });
    const box = () => held() ?? bounds()[active()];
    return (
      <If when={!!box()}>
        <View
          testID={props.lit ? "here" : undefined}
          accessible={false}
          class="absolute"
          style={{
            pointerEvents: "none",
            left: inset,
            top: inset,
            width: Math.max(0, (box()?.width ?? 0) - 2 * inset),
            height: props.height ?? Math.max(0, (box()?.height ?? 0) - 2 * inset),
            transform: [{ translateX: x }, { translateY: y }, { translateX: restX }, { translateY: restY }],
            borderRadius: props.corner ?? Math.max(0, t.radius.control - inset),
            borderCurve: "continuous",
            backgroundColor: props.lit ? ink("selected") : tint("thumb"),
            boxShadow: props.lit ? undefined : depth(held() ? "lift" : "rest"),
          }}
        />
      </If>
    );
  }
  return { Thumb, measure, over, track, stop };
}
