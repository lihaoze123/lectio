// Steps in one groove, in the order of how much. The white thumb goes to a press, or
// follows a drag and settles in the nearest step.
import { PanResponder, Text, View, createAnimatedValue, effect, signal, type Signal } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { stepped } from "./feel";
import { glide, respond } from "./motion";
import { compact, depth, ink, reduced, ring, scaled, t, tint } from "./theme";
import { joined, tr } from "../words";

// Its own component, so choosing never rebuilds the groove under a moving finger.
export function Scale(props: { id: string; label: string; levels: readonly string[]; width: () => number; value: Signal<number>; locked: () => boolean }) {
  const { levels } = props;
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
      else void glide(at, v * step);
    }
    last = v;
    measured = step;
  });
  const along = (g: { dx: number; dy: number }) => (stacked() ? g.dy : g.dx);
  const across = (g: { dx: number; dy: number }) => (stacked() ? g.dx : g.dy);
  const follow = (d: number) => {
    const p = Math.max(0, Math.min((levels.length - 1) * size(), from + d));
    at.set(p);
    const to = Math.round(p / size());
    if (to !== props.value()) stepped();
    props.value.set(to);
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
    <View {...pan.panHandlers} testID={props.id + "-groove"}>
      <RadioGroup
        axis={stacked() ? "vertical" : "horizontal"}
        accessibilityLabel={props.label}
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
              boxShadow: depth(dragging() ? "lift" : "rest"),
              transform: [stacked() ? { translateY: at } : { translateX: at }],
            }}
          />
        </If>
        {levels.map((label, i) => (
          <View
            onTouchStart={() => {
              origin = i;
            }}
            style={{ width: w(), height: h() }}
          >
            <Radio
              testID={props.id + "-" + i}
              accessibilityLabel={joined(label, tr("design.level", { n: i + 1, all: levels.length }))}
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
              focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
            >
              <Bars count={levels.length} level={i} on={props.value() === i} />
              <Text
                style={{
                  ...t.type.control,
                  flexShrink: 1,
                  textAlign: stacked() ? "left" : "center",
                  color: ink(props.value() === i ? "title" : "body"),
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
function Bars(props: { count: number; level: number; on: boolean }) {
  return (
    <View accessible={false} class="flex-row items-end" style={{ gap: t.space[4], height: t.space[16] }}>
      {Array.from({ length: props.count }, (_, i) => (
        <View
          style={{
            width: t.space[4],
            height: t.space[8] + i * t.space[4],
            borderRadius: t.optical.limit,
            backgroundColor: i > props.level ? tint("divider") : ink(props.on ? "action" : "outline"),
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
        />
      ))}
    </View>
  );
}
