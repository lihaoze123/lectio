// What stands apart from the text. Filled for material to look at closely,
// framed for a worked example, which is text with a beginning and an end. Its text starts on the same
// line as the paragraphs, on a phone it runs to both edges of the screen.
import { View, type JSX } from "nsh";
import { compact, ink, t, tint } from "../../src/ui/design/theme";
import { Bleed, inner } from "../flow/figures";

export function Plate(props: { id: string; framed?: boolean; selectable?: boolean; children: JSX.Element }) {
  const line = () => (props.framed ? t.optical.step : 0);
  return (
    <Bleed>
      <View
        testID={props.id}
        selectable={props.selectable}
        style={{
          paddingVertical: props.framed && !compact() ? t.pilot.stage.inset : t.space[16],
          paddingHorizontal: inner() - (compact() ? 0 : line()),
          borderTopWidth: line(),
          borderBottomWidth: line(),
          borderLeftWidth: compact() ? 0 : line(),
          borderRightWidth: compact() ? 0 : line(),
          borderColor: tint("divider"),
          borderRadius: compact() ? 0 : t.radius.panel,
          borderCurve: "continuous",
          backgroundColor: props.framed ? "transparent" : ink("sidebar"),
        }}
      >
        {props.children}
      </View>
    </Bleed>
  );
}
