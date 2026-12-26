import { Text, View, reduceMotion, token, type ViewRef } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { motion } from "./theme";

export function Choices(props: {
  prompt: string;
  labels: readonly string[];
  selected: number | null;
  disabled: boolean;
  choose: (index: number) => void;
  register: (node: ViewRef) => void;
}) {
  return (
    <RadioGroup
      axis="horizontal"
      accessibilityLabel={props.prompt}
      class="flex-row gap-3 mt-2 w-full"
      style={{ maxWidth: 320 }}
    >
      {props.labels.map((label, i) => (
        <Radio
          ref={(node) => {
            if (i === 0) props.register(node);
          }}
          testID={"choice-" + i}
          checked={props.selected === i}
          disabled={props.disabled}
          accessibilityLabel={label}
          onChange={(e) => {
            if (e.checked) props.choose(i);
          }}
          class="min-h-12 flex-1 flex-row gap-3 items-center px-4 rounded-lg border border-border hover:bg-muted active:bg-border checked:bg-accent checked:border-primary focus-visible:border-ring disabled:opacity-60 transition-colors"
          focusVisibleStyle={{ boxShadow: "0 0 0 2px " + token("ring") }}
          style={{ transitionDuration: reduceMotion() ? 0 : motion.fast }}
        >
          <View
            class="size-4 items-center justify-center rounded-full border"
            style={{
              borderColor: token(props.selected === i ? "primary" : "input"),
            }}
          >
            <If when={props.selected === i}>
              <View class="size-2 rounded-full bg-primary" />
            </If>
          </View>
          <Text class="text-foreground text-base">{label}</Text>
        </Radio>
      ))}
    </RadioGroup>
  );
}
