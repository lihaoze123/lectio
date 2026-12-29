// A number to set by dragging. The groove is as wide as the place it is given.
import { inputModality, signal } from "nsh";
import { Slider, type SliderRef } from "nsh/base";
import { depth, ink, ring, t, tint } from "./theme";

export type { SliderRef };
export const rangeThumb = t.space[24];

export function Range(props: {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  change: (value: number) => void;
  /** Where its two ends stand, for a groove that has to line up with something above it. */
  inset?: number;
}) {
  const focused = signal(false);
  const edge = () => "0 0 0 " + t.optical.step + "px " + ink("outline") + ", " + depth("rest");
  return (
    <Slider
      testID={props.id}
      accessibilityLabel={props.label}
      min={props.min}
      max={props.max}
      step={props.step}
      value={props.value}
      onChange={(e) => {
        if (typeof e.value === "number") props.change(e.value);
      }}
      trackClass="w-full justify-center"
      trackStyle={{ height: t.hit.touch, paddingHorizontal: props.inset ?? rangeThumb / 2, cursor: "pointer" }}
      indicatorStyle={{ height: t.space[4], borderRadius: t.radius.small, backgroundColor: tint("divider") }}
      thumbStyle={{
        width: rangeThumb,
        height: rangeThumb,
        borderRadius: rangeThumb / 2,
        backgroundColor: tint("thumb"),
        // The thumb takes the focus, so the ring goes there.
        boxShadow: focused() && inputModality() === "keyboard" ? ring(edge()) : edge(),
        cursor: "grab",
      }}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      style={{ height: t.hit.touch, borderRadius: t.radius.control, borderCurve: "continuous" }}
    />
  );
}

/** Nothing to see: the keys and the screen reader's hold on something that draws and drags itself. */
export function KeyRange(props: {
  id: string;
  label: string;
  text: string;
  max: number;
  value: number;
  change: (value: number) => void;
  focus: (on: boolean) => void;
  sliderRef?: (ref: SliderRef) => void;
}) {
  return (
    <Slider
      class="absolute inset-0"
      ref={(ref) => props.sliderRef?.(ref)}
      testID={props.id}
      value={props.value}
      min={0}
      max={props.max}
      step={1}
      accessibilityLabel={props.label}
      accessibilityValue={{ text: props.text }}
      onChange={(e) => {
        if (typeof e.value === "number") props.change(e.value);
      }}
      onFocusIn={() => props.focus(true)}
      onFocusOut={() => props.focus(false)}
      trackStyle={{ height: t.hit.touch }}
      thumbStyle={{ width: rangeThumb, height: rangeThumb }}
    />
  );
}
