import { Clipboard, Text, View, signal } from "nsh";
import { Button, Radio, RadioGroup } from "nsh/base";
import { chosen, hit, ink, pilot, ring, shade, type Shade, t, tint } from "./theme";
import { slidingThumb } from "./thumb";
import { SymbolIcon, type SymbolName } from "./symbols";

export function Modes(props: {
  id: string;
  label: string;
  labels: readonly string[];
  value: number;
  choose: (index: number) => void;
}) {
  const { Thumb, measure } = slidingThumb(() => props.value);
  return (
    <RadioGroup
      class={pilot() ? "flex-row flex-wrap items-center self-start" : "flex-row flex-wrap items-center"}
      axis="horizontal"
      accessibilityLabel={props.label}
      style={{
        gap: t.gap.label,
        backgroundColor: pilot() ? tint("well") : undefined,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
      }}
    >
      <If when={pilot()}>
        <Thumb inset={t.optical.limit} />
      </If>
      {props.labels.map((label, index) => (
        <Radio
          onLayout={measure(index)}
          testID={props.id + "-" + index}
          checked={props.value === index}
          accessibilityLabel={label}
          onChange={(e) => {
            if (e.checked) props.choose(index);
          }}
          class="items-center justify-center"
          style={{
            minHeight: hit(t.component.button.height),
            minWidth: t.hit.touch,
            paddingHorizontal: t.space[12],
            paddingVertical: t.space[4],
            borderCurve: "continuous",
            borderRadius: t.radius.control,
            backgroundColor: pilot() ? "transparent" : props.value === index ? ink("selected") : ink("experiment"),
          }}
          hoverStyle={{
            backgroundColor: props.value === index ? (pilot() ? "transparent" : ink("selected")) : ink("hover"),
          }}
          focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
          activeStyle={{ backgroundColor: ink("pressed") }}
        >
          <Text
            style={{
              ...(props.value === index ? chosen() : t.type.control),
              color: ink(props.value === index ? (pilot() ? "title" : "onSelected") : "body"),
            }}
          >
            {label}
          </Text>
        </Radio>
      ))}
    </RadioGroup>
  );
}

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
    <Button
      testID={"color-" + props.name}
      accessibilityLabel={"复制" + props.label + "色值 " + hex()}
      onPress={() => void copy()}
      class="flex-row items-center"
      style={{
        minHeight: t.hit.touch,
        gap: t.gap.intro,
        padding: t.space[8],
        borderRadius: t.radius.control,
        borderCurve: "continuous",
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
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
    </Button>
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
    <Button
      testID={"icon-" + props.name}
      accessibilityLabel={props.label}
      selected={props.selected}
      class="items-center justify-center"
      onPress={props.onPress}
      style={{
        width: 80,
        minHeight: 80,
        gap: t.gap.inline,
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: props.selected ? (pilot() ? tint("hover") : ink("selected")) : "transparent",
      }}
      focusVisibleStyle={{ boxShadow: ring() }}
      hoverStyle={{ backgroundColor: props.selected && !pilot() ? ink("selected") : ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
    >
      <SymbolIcon name={props.name} active={props.selected} size={props.size} />
      <Text style={{ ...t.type.caption, color: ink(props.selected ? (pilot() ? "title" : "onSelected") : "body") }}>
        {props.label}
      </Text>
    </Button>
  );
}
