import { PanResponder, Text, View, colorScheme, createAnimatedValue, effect, signal, type Signal } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { respond, glide } from "../../ui/design/motion";
import { compact, ink, reduced, ring, t, tint } from "../../ui/design/theme";
import { Bench, scaled, useTask } from "./kit";

const levels = [
  ["还讲不清", "先对照两条队列，只看第一次不同的那一步。"],
  ["能讲，要看图", "下次先合上图讲一遍，再打开核对。"],
  ["能讲，还能举例", "过几天换一个访问序列，再讲一次。"],
] as const;

// Three steps in one groove. The white thumb goes to a press, or follows a drag
// and settles in the nearest step. None of the three is a wrong answer.
export function Rate() {
  const { checked } = useTask();
  const value = signal(-1);
  return (
    <Bench
      id="rate"
      title="自评"
      task="FIFO 多了页框，缺页反而可能变多。你能给同学讲清原因吗？"
      status={
        checked() ? levels[value()][1] : value() < 0 ? "点一档，或按住拖过去" : "按现在的感觉选，没有对错"
      }
      ready={value() >= 0}
      checked={checked()}
      labels={["就这一档", "改一改"]}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {(width) => <Groove width={width} value={value} locked={checked} />}
    </Bench>
  );
}

// Its own component, so choosing never rebuilds the groove under a moving finger.
function Groove(props: { width: () => number; value: Signal<number>; locked: () => boolean }) {
  const inset = t.optical.limit;
  const stacked = () => compact();
  const w = () => (stacked() ? props.width() : props.width() / levels.length);
  const h = () => scaled(stacked() ? 56 : 88);
  const size = () => (stacked() ? h() : w());
  const at = createAnimatedValue(Math.max(0, props.value()) * size());
  const dragging = signal(false);
  let last = props.value();
  let measured = size();
  let origin = 0;
  let from = 0;
  effect(() => {
    const v = props.value();
    const step = size();
    if (dragging()) return;
    if (v >= 0) {
      // The first choice appears in place. Later ones travel.
      if (last < 0 || step !== measured || reduced()) at.set(v * step);
      // No spring: it would carry the thumb out of the groove.
      else glide(at, v * step);
    }
    last = v;
    measured = step;
  });
  const along = (g: { dx: number; dy: number }) => (stacked() ? g.dy : g.dx);
  const across = (g: { dx: number; dy: number }) => (stacked() ? g.dx : g.dy);
  const follow = (d: number) => {
    const p = Math.max(0, Math.min((levels.length - 1) * size(), from + d));
    at.set(p);
    props.value.set(Math.round(p / size()));
  };
  let before = -1;
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !props.locked() && Math.abs(along(g)) > t.space[4] && Math.abs(along(g)) >= Math.abs(across(g)),
    onPanResponderGrant: () => {
      before = props.value();
      from = origin * size();
      dragging.set(true);
      void at.stop();
    },
    onPanResponderMove: (_, g) => follow(along(g)),
    onPanResponderRelease: () => dragging.set(false),
    onPanResponderTerminate: () => {
      props.value.set(before);
      dragging.set(false);
    },
    onPanResponderTerminationRequest: () => false,
  });
  return (
    <View {...pan.panHandlers} testID="rate-groove">
      <RadioGroup
        axis={stacked() ? "vertical" : "horizontal"}
        accessibilityLabel="现在的把握"
        style={{
          flexDirection: stacked() ? "column" : "row",
          borderRadius: t.radius.control + inset,
          borderCurve: "continuous",
          backgroundColor: tint("well"),
        }}
      >
        <If when={props.value() >= 0}>
          <View
            accessible={false}
            class="absolute"
            style={{
              pointerEvents: "none",
              left: inset,
              top: inset,
              width: w() - 2 * inset,
              height: h() - 2 * inset,
              borderRadius: t.radius.control,
              borderCurve: "continuous",
              backgroundColor: tint("thumb"),
              boxShadow: t.pilot.shadow[colorScheme()][dragging() ? "lift" : "rest"],
              transform: [stacked() ? { translateY: at } : { translateX: at }],
            }}
          />
        </If>
        {levels.map(([label], i) => (
          <View
            onTouchStart={() => {
              origin = i;
            }}
            style={{ width: w(), height: h() }}
          >
            <Radio
              testID={"rate-" + i}
              accessibilityLabel={label + "，第 " + (i + 1) + " 档，共 " + levels.length + " 档"}
              checked={props.value() === i}
              disabled={props.locked()}
              onChange={(e) => {
                if (e.checked) props.value.set(i);
              }}
              class="items-center w-full h-full"
              style={{
                flexDirection: stacked() ? "row" : "column",
                justifyContent: stacked() ? "flex-start" : "center",
                gap: stacked() ? t.space[12] : t.space[8],
                paddingHorizontal: t.space[12],
                borderRadius: t.radius.control,
                borderCurve: "continuous",
                cursor: props.locked() ? "default" : dragging() ? "grabbing" : "pointer",
              }}
              focusVisibleStyle={{ boxShadow: ring() }}
            >
              <Bars level={i} on={props.value() === i} />
              <Text
                style={{
                  ...t.type.control,
                  flexShrink: 1,
                  textAlign: stacked() ? "left" : "center",
                  color: ink(props.value() === i ? "title" : props.locked() ? "secondary" : "body"),
                }}
              >
                {label}
              </Text>
            </Radio>
          </View>
        ))}
      </RadioGroup>
    </View>
  );
}

// Height carries the order, so the three words need no numbers.
function Bars(props: { level: number; on: boolean }) {
  return (
    <View accessible={false} class="flex-row items-end" style={{ gap: t.space[4], height: t.space[16] }}>
      {levels.map((_, i) => (
        <View
          style={{
            width: t.space[4],
            height: t.space[8] + i * t.space[4],
            borderRadius: t.optical.limit,
            backgroundColor: i > props.level ? ink("pressed") : ink(props.on ? "action" : "outline"),
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
        />
      ))}
    </View>
  );
}
