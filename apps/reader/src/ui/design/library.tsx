import { inputModality, Image, Text, View, windowSize, fontScale, type JSX, type ViewRef } from "nsh";
import { Button, RadioGroup, Radio } from "nsh/base";
import { SymbolIcon, type SymbolName } from "./symbols";
import { respond } from "./motion";
import { compact, hit, ink, ring, t, type } from "./theme";
import cover from "../cover.svg";
import mark from "../mark.svg";
import binary from "./binary.svg";

export const wide = () => windowSize().width >= t.window.expanded && windowSize().height >= t.window.short;
export const inset = () =>
  compact() ? t.reader.compactInset : wide() ? t.reader.wideInset : t.grid.medium.margin;
export const chapterNumber = (i: number) => String(i + 1).padStart(2, "0");
export const motion = () => ({
  borderCurve: "continuous" as const,
  borderRadius: t.radius.control,
  transitionProperty: "background-color" as const,
  transitionDuration: respond(),
});
export function Brand() {
  return (
    <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
      <Image
        src={mark}
        accessible={false}
        style={{ width: t.space[24], height: t.space[24], tintColor: ink("action") }}
      />
      <Text style={{ ...t.type.compact.heading, fontFamily: t.font.latin, color: ink("title") }}>Lectio</Text>
    </View>
  );
}
export function Cover(props: { secondary: boolean; size?: "small" | "large" }) {
  const scale = () => (props.size === "small" ? 1 : props.size === "large" && !compact() ? 3 : 2);
  return (
    <Image
      src={props.secondary ? binary : cover}
      accessible={false}
      style={{
        width: t.component.nav.coverWidth * scale(),
        height: t.component.nav.coverHeight * scale(),
        objectFit: "contain",
      }}
    />
  );
}
export function Label(props: { children: JSX.Element }) {
  return <Text style={{ ...t.type.control, color: ink("secondary") }}>{props.children}</Text>;
}
export function Lead(props: { children: JSX.Element }) {
  return (
    <Text role="header" style={{ ...type().heading, color: ink("title") }}>
      {props.children}
    </Text>
  );
}
export function Line(props: {
  id: string;
  title: string;
  hint?: string;
  icon?: SymbolName;
  number?: number;
  selected?: boolean;
  trailing?: boolean;
  right?: string;
  onPress: () => void;
  prominent?: boolean;
  cover?: boolean;
  badge?: boolean;
  condensed?: boolean;
  buttonRef?: (v: ViewRef) => void;
  focusable?: boolean;
}) {
  const stackState = () => props.prominent && compact() && fontScale() > 1;
  let current: ViewRef | undefined;
  return (
    <Button
      ref={(node) => {
        current = node;
        props.buttonRef?.(node);
      }}
      onFocusIn={() => {
        if (props.buttonRef && inputModality() === "keyboard")
          requestAnimationFrame(() => current?.reveal({ vertical: "nearest", animated: false }));
      }}
      focusable={props.focusable}
      testID={props.id}
      onPress={props.onPress}
      selected={props.selected}
      accessibilityLabel={[props.title, props.hint, props.right].filter(Boolean).join("，")}
      class="flex-row items-center"
      hoverStyle={{ backgroundColor: ink(props.selected ? "selected" : "hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
      style={{
        ...motion(),
        paddingHorizontal: t.space[12],
        paddingVertical: props.prominent ? t.space[12] : t.space[8],
        gap: props.prominent ? t.gap.action : t.gap.intro,
        minHeight: hit(t.component.nav.height),
        backgroundColor: props.selected ? ink("selected") : "transparent",
      }}
    >
      <If when={props.icon}>
        <SymbolIcon name={props.icon!} active={props.selected} />
      </If>
      <If when={props.cover !== undefined}>
        <Cover secondary={!!props.cover} size="small" />
      </If>
      <If when={props.number !== undefined}>
        <Text
          style={{
            ...t.type.control,
            fontFamily: t.font.latin,
            fontVariant: "tabular-nums",
            color: ink(props.selected ? "onSelected" : "secondary"),
          }}
        >
          {chapterNumber(props.number ?? 0)}
        </Text>
      </If>
      <View class="flex-1" style={{ gap: t.gap.label }}>
        <Text
          style={{
            ...(props.prominent
              ? type().body
              : props.selected || props.badge
                ? t.type.navSelected
                : t.type.nav),
            numberOfLines: props.condensed ? 3 : props.badge ? 2 : undefined,
            fontWeight: props.prominent
              ? t.weight.medium
              : props.selected || props.badge
                ? t.weight.strong
                : t.weight.regular,
            color: ink(props.selected ? "onSelected" : "title"),
          }}
        >
          {props.title}
        </Text>
        <If when={props.right && stackState()}>
          <Text style={{ ...t.type.caption, color: ink("onSelected") }}>{props.right}</Text>
        </If>
        <If when={props.hint}>
          <Text
            style={{ ...t.type.nav, color: ink("secondary"), numberOfLines: props.condensed ? 3 : undefined }}
          >
            {props.hint}
          </Text>
        </If>
      </View>
      <If when={props.right && !stackState()}>
        <Text style={{ ...t.type.caption, color: ink("onSelected"), maxWidth: "40%" }}>{props.right}</Text>
      </If>
      <If when={props.trailing}>
        <SymbolIcon name="right" size={t.component.icon.inline} />
      </If>
    </Button>
  );
}
export function Lines(props: { children: JSX.Element }) {
  return <View style={{ marginHorizontal: -t.space[12], gap: t.gap.label }}>{props.children}</View>;
}
export function Selector(props: {
  id: string;
  label: string;
  items: string[];
  index: number;
  select: (n: number) => void;
}) {
  const nodes: ViewRef[] = [];
  const transfer = (i: number) => nodes[i]?.focus();
  return (
    <View style={{ gap: t.gap.inline }}>
      <Label>{props.label}</Label>
      <RadioGroup
        accessibilityLabel={props.label}
        axis="horizontal"
        class="flex-row flex-wrap"
        style={{ gap: t.gap.label }}
      >
        {props.items.map((label, i) => (
          <Radio
            ref={(node) => {
              nodes[i] = node;
            }}
            onMouseUp={() => transfer(i)}
            testID={props.id + "-" + i}
            checked={i === props.index}
            accessibilityLabel={label}
            onChange={(e) => {
              if (e.checked) {
                transfer(i);
                props.select(i);
              }
            }}
            class="justify-center items-center"
            style={{
              ...motion(),
              minHeight: hit(t.component.primary.height),
              minWidth: t.hit.touch,
              paddingHorizontal: compact() && fontScale() > 1 ? t.space[8] : t.space[12],
              paddingVertical: t.space[4],
              backgroundColor: ink(i === props.index ? "selected" : "experiment"),
            }}
            hoverStyle={{ backgroundColor: ink(i === props.index ? "selected" : "hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <Text style={{ ...t.type.control, color: ink(i === props.index ? "onSelected" : "body") }}>
              {label}
            </Text>
          </Radio>
        ))}
      </RadioGroup>
    </View>
  );
}
