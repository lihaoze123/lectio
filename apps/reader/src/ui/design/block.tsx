// A block: something that can move. It is seen from the front, and a strip under
// its face says how thick it is. What stands still stays flat.
import { Text, View, colorScheme, type AnimatedNode, type JSX } from "nsh";
import { ink, t, tint, tool } from "./theme";

export type Hue = keyof typeof t.pilot.block.light;
const hues = [1, 2, 3, 4, 5] as const;
/** One color each, the same one wherever these stand. More than five would look alike. With `asCame` a newcomer changes no other. */
export function coloring(all: readonly string[], asCame = false): (id: string) => Hue {
  const each = [...new Set(all)];
  if (!asCame) each.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return (id) => (each.length > hues.length ? "plain" : (hues[each.indexOf(id)] ?? "plain"));
}
export const blockHeight = (size: number) => size + t.pilot.block.edge;

/** Where a block can stand. */
export function Slot(props: { size: number }) {
  return (
    <View
      accessible={false}
      style={{ width: props.size, height: blockHeight(props.size), borderRadius: t.radius.panel, borderCurve: "continuous", backgroundColor: tint("well") }}
    />
  );
}

export function Block(props: {
  text: string;
  size: number;
  hue?: Hue;
  /** Takes the place of its color, for a verdict. */
  face?: string;
  edge?: string;
  /** Drawn around the face, for what is picked or judged. */
  line?: string;
  /** How far the face is pushed in. */
  sink?: AnimatedNode | number;
  /** 1 when it has to go and no longer counts. */
  faded?: AnimatedNode | number;
  children?: JSX.Element;
}) {
  const color = () => t.pilot.block[colorScheme()][props.hue ?? "plain"];
  const edge = () => props.edge ?? color().edge;
  const shape = () => ({ position: "absolute" as const, left: 0, width: props.size, borderRadius: t.radius.panel, borderCurve: "continuous" as const });
  const gone = () => t.pilot.block[colorScheme()].plain;
  return (
    <View accessible={false} style={{ width: props.size, height: blockHeight(props.size) }}>
      <View style={{ ...shape(), top: t.pilot.block.edge, height: props.size, backgroundColor: edge() }} />
      <View
        class="items-center justify-center"
        style={{
          ...shape(),
          top: 0,
          height: props.size,
          backgroundColor: props.face ?? color().face,
          boxShadow: "inset 0 0 0 " + (props.line ? t.component.focus.width : t.optical.step) + "px " + (props.line ?? edge()),
          transform: [{ translateY: props.sink ?? 0 }],
        }}
      >
        <If when={props.faded !== undefined}>
          <View style={{ ...shape(), top: 0, height: props.size, backgroundColor: gone().edge, opacity: props.faded ?? 0 }} />
        </If>
        <Text style={{ ...tool.prompt, fontWeight: t.weight.strong, fontVariant: "tabular-nums", color: props.face ? ink("title") : color().ink }}>{props.text}</Text>
        {props.children}
      </View>
    </View>
  );
}
