// A selectable location in existing material. Keep the check's lane even when
// empty so selection never changes the line wrap, cell size or hit area.
import { Image, inputModality, Text, View, type ViewRef } from "nsh";
import { Button } from "nsh/base";
import check from "../icons/check.svg";
import { motion } from "./library";
import { ink, ring, t, type } from "./theme";

export function MaterialButton(props: {
  id: string;
  label: string;
  task: string;
  position: string;
  usage?: string;
  text: string;
  code: boolean;
  cell: boolean;
  active: boolean;
  editing?: boolean;
  first?: (node: ViewRef) => void;
  focused: () => void;
  press: () => void;
}) {
  let button: ViewRef | undefined;
  return (
    <Button
      testID={props.id}
      ref={(node) => {
        button = node;
        props.first?.(node);
      }}
      selected={props.active}
      accessibilityLabel={props.label}
      accessibilityDescription={props.task}
      onFocusIn={props.focused}
      onPress={() => {
        if (inputModality() === "pointer") button?.focus();
        props.press();
      }}
      class="flex-row items-center"
      style={{
        ...motion(),
        boxShadow: props.editing ? ring() : undefined,
        gap: t.gap.inline,
        minHeight: t.hit.touch,
        paddingHorizontal: t.space[12],
        paddingVertical: t.space[8],
        backgroundColor: ink(props.active ? "selected" : "experiment"),
      }}
      hoverStyle={{ backgroundColor: ink(props.active ? "selected" : "hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <View
        accessibilityElementsHidden
        class={props.cell ? "flex-1" : "flex-1 flex-row items-center"}
        style={{ gap: props.cell ? t.gap.label : t.gap.inline }}
      >
        <Text
          style={{
            ...t.type.caption,
            fontVariant: "tabular-nums",
            minWidth: props.cell ? undefined : t.space[24],
            color: ink(props.active ? "onSelected" : "secondary"),
          }}
        >
          {props.position}
        </Text>
        <Text
          class={props.cell ? "" : "flex-1"}
          style={{
            ...(props.code ? t.type.code : type().body),
            color: ink(props.active ? "onSelected" : "body"),
          }}
        >
          {props.text}
        </Text>
      </View>
      <If
        when={props.usage !== undefined}
        else={
          <Image
            accessible={false}
            src={check}
            style={{
              height: t.component.icon.size,
              width: t.component.icon.size,
              opacity: props.active ? 1 : 0,
              tintColor: ink("onSelected"),
            }}
          />
        }
      >
        <Text
          accessible={false}
          accessibilityElementsHidden
          style={{
            ...t.type.caption,
            fontVariant: "tabular-nums",
            textAlign: "right",
            minWidth: t.hit.touch,
            color: ink("onSelected"),
            opacity: props.active ? 1 : 0,
          }}
        >
          {props.usage}
        </Text>
      </If>
    </Button>
  );
}
