import { View, colorScheme, createAnimatedValue, effect, signal } from "nsh";
import { glide } from "./motion";
import { reduced, t, tint } from "./theme";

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
  function Thumb(props: { inset?: number }) {
    const inset = props.inset ?? 0;
    const x = createAnimatedValue();
    let shown: number | undefined;
    effect(() => {
      const box = bounds()[active()];
      if (!box) return;
      // A resize goes straight to place. Only a new choice travels.
      if (shown === undefined || shown === active() || reduced()) x.set(box.x);
      else glide(x, box.x);
      shown = active();
    });
    const box = () => bounds()[active()];
    return (
      <If when={!!box()}>
        <View
          accessible={false}
          class="absolute"
          style={{
            pointerEvents: "none",
            left: inset,
            top: (box()?.y ?? 0) + inset,
            width: Math.max(0, (box()?.width ?? 0) - 2 * inset),
            height: Math.max(0, (box()?.height ?? 0) - 2 * inset),
            transform: [{ translateX: x }],
            borderRadius: t.radius.control - inset / 2,
            borderCurve: "continuous",
            backgroundColor: tint("thumb"),
            boxShadow: t.pilot.shadow[colorScheme()].rest,
          }}
        />
      </If>
    );
  }
  return { Thumb, measure };
}
