import { View, createAnimatedValue, effect, signal, untracked, type JSX } from "nsh";
import { reveal } from "./motion";
import { reduced } from "./theme";

// Text below makes room at once, so the line being read never slides. Only the
// new content fades. It keeps its room until it has faded out again.
export function Disclosure(props: { open: boolean; id?: string; children: JSX.Element }) {
  const opacity = createAnimatedValue(props.open ? 1 : 0);
  const mounted = signal(props.open);
  effect(() => {
    const open = props.open;
    untracked(() => {
      if (reduced()) {
        opacity.set(open ? 1 : 0);
        mounted.set(open);
        return;
      }
      if (!open && !mounted()) return;
      if (open) mounted.set(true);
      void opacity.timing(open ? 1 : 0, reveal(open)).then(({ finished }) => {
        if (finished && !props.open) mounted.set(false);
      });
    });
  });
  return (
    <If when={mounted()}>
      <View
        testID={props.id}
        accessibilityElementsHidden={!props.open}
        style={{ opacity, pointerEvents: props.open ? "auto" : "none" }}
      >
        {props.children}
      </View>
    </If>
  );
}
