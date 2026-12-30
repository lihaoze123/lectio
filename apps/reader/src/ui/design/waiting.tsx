// What stands where something is still coming, or where there is nothing.
import { Text, View, type JSX } from "nsh";
import { waiting } from "./motion";
import { ink, t, tool, type } from "./theme";
import { tr } from "../words";

/** In the place of what is coming. Says nothing at first. */
export function Coming(props: { id?: string; label?: string }) {
  const { told, start } = waiting();
  start();
  return (
    <View testID={props.id} accessibilityLiveRegion="polite">
      <If when={told()}>
        <Text style={{ ...tool.content, color: ink("secondary") }}>{props.label ?? tr("design.opening")}</Text>
      </If>
    </View>
  );
}

/**
 * Nothing here: why, in one sentence, and the one thing to do about it. Without `children`
 * the way on already stands beside it, such as the search box.
 */
export function Empty(props: { id?: string; title?: string; says: string; children?: JSX.Element }) {
  return (
    <View testID={props.id} accessibilityLiveRegion="polite" class="items-start" style={{ gap: t.space[24] }}>
      <View style={{ gap: t.space[8] }}>
        <If when={!!props.title}>
          <Text role="header" style={{ ...type().title, color: ink("title") }}>{props.title}</Text>
        </If>
        <Text style={{ ...tool.content, color: ink("body") }}>{props.says}</Text>
      </View>
      {props.children}
    </View>
  );
}
