// An answer to choose, or a statement to agree to.
import { Image, Text, View, type JSX } from "nsh";
import { Checkbox, Radio, RadioGroup } from "nsh/base";
import tick from "../icons/check.svg";
import { Mark } from "./choice";
import { press, pressing, refuse, rejoice, respond, teach } from "./motion";
import { ink, over, raise, ring, scaled, type Shown, solid, t, tint, tool } from "./theme";

export type Verdict = "right" | "wrong" | undefined;
type OptionProps = {
  id: string;
  label: string;
  on: boolean;
  many?: boolean;
  locked: boolean;
  // A drag is about to choose this one.
  aimed?: boolean;
  verdict?: Verdict;
  // Said in words beside the glyph, never by color alone.
  note?: string;
  centered?: boolean;
  // An answer about the whole list sits outside the papers.
  plain?: boolean;
  // State sheet only.
  show?: Shown;
  onChange: (on: boolean) => void;
};

// An option can be pressed and stays where it is: it shows a thin side, never the
// shadow of a piece that can be picked up. The chosen one has the blue edge of a held piece.
export function Option(props: OptionProps) {
  const tap = pressing(() => (props.locked || props.plain ? 0 : raise().travel));
  const thick = () => raise().edge - (tap.down() && !props.locked ? raise().travel : 0);
  const up = rejoice(() => props.verdict === "right" && props.on, t.space[4]);
  const no = refuse(() => props.verdict === "wrong" && props.on);
  const edge = () => (props.plain ? line() : line() + ", inset 0 -" + thick() + "px 0 " + under());
  const under = () =>
    props.verdict && props.on ? ink(props.verdict === "right" ? "success" : "error") : props.aimed || (props.on && !props.locked) ? ink("action") : solid("plain").edge;
  const line = () => {
    if (props.verdict && props.on)
      return "inset 0 0 0 " + t.optical.step + "px " + ink(props.verdict === "right" ? "success" : "error");
    if (props.aimed || (props.on && !props.locked))
      return "inset 0 0 0 " + t.component.focus.width + "px " + ink("action");
    return "inset 0 0 0 " + t.optical.step + "px " + (props.plain ? "transparent" : solid("plain").edge);
  };
  const won = () => props.verdict === "right" && props.on;
  const speed = () => respond();
  const shared = {
    class: "flex-row items-center",
    focusable: props.show ? false : undefined,
    ...tap.on,
  };
  const style = () => ({
    minHeight: scaled(48),
    gap: t.space[12],
    justifyContent: props.centered ? ("center" as const) : ("flex-start" as const),
    paddingHorizontal: t.space[12],
    paddingTop: t.space[8],
    paddingBottom: t.space[8] + (props.plain ? 0 : raise().edge),
    borderRadius: t.radius.control,
    borderCurve: "continuous" as const,
    transform: [{ translateY: tap.sink }, { translateY: up }, { translateX: no }],
    cursor: props.locked ? ("default" as const) : ("pointer" as const),
    backgroundColor: won() ? ink("correctSurface") : props.plain ? "transparent" : tint("tile"),
    boxShadow: edge(),
    transitionProperty: "background-color, box-shadow",
    transitionDuration: won() ? teach() : tap.down() ? press(true) : speed(),
    ...(props.show ? { hover: hover(), active: active(), focus: focused() }[props.show] : {}),
  });
  const focused = () => ({ boxShadow: ring(edge()) });
  const hover = () => ({
    backgroundColor: won()
      ? ink("correctSurface")
      : props.locked
      ? props.plain
        ? "transparent"
        : tint("tile")
      : props.plain
        ? ink("hover")
        : over("tile", "hover"),
  });
  const active = () => (props.locked ? {} : { backgroundColor: props.plain ? ink("pressed") : over("tile", "pressed") });
  const name = () => props.label + (props.note ? "，" + props.note : "");
  const box = (): JSX.Element => (
    <View
      class="items-center justify-center"
      style={{ width: t.component.icon.size, height: t.component.icon.size }}
    >
      <If when={!!props.verdict}>
        <Mark id={props.id + "-mark"} chosen={props.on} correct={props.verdict === "right"} />
      </If>
      <If when={!props.verdict}>
        <View
          class="items-center justify-center w-full h-full"
          style={{
            borderRadius: props.many ? t.radius.small : t.component.icon.size / 2,
            borderWidth: props.on ? (props.many ? 0 : t.component.focus.width) : t.optical.step,
            borderColor: props.on ? ink("action") : props.locked ? tint("divider") : ink("outline"),
            backgroundColor: props.many && props.on ? ink("action") : "transparent",
          }}
        >
          <If when={props.many}>
            <Image
              accessible={false}
              src={tick}
              style={{
                width: t.space[16],
                height: t.space[16],
                tintColor: ink("onAction"),
                opacity: props.on ? 1 : 0,
                transform: [{ scale: props.on ? 1 : 0 }],
                transitionProperty: "transform, opacity",
                transitionDuration: speed(),
              }}
            />
          </If>
          <If when={!props.many}>
            <View
              class="rounded-full"
              style={{
                width: t.space[8],
                height: t.space[8],
                backgroundColor: ink("action"),
                transform: [{ scale: props.on ? 1 : 0 }],
                transitionProperty: "transform",
                transitionDuration: speed(),
              }}
            />
          </If>
        </View>
      </If>
    </View>
  );
  const words = (): JSX.Element => (
    <>
      <Text
        style={{
          ...tool.content,
          flexGrow: props.centered ? 0 : 1,
          flexShrink: 1,
          color: ink(props.plain ? "secondary" : "title"),
        }}
      >
        {props.label}
      </Text>
      <If when={!!props.note && !props.centered}>
        <Text style={{ ...t.type.caption, color: ink(props.verdict === "right" ? "success" : "secondary") }}>
          {props.note}
        </Text>
      </If>
    </>
  );
  return (
    <If
      when={props.many}
      else={
        <Radio
          {...shared}
          testID={props.id}
          accessibilityLabel={name()}
          checked={props.on}
          disabled={props.locked}
          onChange={(e) => {
            if (e.checked) props.onChange(true);
          }}
          style={{ ...style(), ...(props.centered ? { flexGrow: 1, flexBasis: 0 } : {}) }}
          hoverStyle={hover()}
          activeStyle={active()}
          focusVisibleStyle={focused()}
        >
          {box()}
          {words()}
        </Radio>
      }
    >
      <Checkbox
        {...shared}
        testID={props.id}
        accessibilityLabel={name()}
        checked={props.on}
        disabled={props.locked}
        onChange={(e) => props.onChange(e.checked)}
        style={style()}
        hoverStyle={hover()}
        activeStyle={active()}
        focusVisibleStyle={focused()}
        indicator={box()}
      >
        {words()}
      </Checkbox>
    </If>
  );
}

/** Exactly one of them holds. */
export function Options(props: { label: string; across?: boolean; children: JSX.Element }) {
  return (
    <RadioGroup axis={props.across ? "horizontal" : "vertical"} accessibilityLabel={props.label} class={props.across ? "flex-row" : undefined} style={{ gap: props.across ? t.space[12] : t.space[8] }}>
      {props.children}
    </RadioGroup>
  );
}
