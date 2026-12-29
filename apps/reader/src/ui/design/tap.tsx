// Anything that can be pressed and is no button with a name on it: a row, a card, an
// icon, a place in a drawing. How it answers a pointer, a finger and the keyboard is
// decided here, once. Whoever uses it gives it a place, a size and what lies in it.
import { inputModality, signal, type AnimatedNode, type JSX, type ViewRef, type ViewStyle } from "nsh";
import { Button } from "nsh/base";
import { press, pressing, refuse } from "./motion";
import { SymbolIcon, type SymbolName } from "./symbols";
import { hit, mix, raise, ring, solid, t, tint } from "./theme";

/** What is going on with it, for a part inside that answers in its place. */
export type Touch = {
  hovered: () => boolean;
  down: () => boolean;
  /** How far it is pushed in. */
  sink: AnimatedNode;
  /** The edge it has, with the ring of the keyboard around it when it is there. */
  edge: (own?: string) => string | undefined;
};
/** A side to push in: a card is thin and only pressed, a block is thick like all that moves. */
export type Raised = "card" | "block";
/** The line around it, and the color of its side. */
export type Edge = { color?: string; width?: number; side?: string };

export const thickness = (raised: Raised) => (raised === "card" ? raise().edge : t.pilot.block.edge);
export const dip = (raised: Raised) => (raised === "card" ? raise().travel : t.pilot.block.sink);
/** The side of something raised, less of it while it is held down. */
export const side = (raised: Raised, color: string, down = false) =>
  "inset 0 -" + (thickness(raised) - (down ? dip(raised) : 0)) + "px 0 " + color;
export const outline = (color: string, width: number = t.optical.step) => "inset 0 0 0 " + width + "px " + color;
/** Laid over what it has at rest. Over nothing at all it is a wash. */
export const washed = (rest: string | undefined, state: "hover" | "pressed") =>
  rest?.length === 7 ? mix(rest, tint(state)) : tint(state);

export type TapProps = {
  id: string;
  /** What a screen reader says. */
  label: string;
  onPress?: () => void;
  selected?: boolean;
  /** It turned out to be the wrong one, and says so once. */
  wrong?: boolean;
  /** One of several to choose from, in a group that moves among them by the arrow keys itself. */
  checked?: boolean;
  expanded?: boolean;
  popup?: boolean;
  /** It takes no press now. Its look stays: what that means is for its content to say. */
  disabled?: boolean;
  focusable?: boolean;
  /** Its color when nobody touches it. Nothing at all where it is left out. */
  rest?: string;
  /** Set to false where another sign already says that it is chosen or done. */
  wash?: boolean;
  /** A flat line of its own, which the ring of the keyboard leaves in place. */
  line?: string;
  raised?: Raised;
  edge?: Edge;
  /** Only a part inside answers. It is drawn with the `Touch` handed to the children. */
  inner?: boolean;
  corner?: number;
  /** How far beyond its own size a finger may land. */
  reach?: number;
  nodeRef?: (node: ViewRef) => void;
  onMouseMove?: () => void;
  onMouseLeave?: () => void;
  class?: string;
  /** Place, size and what lies where. No color, edge, corner or motion. */
  style?: ViewStyle;
  children?: JSX.Element | ((touch: Touch) => JSX.Element);
};

export function Tap(props: TapProps) {
  const raised = props.raised;
  const still = () => !!props.disabled;
  const { down, on, sink } = pressing(() => (still() || !raised ? 0 : dip(raised)));
  const no = refuse(() => !!props.wrong);
  const hovered = signal(false);
  const focused = signal(false);
  const held = () => down() && !still();
  const answers = () => !props.inner && props.wash !== false && !still();
  const line = () => {
    if (!raised) return props.line;
    const { color = solid("plain").edge, width, side: under = color } = props.edge ?? {};
    return outline(color, width) + ", " + side(raised, under, held());
  };
  const touch: Touch = {
    hovered,
    down: held,
    sink,
    edge: (own) => (focused() && inputModality() === "keyboard" ? ring(own) : own),
  };
  const inside = typeof props.children === "function" ? props.children(touch) : undefined;
  const wash = (state: "hover" | "pressed") => (answers() ? { backgroundColor: washed(props.rest, state) } : {});
  return (
    <Button
      ref={(node) => props.nodeRef?.(node)}
      testID={props.id}
      accessibilityLabel={props.label}
      selected={props.selected}
      role={props.checked === undefined ? undefined : "radio"}
      accessibilityState={props.checked === undefined ? undefined : { checked: props.checked }}
      expanded={props.expanded}
      hasPopup={props.popup}
      disabled={props.disabled}
      focusable={props.focusable}
      {...on}
      onPress={() => props.onPress?.()}
      onMouseEnter={() => hovered.set(true)}
      onMouseMove={() => props.onMouseMove?.()}
      onMouseLeave={() => {
        hovered.set(false);
        props.onMouseLeave?.();
      }}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      hitSlop={props.reach ?? 0}
      class={props.class}
      style={{
        borderRadius: props.corner ?? t.radius.control,
        borderCurve: "continuous",
        ...(props.inner
          ? {}
          : {
              backgroundColor: held() && answers() ? washed(props.rest, "pressed") : (props.rest ?? "transparent"),
              boxShadow: line() ?? "none",
              ...(raised || props.wrong !== undefined ? { transform: [{ translateY: sink }, { translateX: no }] } : {}),
              ...(raised === "card" ? { paddingBottom: thickness(raised) } : {}),
              transitionProperty: "background-color, box-shadow",
              transitionDuration: press(held()),
            }),
        ...props.style,
      }}
      hoverStyle={wash("hover")}
      activeStyle={wash("pressed")}
      focusVisibleStyle={props.inner ? {} : { boxShadow: ring(line()) }}
      disabledStyle={{ opacity: 1 }}
    >
      {inside ?? (props.children as JSX.Element)}
    </Button>
  );
}

/** A lone picture to press, with room for a finger around it. */
export function IconTap(props: {
  id: string;
  name: SymbolName;
  label: string;
  popup?: boolean;
  size?: number;
  width?: number;
  reach?: number;
  small?: boolean;
  onPress?: () => void;
}) {
  const size = () => props.size ?? hit(t.component.button.height);
  return (
    <Tap
      id={props.id}
      label={props.label}
      popup={props.popup}
      reach={props.reach}
      onPress={props.onPress}
      class="items-center justify-center"
      style={{ width: props.width ?? size(), height: size() }}
    >
      <SymbolIcon name={props.name} size={props.small ? t.component.icon.inline : undefined} />
    </Tap>
  );
}
