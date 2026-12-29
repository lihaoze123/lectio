import { View, createAnimatedValue, effect, signal } from "nsh";
import { glide, leap } from "./motion";
import { depth, ink, reduced, t, tint } from "./theme";

type Bounds = { x: number; y: number; width: number; height: number };

// One white thumb slides behind a segmented control. The options report their
// own bounds, so the control keeps its layout and its hit areas.
export function slidingThumb(active: () => number) {
  const bounds = signal<Record<number, Bounds>>({});
  const measure = (index: number) => (e: { bounds: { origin: { x: number; y: number }; size: { width: number; height: number } } }) => {
    const { origin, size } = e.bounds;
    const next = { x: origin.x, y: origin.y, width: size.width, height: size.height };
    const old = bounds()[index];
    if (old && old.x === next.x && old.y === next.y && old.width === next.width && old.height === next.height) return;
    bounds.set({ ...bounds(), [index]: next });
  };
  // `lit` is the blue ground of where one is, which leaps. The white one only slides.
  function Thumb(props: { inset?: number; lit?: boolean; corner?: number }) {
    const go = props.lit ? leap : glide;
    const inset = props.inset ?? 0;
    const [x, y] = [createAnimatedValue(), createAnimatedValue()];
    let shown: number | undefined;
    effect(() => {
      const box = bounds()[active()];
      if (!box) return;
      // A resize goes straight to place. Only a new choice travels.
      if (shown === undefined || shown === active() || reduced()) {
        x.set(box.x);
        y.set(box.y);
      } else {
        go(x, box.x);
        go(y, box.y);
      }
      shown = active();
    });
    const box = () => bounds()[active()];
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
            height: Math.max(0, (box()?.height ?? 0) - 2 * inset),
            transform: [{ translateX: x }, { translateY: y }],
            borderRadius: props.corner ?? Math.max(0, t.radius.control - inset),
            borderCurve: "continuous",
            backgroundColor: props.lit ? ink("selected") : tint("thumb"),
            boxShadow: props.lit ? undefined : depth("rest"),
          }}
        />
      </If>
    );
  }
  return { Thumb, measure };
}
