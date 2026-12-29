// Something to agree to, on a line of its own.
import { Text, View } from "nsh";
import { Checkbox } from "nsh/base";
import { respond } from "./motion";
import { SymbolIcon } from "./symbols";
import { outline } from "./tap";
import { ink, ring, t, tool } from "./theme";

export function Check(props: { id: string; label: string; on: boolean; change: (on: boolean) => void }) {
  return (
    <Checkbox
      testID={props.id}
      accessibilityLabel={props.label}
      checked={props.on}
      onChange={(e) => props.change(e.checked)}
      class="flex-row items-center"
      style={{
        minHeight: t.hit.touch,
        // The box stands on the line of the words above, its wash around it.
        marginHorizontal: -t.space[8],
        paddingHorizontal: t.space[8],
        gap: t.space[12],
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
      indicator={
        <View
          class="items-center justify-center"
          style={{
            width: t.component.icon.size,
            height: t.component.icon.size,
            borderRadius: t.radius.small,
            borderCurve: "continuous",
            backgroundColor: props.on ? ink("action") : "transparent",
            boxShadow: outline(ink(props.on ? "action" : "outline")),
            transitionProperty: "background-color, box-shadow",
            transitionDuration: respond(),
          }}
        >
          <If when={props.on}>
            <SymbolIcon on name="check" size={t.component.icon.inline} />
          </If>
        </View>
      }
    >
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
    </Checkbox>
  );
}
