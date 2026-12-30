// A few settings to choose from, each with a picture of what it does or a line about it.
// The chosen one lies on gray and has a check. The arrow keys move among them.
import { Text, View, type JSX } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { SymbolIcon } from "./symbols";
import { hit, ink, ring, t, tint, tool } from "./theme";

export type Pick = { title: string; hint?: string; picture?: () => JSX.Element };

export function Picks(props: { id: string; label: string; items: Pick[]; value: number; choose: (index: number) => void; across?: boolean }) {
  return (
    <RadioGroup
      class={props.across ? "flex-row" : ""}
      axis={props.across ? "horizontal" : "vertical"}
      accessibilityLabel={props.label}
      style={{ gap: t.space[8] }}
    >
      {props.items.map((item, i) => {
        const on = () => props.value === i;
        return (
          <Radio
            testID={props.id + "-" + i}
            checked={on()}
            accessibilityLabel={[item.title, item.hint].filter(Boolean).join("，")}
            onChange={(e) => {
              if (e.checked) props.choose(i);
            }}
            class={props.across ? "flex-1" : "flex-row items-center"}
            style={{
              minHeight: hit(t.hit.touch),
              padding: props.across ? t.space[8] : t.space[12],
              paddingHorizontal: props.across ? t.space[8] : t.space[16],
              gap: t.space[8],
              borderRadius: t.radius.panel,
              borderCurve: "continuous",
              backgroundColor: on() ? tint("pressed") : "transparent",
            }}
            hoverStyle={{ backgroundColor: on() ? tint("pressed") : tint("hover") }}
            activeStyle={{ backgroundColor: tint("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            {item.picture?.()}
            <View class={props.across ? "flex-row items-center justify-center" : "flex-1 flex-row items-center"} style={{ gap: t.space[4], minHeight: t.space[24] }}>
              <View class={props.across ? "" : "flex-1"} style={{ flexShrink: 1 }}>
                <Text style={{ ...(props.across ? t.type.control : tool.content), color: ink("title"), textAlign: props.across ? "center" : "left" }}>{item.title}</Text>
                <If when={!!item.hint}>
                  <Text style={{ ...t.type.nav, color: ink("secondary") }}>{item.hint}</Text>
                </If>
              </View>
              <If when={on() && !props.across}>
                <SymbolIcon name="check" active />
              </If>
            </View>
          </Radio>
        );
      })}
    </RadioGroup>
  );
}
