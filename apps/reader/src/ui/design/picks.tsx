// A few settings to choose from. Words lie on a card with a thin side. A picture of the
// screen stands by itself, as another frame around it would be one too many: its name
// is under it, and the chosen one has a blue ring.
import { Text, View, signal, type JSX } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { press, pressing, respond } from "./motion";
import { SymbolIcon } from "./symbols";
import { outline, side, dip } from "./tap";
import { hit, ink, over, ring, solid, t, tint, tool } from "./theme";

export type Pick = { title: string; picture?: () => JSX.Element };

const corner = t.pilot.stage.compactCorner;
function Framed(props: { id: string; item: Pick; on: boolean; choose: () => void }) {
  const hovered = signal(false);
  const gap = t.space[4];
  return (
    <Radio
      testID={props.id}
      checked={props.on}
      accessibilityLabel={props.item.title}
      onChange={(e) => {
        if (e.checked) props.choose();
      }}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      class="flex-1"
      style={{ gap: t.space[8], borderRadius: corner + gap, borderCurve: "continuous" }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <View
        accessible={false}
        style={{
          padding: gap,
          borderRadius: corner + gap,
          borderCurve: "continuous",
          boxShadow: outline(props.on ? ink("action") : hovered() ? tint("divider") : "transparent", t.component.focus.width),
          transitionProperty: "box-shadow",
          transitionDuration: respond(),
        }}
      >
        <View style={{ borderRadius: corner, borderCurve: "continuous", overflow: "hidden", borderWidth: t.optical.step, borderColor: tint("divider") }}>
          {props.item.picture?.()}
        </View>
      </View>
      <Text style={{ ...t.type.control, color: ink(props.on ? "onSelected" : "title"), textAlign: "center" }}>{props.item.title}</Text>
    </Radio>
  );
}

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

export function Picks(props: { id: string; label: string; items: Pick[]; value: number; choose: (index: number) => void; across?: boolean; framed?: boolean }) {
  return (
    <RadioGroup
      class={props.across ? "flex-row" : ""}
      axis={props.across ? "horizontal" : "vertical"}
      accessibilityLabel={props.label}
      style={{ gap: t.space[12] }}
    >
      {props.items.map((item, i) => props.framed ? (
        <Framed id={props.id + "-" + i} item={item} on={props.value === i} choose={() => props.choose(i)} />
      ) : (
        <Card id={props.id + "-" + i} item={item} on={props.value === i} across={props.across} choose={() => props.choose(i)} />
      ))}
    </RadioGroup>
  );
}
