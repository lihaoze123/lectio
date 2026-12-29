// A few settings side by side, one of which holds. The white thumb goes to the one pressed,
// or is slid along and chooses where it is let go.
import { Text, View } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { hit, ink, ring, t, tint } from "./theme";
import { slidingThumb } from "./thumb";

export function Segmented(props: {
  id: string;
  label: string;
  labels: readonly string[];
  value: number;
  choose: (index: number) => void;
}) {
  const { Thumb, over, track, stop } = slidingThumb(() => props.value, (i) => props.choose(i));
  const on = (index: number) => over() === index;
  return (
    <View {...track} class="self-start" style={{ maxWidth: "100%" }}>
    <RadioGroup
      class="flex-row flex-wrap items-center"
      axis="horizontal"
      accessibilityLabel={props.label}
      style={{ gap: t.gap.label, backgroundColor: tint("well"), borderRadius: t.radius.control, borderCurve: "continuous" }}
    >
      <Thumb inset={t.optical.limit} />
      {props.labels.map((label, index) => (
        <View {...stop(index)}>
        <Radio
          testID={props.id + "-" + index}
          checked={props.value === index}
          accessibilityLabel={label}
          onChange={(e) => {
            if (e.checked) props.choose(index);
          }}
          class="items-center justify-center"
          style={{
            minHeight: hit(t.component.button.height),
            minWidth: t.hit.touch,
            paddingHorizontal: t.space[12],
            paddingVertical: t.space[4],
            borderCurve: "continuous",
            borderRadius: t.radius.control,
          }}
          hoverStyle={{ backgroundColor: on(index) ? "transparent" : ink("hover") }}
          activeStyle={{ backgroundColor: ink("pressed") }}
          focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
        >
          <Text style={{ ...t.type.control, color: ink(on(index) ? "title" : "body") }}>{label}</Text>
        </Radio>
        </View>
      ))}
    </RadioGroup>
    </View>
  );
}
