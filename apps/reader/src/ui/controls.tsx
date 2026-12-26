import { Text, reduceMotion, token, type ViewRef } from "nsh";
import { Button, Tooltip } from "nsh/base";
import { Icon, type Glyph } from "./icons";
import { compact, material, motion, space, type as fonts } from "./theme";

export function Action(props: {
  id: string;
  label: string;
  text?: string;
  icon: Glyph;
  primary?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  popup?: boolean;
  buttonRef?: (v: ViewRef) => void;
  action: () => void;
}) {
  const ink = () => (props.primary ? "primary-foreground" : props.expanded ? "primary" : "foreground");
  const height = () => (compact() ? 48 : props.primary ? 40 : 36);
  return (
    <Button
      ref={props.buttonRef}
      testID={props.id}
      accessibilityLabel={props.label}
      expanded={props.expanded}
      hasPopup={props.popup}
      onPress={() => props.action()}
      disabled={props.disabled}
      tooltip={
        <Tooltip disabled={!!props.text || compact()} class="rounded-md px-3 py-2 bg-foreground">
          <Text class="text-background" style={{ fontSize: fonts.small }}>
            {props.label}
          </Text>
        </Tooltip>
      }
      class="flex-row justify-center items-center gap-2 rounded-lg border-2 border-transparent focus-visible:border-ring disabled:opacity-35 transition motion-safe:active:scale-95"
      hoverStyle={props.primary ? { opacity: 0.9 } : { backgroundColor: token("muted") }}
      activeStyle={props.primary ? { opacity: 0.78 } : { backgroundColor: token("border") }}
      style={{
        minHeight: height(),
        minWidth: height(),
        paddingHorizontal: props.primary ? space(compact() ? 3 : 4) : space(props.text ? 2 : 0),
        backgroundColor: props.primary
          ? token("primary")
          : props.expanded
            ? token("accent")
            : "transparent",
        boxShadow: props.primary ? material.action() : undefined,
        transitionDuration: reduceMotion() ? 0 : motion.fast,
      }}
    >
      <If when={!props.primary}>
        <Icon name={props.icon} size={props.text ? 17 : 20} ink={ink()} />
      </If>
      <If when={props.text}>
        <Text
          style={{ fontSize: fonts.ui, fontWeight: props.primary ? "600" : "500", color: token(ink()) }}
        >
          {props.text}
        </Text>
      </If>
      <If when={props.primary}>
        <Icon name={props.icon} size={18} ink={ink()} />
      </If>
    </Button>
  );
}
