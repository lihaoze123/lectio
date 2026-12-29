import { Clipboard, Text, View, signal } from "nsh";
import { ink, shade, type Shade, t, tint } from "./theme";
import { Tap } from "./tap";
import { SymbolIcon, type SymbolName } from "./symbols";

export function Swatch(props: { name: Shade; label: string }) {
  const report = signal("");
  const hex = () => shade(props.name);
  const status = () => (report().startsWith(hex()) ? report().slice(hex().length) : "");
  let latest = 0;
  async function copy() {
    const value = hex();
    const ticket = ++latest;
    const result = await Clipboard.writeText(value).catch(() => "failed");
    if (ticket !== latest) return;
    report.set(
      value + (result === "written" ? "已复制" : result === "requested" ? "已请求复制" : "复制失败"),
    );
    setTimeout(() => {
      if (ticket === latest) report.set("");
    }, 1500);
  }
  return (
    <Tap
      id={"color-" + props.name}
      label={"复制" + props.label + "色值 " + hex()}
      onPress={() => void copy()}
      class="flex-row items-center"
      style={{
        minHeight: t.hit.touch,
        gap: t.gap.intro,
        padding: t.space[8],
      }}
    >
      <View
        style={{
          width: t.space[32],
          height: t.space[32],
          borderCurve: "continuous",
          borderRadius: t.radius.control,
          backgroundColor: hex(),
          borderWidth: t.optical.step,
          borderColor: ink("title") + "18",
        }}
      />
      <View class="flex-1">
        <Text style={{ ...t.type.control, color: ink("title") }}>{props.label}</Text>
        <Text style={{ ...t.type.caption, color: ink("secondary") }}>{props.name}</Text>
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={{
          ...t.type.caption,
          fontFamily: status() ? t.font.sans : t.font.code,
          color: ink(status() === "已复制" ? "success" : "secondary"),
        }}
      >
        {status() || hex()}
      </Text>
    </Tap>
  );
}

export function SymbolSample(props: {
  name: SymbolName;
  label: string;
  selected: boolean;
  size: number;
  onPress: () => void;
}) {
  return (
    <Tap
      id={"icon-" + props.name}
      label={props.label}
      selected={props.selected}
      class="items-center justify-center"
      onPress={props.onPress}
      rest={props.selected ? tint("hover") : undefined}
      corner={t.radius.panel}
      style={{ width: 80, minHeight: 80, gap: t.gap.inline }}
    >
      <SymbolIcon name={props.name} active={props.selected} size={props.size} />
      <Text style={{ ...t.type.caption, color: ink(props.selected ? "title" : "body") }}>
        {props.label}
      </Text>
    </Tap>
  );
}
