import { View, signal, type InputRef } from "nsh";
import { Button, Input } from "nsh/base";
import { ink, pilot, ring, t } from "./theme";
import { SymbolIcon } from "./symbols";
import { Action } from "./button";
import { motion } from "./library";

export function SearchBox(props: {
  value: string;
  change: (value: string) => void;
  ready: (node: InputRef) => void;
  submit: () => void;
  id: string;
  placeholder: string;
  label: string;
}) {
  const active = signal(false);
  let field: InputRef | undefined;
  return (
    <View
      class="flex-1 flex-row items-center"
      onPressDown={() => {
        if (!active()) field?.focus();
      }}
      style={{
        ...motion(),
        backgroundColor: ink("experiment"),
        boxShadow: active() ? ring(undefined, pilot()) : undefined,
        paddingLeft: t.space[12],
        paddingRight: pilot() ? t.space[8] : t.space[12],
        gap: t.gap.inline,
      }}
    >
      <SymbolIcon name="search" active={active()} />
      <Input
        testID={props.id}
        ref={(node) => {
          field = node;
          props.ready(node);
        }}
        class="flex-1"
        value={props.value}
        placeholder={props.placeholder}
        accessibilityLabel={props.label}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={() => active.set(true)}
        onBlur={() => active.set(false)}
        onChange={(e) => props.change(e.value)}
        onSubmit={props.submit}
        style={{
          ...t.type.nav,
          color: ink("title"),
          placeholderColor: ink("secondary"),
          caretColor: ink("action"),
          minHeight: t.hit.touch,
        }}
      />
      <If when={!!props.value}>
        <If
          when={pilot()}
          else={
            <Action id={props.id + "-clear"} iconOnly icon="close" label="清空搜索" onPress={() => props.change("")} />
          }
        >
          {/* Smaller than the box it sits in, with the same room on three sides. A finger may land around it. */}
          <Button
            testID={props.id + "-clear"}
            accessibilityLabel="清空搜索"
            hitSlop={t.space[8]}
            onPress={() => props.change("")}
            class="items-center justify-center"
            style={{ ...motion(), width: t.space[32], height: t.space[32] }}
            hoverStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <SymbolIcon name="close" size={t.component.icon.inline} />
          </Button>
        </If>
      </If>
    </View>
  );
}
