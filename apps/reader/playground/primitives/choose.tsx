import {
  Image,
  PanResponder,
  Text,
  View,
  createAnimatedValue,
  signal,
  type JSX,
} from "nsh";
import { Checkbox, Radio, RadioGroup } from "nsh/base";
import tick from "../../src/ui/icons/check.svg";
import { Mark } from "../../src/ui/design/choice";
import { press, pressing, rejoice, respond, settle, teach } from "../../src/ui/design/motion";
import { compact, depth, ink, over, raise, reduced, ring, type Shown, solid, t, tint, tool } from "../../src/ui/design/theme";
import { Bench, scaled, useTask, type Verdict } from "./kit";

type TileProps = {
  id: string;
  label: string;
  on: boolean;
  many?: boolean;
  locked: boolean;
  // A drag is about to choose this one.
  aimed?: boolean;
  verdict?: Verdict;
  // Said in words beside the glyph, never by color alone.
  note?: string;
  centered?: boolean;
  // An answer about the whole list sits outside the papers.
  plain?: boolean;
  // State sheet only.
  show?: Shown;
  onChange: (on: boolean) => void;
};

// An option can be pressed and stays where it is: it shows a thin side, never the
// shadow of a piece that can be picked up. The chosen one has the blue edge of a held piece.
export function Tile(props: TileProps) {
  const tap = pressing(() => (props.locked || props.plain ? 0 : raise().travel));
  const thick = () => raise().edge - (tap.down() && !props.locked ? raise().travel : 0);
  const up = rejoice(() => props.verdict === "right" && props.on, t.space[4]);
  const edge = () => (props.plain ? line() : line() + ", inset 0 -" + thick() + "px 0 " + under());
  const under = () =>
    props.verdict && props.on ? ink(props.verdict === "right" ? "success" : "error") : props.aimed || (props.on && !props.locked) ? ink("action") : solid("plain").edge;
  const line = () => {
    if (props.verdict && props.on)
      return "inset 0 0 0 " + t.optical.step + "px " + ink(props.verdict === "right" ? "success" : "error");
    if (props.aimed || (props.on && !props.locked))
      return "inset 0 0 0 " + t.component.focus.width + "px " + ink("action");
    return "inset 0 0 0 " + t.optical.step + "px " + (props.plain ? "transparent" : solid("plain").edge);
  };
  const won = () => props.verdict === "right" && props.on;
  const speed = () => respond();
  const shared = {
    class: "flex-row items-center",
    focusable: props.show ? false : undefined,
    ...tap.on,
  };
  const style = () => ({
    minHeight: scaled(48),
    gap: t.space[12],
    justifyContent: props.centered ? ("center" as const) : ("flex-start" as const),
    paddingHorizontal: t.space[12],
    paddingTop: t.space[8],
    paddingBottom: t.space[8] + (props.plain ? 0 : raise().edge),
    borderRadius: t.radius.control,
    borderCurve: "continuous" as const,
    transform: [{ translateY: tap.sink }, { translateY: up }],
    cursor: props.locked ? ("default" as const) : ("pointer" as const),
    backgroundColor: won() ? ink("correctSurface") : props.plain ? "transparent" : tint("tile"),
    boxShadow: edge(),
    transitionProperty: "background-color, box-shadow",
    transitionDuration: won() ? teach() : tap.down() ? press(true) : speed(),
    ...(props.show ? { hover: hover(), active: active(), focus: focused() }[props.show] : {}),
  });
  const focused = () => ({ boxShadow: ring(edge()) });
  const hover = () => ({
    backgroundColor: won()
      ? ink("correctSurface")
      : props.locked
      ? props.plain
        ? "transparent"
        : tint("tile")
      : props.plain
        ? ink("hover")
        : over("tile", "hover"),
  });
  const active = () => (props.locked ? {} : { backgroundColor: props.plain ? ink("pressed") : over("tile", "pressed") });
  const name = () => props.label + (props.note ? "，" + props.note : "");
  const box = (): JSX.Element => (
    <View
      class="items-center justify-center"
      style={{ width: t.component.icon.size, height: t.component.icon.size }}
    >
      <If when={!!props.verdict}>
        <Mark id={props.id + "-mark"} chosen={props.on} correct={props.verdict === "right"} />
      </If>
      <If when={!props.verdict}>
        <View
          class="items-center justify-center w-full h-full"
          style={{
            borderRadius: props.many ? t.radius.small : t.component.icon.size / 2,
            borderWidth: props.on ? (props.many ? 0 : t.component.focus.width) : t.optical.step,
            borderColor: props.on ? ink("action") : props.locked ? tint("divider") : ink("outline"),
            backgroundColor: props.many && props.on ? ink("action") : "transparent",
          }}
        >
          <If when={props.many}>
            <Image
              accessible={false}
              src={tick}
              style={{
                width: t.space[16],
                height: t.space[16],
                tintColor: ink("onAction"),
                opacity: props.on ? 1 : 0,
                transform: [{ scale: props.on ? 1 : 0 }],
                transitionProperty: "transform, opacity",
                transitionDuration: speed(),
              }}
            />
          </If>
          <If when={!props.many}>
            <View
              class="rounded-full"
              style={{
                width: t.space[8],
                height: t.space[8],
                backgroundColor: ink("action"),
                transform: [{ scale: props.on ? 1 : 0 }],
                transitionProperty: "transform",
                transitionDuration: speed(),
              }}
            />
          </If>
        </View>
      </If>
    </View>
  );
  const words = (): JSX.Element => (
    <>
      <Text
        style={{
          ...tool.content,
          flexGrow: props.centered ? 0 : 1,
          flexShrink: 1,
          color: ink(props.plain ? "secondary" : "title"),
        }}
      >
        {props.label}
      </Text>
      <If when={!!props.note && !props.centered}>
        <Text style={{ ...t.type.caption, color: ink(props.verdict === "right" ? "success" : "secondary") }}>
          {props.note}
        </Text>
      </If>
    </>
  );
  return (
    <If
      when={props.many}
      else={
        <Radio
          {...shared}
          testID={props.id}
          accessibilityLabel={name()}
          checked={props.on}
          disabled={props.locked}
          onChange={(e) => {
            if (e.checked) props.onChange(true);
          }}
          style={{ ...style(), ...(props.centered ? { flexGrow: 1, flexBasis: 0 } : {}) }}
          hoverStyle={hover()}
          activeStyle={active()}
          focusVisibleStyle={focused()}
        >
          {box()}
          {words()}
        </Radio>
      }
    >
      <Checkbox
        {...shared}
        testID={props.id}
        accessibilityLabel={name()}
        checked={props.on}
        disabled={props.locked}
        onChange={(e) => props.onChange(e.checked)}
        style={style()}
        hoverStyle={hover()}
        activeStyle={active()}
        focusVisibleStyle={focused()}
        indicator={box()}
      >
        {words()}
      </Checkbox>
    </If>
  );
}

