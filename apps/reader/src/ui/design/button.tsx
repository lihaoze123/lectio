import { signal, Text, View, type ViewRef } from "nsh";
import { Button, Tooltip } from "nsh/base";
import { Icon, type Glyph } from "../icons";
import { compact, hit, ink, isSmall, reduced, t } from "./theme";

type Props = {
  id: string;
  label: string;
  icon?: Glyph;
  iconOnly?: boolean;
  shell?: boolean;
  truncate?: boolean;
  size?: "regular" | "large";
  hint?: string;
  accessibilityLabel?: string;
  variant?: "primary" | "secondary" | "quiet";
  disabled?: boolean;
  // Keep a range control in the tab order at its endpoint. Repeated activation
  // then stays on that same endpoint instead of changing direction.
  retainAtLimit?: boolean;
  // An editor can reflow under the pointer between clicks. Only the
  // first click in the sequence can submit or discard an answer.
  blocked?: () => boolean;
  // When a button changes its purpose in place, swap ink and fill in the same frame.
  swapLabel?: boolean;
  expanded?: boolean;
  popup?: boolean;
  buttonRef?: (v: ViewRef) => void;
  onFocusIn?: () => void;
  onFocusOut?: () => void;
  onPress: () => void;
};

// Pressing moves the face inside the hit area. Only the native button may commit.
export function Action(props: Props) {
  const down = signal(false);
  const held = () => down() && !props.disabled;
  const primary = () => props.variant === "primary";
  const raised = () => primary() && !props.disabled;
  const filled = () => primary() || props.variant === "secondary";
  const large = () => filled() || props.size === "large";
  const secondary = () => props.variant === "secondary" && !props.disabled;
  const face = () =>
    raised()
      ? "primary-foreground"
      : secondary()
        ? "primary"
        : (props.disabled && filled()) || (props.shell && props.iconOnly)
          ? "muted-foreground"
          : "foreground";
  const label = () =>
    raised() ? "onAction" : secondary() ? "onSelected" : props.disabled && filled() ? "secondary" : "title";
  const trailing = () => props.icon === "next" && !props.iconOnly;
  const travel = () => (held() && !reduced() ? t.component.primary.travel : 0);
  const small = () => (props.shell ? isSmall() : compact());
  const height = () => hit(large() ? t.component.primary.height : t.component.button.height, small());
  const pressed = () => ink(primary() ? "actionPressed" : "pressed");
  const surface = () => {
    if (held()) return pressed();
    if (!filled()) return "transparent";
    return ink(raised() ? "action" : secondary() ? "selected" : "hover");
  };
  const edge = () => t.component.primary.edge - travel();
  // The translucent finish leaves the actual fill free to respond to hover/press.
  const finish = () =>
    held()
      ? "linear-gradient(180deg, " + t.finish.shade + ", " + t.finish.clear + ")"
      : "linear-gradient(180deg, " + t.finish.sheen + ", " + t.finish.clear + " 64%, " + t.finish.shade + ")";
  const bevel = () =>
    "inset 0 " +
    t.component.primary.highlight +
    "px 0 " +
    ink(held() ? "actionTop" : "actionGlint") +
    ", inset 0 -" +
    edge() +
    "px 0 " +
    ink("actionEdge");
  const focusRing = () =>
    "0 0 0 " +
    t.component.focus.width +
    "px " +
    ink("canvas") +
    ", 0 0 0 " +
    t.component.focus.width * 2 +
    "px " +
    ink("focus");
  return (
    <Button
      ref={props.buttonRef}
      testID={props.id}
      onFocusIn={() => props.onFocusIn?.()}
      onFocusOut={() => props.onFocusOut?.()}
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityHint={props.hint}
      expanded={props.expanded}
      hasPopup={props.popup}
      onPressDown={() => down.set(true)}
      onPressUp={() => down.set(false)}
      onPress={() => {
        if (!props.disabled && !props.blocked?.()) props.onPress();
      }}
      accessibilityState={props.retainAtLimit && props.disabled ? { disabled: true } : undefined}
      disabled={props.disabled && !props.retainAtLimit}
      tooltip={
        <Tooltip
          disabled={(!props.iconOnly && !props.hint) || small()}
          class="bg-foreground rounded-lg px-3 py-2"
        >
          <Text style={{ ...t.type.caption, color: ink("canvas") }}>{props.hint ?? props.label}</Text>
        </Tooltip>
      }
      class="items-center justify-center"
      hoverStyle={{
        backgroundColor: held()
          ? pressed()
          : raised()
            ? ink("actionTop")
            : secondary()
              ? ink("selected")
              : ink("hover"),
        boxShadow: secondary() ? "inset 0 0 0 " + t.optical.step + "px " + ink("action") : undefined,
      }}
      activeStyle={{ backgroundColor: pressed() }}
      focusVisibleStyle={{ boxShadow: raised() ? bevel() + ", " + focusRing() : focusRing() }}
      disabledStyle={{ opacity: filled() ? 1 : t.state.disabledOpacity }}
      style={{
        flexShrink: props.truncate ? 1 : 0,
        maxWidth: "100%",
        minHeight: height(),
        minWidth: height(),
        paddingHorizontal: props.iconOnly ? 0 : large() ? t.component.primary.padX : t.component.control.padX,
        paddingVertical: t.space[4],
        backgroundColor: surface(),
        backgroundImage: raised() ? finish() : undefined,
        borderRadius: filled() ? t.component.primary.corner : t.radius.control,
        borderCurve: "continuous",
        boxShadow: raised() ? bevel() : undefined,
        transitionProperty: "background-color, box-shadow",
        transitionDuration:
          reduced() || props.swapLabel ? t.motion.reduced : held() ? t.motion.pressIn : t.motion.release,
      }}
    >
      <View
        class="flex-row items-center justify-center"
        style={{
          maxWidth: "100%",
          gap: t.component.button.gap,
          transform: [{ translateY: primary() ? travel() : 0 }],
          transitionProperty: "transform",
          transitionDuration: reduced() ? 0 : held() ? t.motion.pressIn : t.motion.release,
        }}
      >
        <If when={props.icon && !trailing()}>
          <Icon
            name={props.icon!}
            size={props.iconOnly ? t.component.icon.size : t.component.icon.inline}
            ink={face()}
          />
        </If>
        <If when={!props.iconOnly}>
          <Text
            style={{
              ...t.type.control,
              flexShrink: 1,
              numberOfLines: props.truncate ? 1 : undefined,
              fontWeight: filled() ? t.weight.strong : t.weight.medium,
              color: ink(label()),
            }}
          >
            {props.label}
          </Text>
        </If>
        <If when={props.icon && trailing()}>
          <Icon name={props.icon!} size={t.component.icon.inline} ink={face()} />
        </If>
      </View>
    </Button>
  );
}

// All step controls use one spatial order. Reset is separate from traversal.
export function StepActions(props: {
  id: string;
  first: boolean;
  last: boolean;
  previous: () => void;
  next: () => void;
}) {
  return (
    <View class="flex-row items-center justify-center flex-wrap" style={{ gap: t.gap.inline }}>
      <Action
        id={props.id + "-prev"}
        icon="back"
        label="上一步"
        size="large"
        variant={props.last ? "secondary" : "quiet"}
        disabled={props.first}
        onPress={props.previous}
      />
      <Action
        id={props.id + "-next"}
        icon="next"
        label="下一步"
        variant="primary"
        disabled={props.last}
        onPress={props.next}
      />
    </View>
  );
}
