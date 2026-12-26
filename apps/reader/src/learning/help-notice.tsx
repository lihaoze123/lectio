import { signal, View } from "nsh";
import { Action } from "../ui/design/button";
import { Note } from "../ui/design/type";
import { t } from "../ui/design/theme";

export function HelpNotice(props: { text: string; full: () => string }) {
  const expanded = signal(false);
  if (props.full() === props.text) return <Note>{props.text}</Note>;
  return (
    <View class="items-start" style={{ gap: t.gap.label }}>
      <Note>{expanded() ? props.full() : props.text}</Note>
      <Action
        id="help-targets"
        variant="quiet"
        expanded={expanded()}
        label={expanded() ? "收起" : "查看全部受影响的练习"}
        onPress={() => expanded.update((v) => !v)}
      />
    </View>
  );
}