const claim = "访问顺序不变时，给 FIFO 多加页框，缺页不会变多。";

export function Judge() {
  const { checked } = useTask();
  const value = signal(-1);
  const aim = signal(-1);
  const x = createAnimatedValue(0);
  const lifted = signal(false);
  const reach = t.space[48];
  const right = 1;
  const home = () => {
    lifted.set(false);
    aim.set(-1);
    if (reduced()) x.set(0);
    else void settle(x, 0);
  };
  // The sentence itself can be pushed to the side of its answer.
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !checked() && Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy),
    onPanResponderGrant: () => {
      lifted.set(true);
      void x.stop();
    },
    onPanResponderMove: (_, g) => {
      x.set(g.dx);
      aim.set(g.dx <= -reach ? 0 : g.dx >= reach ? 1 : -1);
    },
    onPanResponderRelease: () => {
      if (aim() >= 0) value.set(aim());
      home();
    },
    onPanResponderTerminate: home,
    onPanResponderTerminationRequest: () => false,
  });
  const verdict = (i: number): Verdict =>
    !checked() ? undefined : i === right ? "right" : value() === i ? "wrong" : undefined;
  return (
    <Bench
      id="judge"
      title="判断"
      task="这句话对吗？"
      status={
        checked()
          ? (value() === right ? "判断正确。" : "判断错了。") +
            "讲义里的访问序列就是反例，3 个页框缺页 9 次，4 个缺页 10 次。"
          : value() < 0
            ? "点一个答案，或把这句话拖向一边"
            : "检查前可以改"
      }
      ready={value() >= 0}
      checked={checked()}
      passed={value() === right}
      onCheck={() => checked.set(true)}
      onRetry={() => {
        checked.set(false);
        value.set(-1);
      }}
    >
      {() => (
        <View style={{ gap: t.space[12] }}>
          <View {...pan.panHandlers} testID="judge-claim" style={{ zIndex: 1, transform: [{ translateX: x }] }}>
            <View
              class="justify-center"
              style={{
                minHeight: scaled(96),
                paddingHorizontal: compact() ? t.space[16] : t.space[24],
                paddingVertical: t.space[16],
                cursor: checked() ? "default" : lifted() ? "grabbing" : "grab",
                borderRadius: t.radius.control,
                borderCurve: "continuous",
                backgroundColor: tint("tile"),
                boxShadow: depth(lifted() ? "lift" : "rest"),
                transitionProperty: "box-shadow",
                transitionDuration: respond(),
              }}
            >
              <Text style={{ ...tool.content, textAlign: "center", color: ink("title") }}>{claim}</Text>
            </View>
          </View>
          <RadioGroup axis="horizontal" accessibilityLabel={claim} class="flex-row" style={{ gap: t.space[12] }}>
            {["对", "不对"].map((label, i) => (
              <Tile
                id={"judge-" + i}
                label={label}
                centered
                on={value() === i}
                aimed={aim() === i}
                locked={checked()}
                verdict={verdict(i)}
                note={checked() ? (i === right ? "正确答案" : value() === i ? "你的选择" : "") : ""}
                onChange={() => value.set(i)}
              />
            ))}
          </RadioGroup>
        </View>
      )}
    </Bench>
  );
}

