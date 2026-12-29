import { View } from "nsh";
import { ink, t } from "../../src/ui/design/theme";

/** What goes on under an edge thins out before it. */
export function Fade(props: { up?: boolean; inside?: boolean }) {
  const high = t.space[16];
  const [ground, none] = [ink("experiment"), ink("experiment") + "00"];
  return (
    <View
      accessible={false}
      class="absolute left-0 right-0"
      style={{
        height: high,
        pointerEvents: "none",
        ...(props.up ? (props.inside ? { bottom: 0 } : { top: -high }) : { top: 0 }),
        backgroundImage: "linear-gradient(" + (props.up ? "0deg" : "180deg") + ", " + ground + ", " + none + ")",
      }}
    />
  );
}
