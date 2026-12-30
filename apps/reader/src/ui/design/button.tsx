import { signal, Text, View, type ViewRef } from "nsh";
import { Button, Tooltip } from "nsh/base";
import { Icon, type Glyph } from "../icons";
import { press, pressing, tipMotion } from "./motion";
import { compact, hit, ink, isSmall, pilot, raise, reduced, ring, scaled, type Ink, type Shown, type Tint, t, tint } from "./theme";
import { tr } from "../words";

type Props = {
  id: string;
  label: string;
  icon?: Glyph;
  iconOnly?: boolean;
  shell?: boolean;
  truncate?: boolean;
  size?: "regular" | "large";
  // It floats in or above the dock, and takes the corner that belongs there.
  afloat?: boolean;
  // Words on the line of the text: the wash around them still keeps off the edge of a phone.
  snug?: boolean;
  hint?: string;
  accessibilityLabel?: string;
  variant?: "primary" | "secondary" | "quiet";
  // A main button for what cannot be undone.
  danger?: boolean;
  disabled?: boolean;
  // Keep a range control in the tab order at its endpoint. Repeated activation
  // then stays on that same endpoint instead of changing direction.
  retainAtLimit?: boolean;
  // An editor can reflow under the pointer between clicks. Only the
  // first click in the sequence can submit or discard an answer.
  blocked?: () => boolean;
  // When a button changes its purpose in place, swap ink and fill in the same frame.
  swapLabel?: boolean;
  // What it says while its work is under way. It keeps its place, its width and the focus.
  doing?: string;
  busy?: boolean;
  // All the names it takes in this place. It is as wide as the longest from the start.
  among?: readonly string[];
  expanded?: boolean;
  popup?: boolean;
  buttonRef?: (v: ViewRef) => void;
  onFocusIn?: () => void;
  onFocusOut?: () => void;
  // State sheet only.
  show?: Shown;
  onPress: () => void;
};

// About how wide words are, in sizes of the type: a Chinese character is one, a letter little more than half.
const ems = (text: string) => [...text].reduce((sum, c) => sum + (/[\u2e80-\uffef]/.test(c) ? 1 : 0.56), 0);

