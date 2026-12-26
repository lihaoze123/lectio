import { Image, View, Text, fontScale, windowSize } from "nsh";
import { Button } from "nsh/base";
import { SymbolIcon, type SymbolName } from "./symbols";
import { motion } from "./library";
import { ink, ring, t, compact } from "./theme";
import bits from "./bits-jacket.svg";
import memory from "./memory-jacket.svg";

export function Jacket(props: { secondary: boolean }) {
  const width = () =>
    compact()
      ? windowSize().width < 360 || fontScale() > 1.15
        ? t.space[48] * 2
        : t.space[32] * 4
      : t.space[48] * 4;
  return (
    <Image
      src={props.secondary ? bits : memory}
      accessible={false}
      style={{ objectFit: "contain", width: width(), height: width() * 1.2 }}
    />
  );
}
export function Shortcut(props: {
  id: string;
  title: string;
  icon: SymbolName;
  label?: string;
  onPress: () => void;
}) {
  return (
    <Button
      testID={props.id}
      accessibilityLabel={props.label ?? props.title}
      class="flex-1 items-center justify-center"
      onPress={props.onPress}
      style={{ ...motion(), gap: t.gap.inline, paddingVertical: t.space[12], minHeight: t.hit.touch }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <SymbolIcon name={props.icon} size={t.space[24]} active />
      <Text style={{ ...t.type.control, color: ink("body") }}>{props.title}</Text>
    </Button>
  );
}
