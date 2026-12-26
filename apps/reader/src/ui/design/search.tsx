import { View, signal, type InputRef } from "nsh";
import { Input } from "nsh/base";
import { ink, ring, t } from "./theme";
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
        boxShadow: active() ? ring() : undefined,
        paddingHorizontal: t.space[12],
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
        <Action
          id={props.id + "-clear"}
          iconOnly
          icon="close"
          label="清空搜索"
          onPress={() => props.change("")}
        />
      </If>
    </View>
  );
}