// Pressing moves the face inside the hit area. Only the native button may commit.
export function Action(props: Props) {
  const idle = () => !!props.disabled || !!props.busy;
  const among = () => props.among ?? (props.doing ? [props.label, props.doing] : undefined);
  const says = () => (props.busy && props.doing) || props.label;
  const { down, on, sink } = pressing(() => (idle() || !pilot() ? 0 : primary() ? raise().travel : t.optical.step));
  const held = () => (down() || props.show === "active") && !idle();
  const off = () => pilot() && idle();
  const primary = () => props.variant === "primary";
  const raised = () => primary() && !idle();
  const filled = () => primary() || props.variant === "secondary";
  const large = () => filled() || props.size === "large";
  const secondary = () => props.variant === "secondary" && !idle();
  const face = () =>
    raised()
      ? "primary-foreground"
      : secondary()
        ? "primary"
        : (idle() && filled()) || (props.shell && props.iconOnly)
          ? "muted-foreground"
          : "foreground";
  const tone = (part: "" | "Top" | "Pressed" | "Edge" | "Glint") =>
    props.danger ? tint(("danger" + part) as Tint) : ink(("action" + part) as Ink);
  const label = () =>
    raised() ? "onAction" : secondary() ? "onSelected" : idle() && filled() ? "secondary" : "title";
  const trailing = () => props.icon === "next" && !props.iconOnly;
  const travel = () => (held() && !reduced() ? raise().travel : 0);
  const small = () => (props.shell ? isSmall() : compact());
  const height = () => hit(large() ? t.component.primary.height : t.component.button.height, small());
  const pressed = () => (primary() ? tone("Pressed") : ink("pressed"));
  const surface = () => {
    if (held()) return pressed();
    if (!filled()) return "transparent";
    if (raised()) return tone("");
    return ink(secondary() ? "selected" : "hover");
  };
  const edge = () => raise().edge - travel();
  // The translucent finish leaves the actual fill free to respond to hover/press.
  const finish = () =>
    held()
      ? "linear-gradient(180deg, " + t.finish.shade + ", " + t.finish.clear + ")"
      : "linear-gradient(180deg, " + t.finish.sheen + ", " + t.finish.clear + " 64%, " + t.finish.shade + ")";
  const bevel = () =>
    "inset 0 " +
    t.component.primary.highlight +
    "px 0 " +
    tone(held() ? "Top" : "Glint") +
    ", inset 0 -" +
    edge() +
    "px 0 " +
    tone("Edge");
  const focusRing = () =>
    "0 0 0 " +
    t.component.focus.width +
    "px " +
    ink("canvas") +
    ", 0 0 0 " +
    t.component.focus.width * 2 +
    "px " +
    ink("focus");
  const hover = () => ({
    backgroundColor: off()
      ? surface()
      : held()
        ? pressed()
        : raised()
          ? tone("Top")
          : secondary()
            ? ink("selected")
            : ink("hover"),
    ...(secondary() ? { boxShadow: "inset 0 0 0 " + t.optical.step + "px " + ink("action") } : {}),
  });
  const focused = () => ({
    boxShadow: pilot()
      ? ring(raised() ? bevel() : undefined)
      : raised()
        ? bevel() + ", " + focusRing()
        : focusRing(),
  });
  return (
    <Button
      focusable={props.show ? false : undefined}
      ref={props.buttonRef}
      testID={props.id}
      onFocusIn={() => props.onFocusIn?.()}
      onFocusOut={() => props.onFocusOut?.()}
      accessibilityLabel={(!props.busy && props.accessibilityLabel) || says()}
      accessibilityHint={props.hint}
      expanded={props.expanded}
      hasPopup={props.popup}
      {...on}
      onPress={() => {
        if (!idle() && !props.blocked?.()) props.onPress();
      }}
      accessibilityState={props.busy ? { busy: true, disabled: true } : props.retainAtLimit && props.disabled ? { disabled: true } : undefined}
      disabled={props.disabled && !props.retainAtLimit}
      tooltip={
        <Tooltip
          disabled={(!props.iconOnly && !props.hint) || small()}
          class="bg-foreground rounded-lg px-3 py-2"
          {...tipMotion()}
        >
          <Text style={{ ...t.type.caption, color: ink("canvas") }}>{props.hint ?? props.label}</Text>
        </Tooltip>
      }
      hitSlop={props.snug && compact() ? t.optical.limit : 0}
      class="items-center justify-center"
      hoverStyle={hover()}
      activeStyle={off() ? {} : { backgroundColor: pressed() }}
      focusVisibleStyle={focused()}
      disabledStyle={{ opacity: filled() || pilot() ? 1 : t.state.disabledOpacity }}
      style={{
        flexShrink: props.truncate ? 1 : 0,
        maxWidth: "100%",
        minHeight: height(),
        minWidth: props.snug && compact() ? 0 : height(),
        paddingHorizontal: props.iconOnly ? 0 : props.snug && compact() ? t.space[8] : large() ? t.component.primary.padX : t.component.control.padX,
        paddingVertical: t.space[4],
        backgroundColor: surface(),
        backgroundImage: raised() ? finish() : undefined,
        borderRadius: props.afloat ? t.radius.experiment : filled() ? t.component.primary.corner : t.radius.control,
        borderCurve: "continuous",
        boxShadow: raised() ? bevel() : undefined,
        transitionProperty: "background-color, box-shadow",
        transitionDuration:
          props.swapLabel ? 0 : press(held()),
        ...(props.show === "hover" ? hover() : props.show === "focus" ? focused() : {}),
      }}
    >
      <View
        class="flex-row items-center justify-center"
        style={{
          maxWidth: "100%",
          minWidth: among() ? Math.max(...among()!.map(ems)) * scaled(t.type.control.fontSize) + (props.icon ? t.component.icon.inline + t.component.button.gap : 0) : 0,
          gap: t.component.button.gap,
          transform: [{ translateY: props.show || !pilot() ? (primary() ? travel() : 0) : sink }],
          ...(pilot() ? {} : { transitionProperty: "transform", transitionDuration: press(held()) }),
          // The side is no part of the face, so the words stand in the middle of what is above it.
          paddingBottom: primary() && pilot() ? raise().edge - t.optical.step : 0,
        }}
      >
        <If when={props.icon && !trailing()}>
          <Icon
            name={props.icon!}
            size={props.iconOnly ? t.component.icon.size : t.component.icon.inline}
            ink={face()}
            color={off() ? tint("disabled") : undefined}
          />
        </If>
        <If when={!props.iconOnly}>
          <Text
            style={{
              ...t.type.control,
              flexShrink: 1,
              numberOfLines: props.truncate ? 1 : undefined,
              fontWeight: filled() && !pilot() ? t.weight.strong : t.weight.medium,
              color: off() ? tint("disabled") : props.danger && raised() ? tint("onDanger") : ink(label()),
            }}
          >
            {says()}
          </Text>
        </If>
        <If when={props.icon && trailing()}>
          <Icon name={props.icon!} size={t.component.icon.inline} ink={face()} color={off() ? tint("disabled") : undefined} />
        </If>
      </View>
    </Button>
  );
}

// All step controls use one spatial order. Reset is separate from traversal.
export function StepActions(props: {
  id: string;
  /** The way back is told by its arrow alone. */
  tight?: boolean;
  first: boolean;
  last: boolean;
  previous: () => void;
  next: () => void;
}) {
  return (
    <View class="flex-row items-center justify-center flex-wrap" style={{ gap: props.tight ? t.space[4] : t.gap.inline }}>
      <Action
        id={props.id + "-prev"}
        icon="back"
        iconOnly={props.tight}
        label={tr("lesson.previous")}
        size="large"
        variant={props.last ? "secondary" : "quiet"}
        disabled={props.first}
        onPress={props.previous}
      />
      <Action
        id={props.id + "-next"}
        icon="next"
        label={tr("lesson.next")}
        variant="primary"
        disabled={props.last}
        onPress={props.next}
      />
    </View>
  );
}
