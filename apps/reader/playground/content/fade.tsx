import { View, type ViewStyle } from "nsh";
import { ink, t } from "../../src/ui/design/theme";

/** What goes on under an edge thins out before it. `up` stands on what it belongs to, the others lie inside it. */
export function Fade(props: { side: "top" | "bottom" | "up" }) {
  const size = t.space[16];
  const place: Record<typeof props.side, [ViewStyle, string]> = {
    top: [{ top: 0, left: 0, right: 0, height: size }, "180deg"],
    bottom: [{ bottom: 0, left: 0, right: 0, height: size }, "0deg"],
    up: [{ top: -size, left: 0, right: 0, height: size }, "0deg"],
  };
  return (
    <View
      accessible={false}
      style={{
        position: "absolute",
        pointerEvents: "none",
        ...place[props.side][0],
        backgroundImage: "linear-gradient(" + place[props.side][1] + ", " + ink("experiment") + ", " + ink("experiment") + "00)",
      }}
    />
  );
}
