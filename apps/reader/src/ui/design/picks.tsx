// A few settings to choose from, each a card with a picture of what it does. It shows a
// side as all that can be pressed, and the chosen one has the blue edge of an answer.
import { Text, View, type JSX } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { press, pressing } from "./motion";
import { SymbolIcon } from "./symbols";
import { outline, side, dip } from "./tap";
import { hit, ink, over, ring, solid, t, tint, tool } from "./theme";

export type Pick = { title: string; picture?: () => JSX.Element };

function Card(props: { id: string; item: Pick; on: boolean; across?: boolean; choose: () => void }) {
  const tap = pressing(() => dip("card"));
  const color = () => (props.on ? ink("action") : solid("plain").edge);
  const edge = () => outline(color(), props.on ? t.component.focus.width : t.optical.step) + ", " + side("card", color(), tap.down());
  return (
    <Radio
      testID={props.id}
      checked={props.on}
      accessibilityLabel={props.item.title}
      {...tap.on}
      onChange={(e) => {
        if (e.checked) props.choose();
      }}
      class={props.across ? "flex-1" : "flex-row items-center"}
      style={{
        minHeight: hit(t.space[48]) + t.space[8],
        padding: props.across ? t.space[8] : t.space[12],
        paddingHorizontal: props.across ? t.space[8] : t.space[16],
        gap: t.space[8],
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: tint("tile"),
        boxShadow: edge(),
        transform: [{ translateY: tap.sink }],
        transitionProperty: "background-color, box-shadow",
        transitionDuration: press(tap.down()),
      }}
      hoverStyle={{ backgroundColor: over("tile", "hover") }}
      activeStyle={{ backgroundColor: over("tile", "pressed") }}
      focusVisibleStyle={{ boxShadow: ring(edge()) }}
    >
      {props.item.picture?.()}
      <Text
        class={props.across ? "" : "flex-1"}
        style={{ ...(props.across ? t.type.control : tool.content), color: ink(props.on ? "onSelected" : "title"), textAlign: props.across ? "center" : "left", paddingVertical: t.space[4] }}
      >
        {props.item.title}
      </Text>
      <If when={!props.across}>
        <View style={{ width: t.component.icon.size, opacity: props.on ? 1 : 0 }}>
          <SymbolIcon name="check" active />
        </View>
      </If>
    </Radio>
  );
}

export function Picks(props: { id: string; label: string; items: Pick[]; value: number; choose: (index: number) => void; across?: boolean }) {
  return (
    <RadioGroup
      class={props.across ? "flex-row" : ""}
      axis={props.across ? "horizontal" : "vertical"}
      accessibilityLabel={props.label}
      style={{ gap: t.space[12] }}
    >
      {props.items.map((item, i) => (
        <Card id={props.id + "-" + i} item={item} on={props.value === i} across={props.across} choose={() => props.choose(i)} />
      ))}
    </RadioGroup>
  );
}
