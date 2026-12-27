import { Text, View, signal, type InputRef } from "nsh";
import { Input } from "nsh/base";
import { wave } from "../../ui/design/motion";
import { ink, t, tint } from "../../ui/design/theme";
import { Mark } from "../../ui/design/choice";
import { Bench, scaled, useTask } from "./kit";

const page = 4096;
const address = 8205;
const answers = [String(Math.floor(address / page)), String(address % page)];
const normal = (s: string) => s.normalize("NFKC").trim();

// Text and numbers stay an entry field. The blank sits in the sentence it completes.
export function Fill() {
  const { checked } = useTask();
  const values = [signal(""), signal("")];
  const focused = signal(-1);
  const refs: InputRef[] = [];
  const ok = (i: number) => normal(values[i]()) === answers[i];
  const ready = () => values.every((v) => normal(v()) !== "");
  const passed = () => ok(0) && ok(1);
  const score = () => Number(ok(0)) + Number(ok(1));
  const word = (text: string) => (
    <Text style={{ ...t.type.regular.body, lineHeight: t.hit.touch, color: ink("body") }}>{text}</Text>
  );
  const blank = (i: number, label: string) => (
    <View class="flex-row items-center" style={{ gap: t.space[4] }}>
      <Input
        ref={(node) => {
          refs[i] = node;
        }}
        testID={"fill-" + i}
        accessibilityLabel={label + (checked() ? (ok(i) ? "，正确" : "，不对") : "")}
        value={values[i]()}
        onChange={(e) => values[i].set(e.value)}
        readonly={checked()}
        keyboardType="number-pad"
        maxLength={6}
        onFocus={() => focused.set(i)}
        onBlur={() => {
          if (focused() === i) focused.set(-1);
        }}
        onSubmit={() => {
          if (i === 0 && !normal(values[1]())) refs[1]?.focus();
          else if (ready()) checked.set(true);
        }}
        style={{
          ...t.type.regular.body,
          width: scaled(80),
          height: scaled(40),
          textAlign: "center",
          fontVariant: "tabular-nums",
          fontWeight: t.weight.medium,
          color: ink(checked() ? (ok(i) ? "success" : "error") : "title"),
          backgroundColor: tint("tile"),
          borderRadius: t.radius.control,
          borderCurve: "continuous",
          boxShadow:
            "inset 0 0 0 " +
            (focused() === i ? t.component.focus.width : t.optical.step) +
            "px " +
            ink(checked() ? (ok(i) ? "success" : "error") : focused() === i ? "action" : "pressed"),
        }}
      />
      <If when={checked()}>
        <View style={{ width: t.component.icon.size, height: t.component.icon.size }}>
          <Mark id={"fill-mark-" + i} chosen correct={ok(i)} delay={passed() ? wave(i, 2) : 0} />
        </View>
      </If>
    </View>
  );
  return (
    <Bench
      id="fill"
      title="填空"
      task="页大小是 4096 字节。拆开虚拟地址 8205。"
      status={
        checked()
          ? passed()
            ? "全对。2 × 4096 + 13 = 8205。"
            : "对了 " + score() + " 处。用 8205 除以 4096，商和余数各是多少？"
          : "填好后按回车"
      }
      ready={ready()}
      checked={checked()}
      passed={passed()}
      dirty={values.some((v) => v() !== "")}
      onClear={() => values.forEach((v) => v.set(""))}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {() => (
        <View class="flex-row flex-wrap items-center" style={{ columnGap: t.space[8] }}>
          {word("它在第")}
          {blank(0, "页号")}
          {word("页，从页首往后走")}
          {blank(1, "页内偏移")}
          {word("字节。")}
        </View>
      )}
    </Bench>
  );
}