const next = ["从磁盘读入这一页", "触发缺页异常", "挑一页换出", "把存在位改成 1"];

export function Single() {
  const { checked } = useTask();
  const value = signal(-1);
  const right = 1;
  const task = "处理器查到页表项，发现存在位是 0。它接着做什么？";
  return (
    <Bench
      id="single"
      title="单选"
      task={task}
      status={
        checked()
          ? value() === right
            ? "答对了。处理器只报告问题，后面交给内核。"
            : "这件事由内核来做。处理器先要把问题报告给它。"
          : value() < 0
            ? "选一项"
            : "检查前可以改"
      }
      ready={value() >= 0}
      checked={checked()}
      passed={value() === right}
      onCheck={() => checked.set(true)}
      onRetry={() => {
        checked.set(false);
        value.set(-1);
      }}
    >
      {() => (
        <RadioGroup axis="vertical" accessibilityLabel={task} style={{ gap: t.space[8] }}>
          {next.map((label, i) => (
            <Tile
              id={"single-" + i}
              label={label}
              on={value() === i}
              locked={checked()}
              verdict={!checked() ? undefined : i === right ? "right" : value() === i ? "wrong" : undefined}
              note={
                !checked() ? "" : i === right ? (value() === i ? "答对了" : "正确答案") : value() === i ? "你的选择" : ""
              }
              onChange={() => value.set(i)}
            />
          ))}
        </RadioGroup>
      )}
    </Bench>
  );
}

const fields = ["页框号", "页内偏移", "存在位", "虚拟页号", "脏位"];
const stored = [0, 2, 4];

export function Multiple() {
  const { checked } = useTask();
  const chosen = signal<number[]>([]);
  const passed = () => chosen().length === stored.length && stored.every((i) => chosen().includes(i));
  const status = () => {
    if (!checked()) return chosen().length ? "已选 " + chosen().length + " 项，再点一次取消" : "可以选多项";
    if (passed()) return "全对。偏移原样保留，虚拟页号用来找到这一项。";
    const missed = stored.filter((i) => !chosen().includes(i)).length;
    const extra = chosen().filter((i) => !stored.includes(i)).length;
    return [missed && "漏了 " + missed + " 项", extra && "多了 " + extra + " 项"].filter(Boolean).join("，") + "。";
  };
  return (
    <Bench
      id="multiple"
      title="多选"
      task="单级页表的一个页表项里，通常存着哪些信息？"
      status={status()}
      ready={chosen().length > 0}
      checked={checked()}
      passed={passed()}
      dirty={chosen().length > 0}
      onClear={() => chosen.set([])}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {() => (
        <View style={{ gap: t.space[8] }}>
          {fields.map((label, i) => {
            const on = () => chosen().includes(i);
            const right = stored.includes(i);
            return (
              <Tile
                id={"multiple-" + i}
                label={label}
                many
                on={on()}
                locked={checked()}
                verdict={!checked() ? undefined : right ? "right" : on() ? "wrong" : undefined}
                note={!checked() ? "" : right ? (on() ? "选对了" : "漏选") : on() ? "多选" : ""}
                onChange={(yes) =>
                  chosen.set(yes ? [...chosen().filter((n) => n !== i), i] : chosen().filter((n) => n !== i))
                }
              />
            );
          })}
        </View>
      )}
    </Bench>
  );
}
