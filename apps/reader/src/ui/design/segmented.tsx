// A few settings side by side, one of which holds. The white thumb goes to the one pressed.
import { Text } from "nsh";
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
  const { Thumb, measure } = slidingThumb(() => props.value);
  const on = (index: number) => props.value === index;
  return (
    <RadioGroup
      class="flex-row flex-wrap items-center self-start"
      axis="horizontal"
      accessibilityLabel={props.label}
      style={{ gap: t.gap.label, backgroundColor: tint("well"), borderRadius: t.radius.control, borderCurve: "continuous" }}
    >
      <Thumb inset={t.optical.limit} />
      {props.labels.map((label, index) => (
        <Radio
          onLayout={measure(index)}
          testID={props.id + "-" + index}
          checked={on(index)}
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
      ))}
    </RadioGroup>
  );
}
