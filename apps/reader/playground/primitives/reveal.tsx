import { PanResponder, Text, View, createAnimatedValue, signal } from "nsh";
import { glide } from "../../src/ui/design/motion";
import { compact, depth, ink, over, t, tint, tool, scaled } from "../../src/ui/design/theme";
import { Bench } from "../../src/primitives/kit";

const lines = [
  ["命中", "10 + 100 = 110 ns"],
  ["未命中", "10 + 100 + 100 =\u00a0210\u00a0ns"],
  ["平均", "0.9 × 110 + 0.1 × 210"],
  ["结果", "120 ns"],
] as const;

// A sheet laid over a worked example. Pull it down to read one more line, or
// push it back up to think again.
export function Reveal() {
  const shown = signal(0);
  const dragging = signal(false);
  const row = () => scaled(compact() ? 56 : 48);
  const lip = t.hit.touch;
  const y = createAnimatedValue(0);
  let from = 0;
  const stopAt = (n: number) => {
    shown.set(n);
    // The sheet has a top and a bottom edge to stop at. A spring would run past them.
    void glide(y, n * row(), "medium");
  };
  const clamp = (v: number) => Math.max(0, Math.min(lines.length * row(), v));
  let travelled = 0;
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > t.space[4] && Math.abs(g.dy) >= Math.abs(g.dx),
    onPanResponderGrant: () => {
      from = shown() * row();
      travelled = 0;
      dragging.set(true);
      void y.stop().then((at) => {
        if (!dragging()) return;
        from = at.value;
        y.set(clamp(from + travelled));
      });
    },
    onPanResponderMove: (_, g) => {
      travelled = g.dy;
      y.set(clamp(from + g.dy));
    },
    onPanResponderRelease: (_, g) => {
      dragging.set(false);
      stopAt(Math.round(clamp(from + g.dy) / row()));
    },
    onPanResponderTerminate: () => {
      dragging.set(false);
      stopAt(shown());
    },
    onPanResponderTerminationRequest: () => false,
  });
  const done = () => shown() === lines.length;
  return (
    <Bench
      id="reveal"
      title="揭示"
      task="查 TLB 要 10 ns，访问一次内存要 100 ns，TLB 命中率 90%，用单级页表。平均取一次数据要多久？先自己算，再往下看。"
      status={
        done()
          ? "未命中要多访问一次内存，去查页表。"
          : shown()
            ? "已看 " + shown() + " 行，共 " + lines.length + " 行"
            : "把遮纸往下拉，一次看一行"
      }
      ready
      checked={done()}
      labels={["看下一行", "重新遮上"]}
      icons={["next", "reset"]}
      onCheck={() => stopAt(shown() + 1)}
      onRetry={() => stopAt(0)}
    >
      {() => (
        <View
          testID="reveal-board"
          style={{
            height: lines.length * row() + lip,
            overflow: "hidden",
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor: tint("tile"),
            boxShadow: depth("rest"),
          }}
        >
          {lines.map(([name, value], i) => {
            const hidden = () => i >= shown();
            return (
              <View
                testID={"reveal-line-" + i}
                class="flex-row items-center"
                accessible={!hidden()}
                accessibilityLabel={hidden() ? undefined : name + "，" + value}
                accessibilityElementsHidden={hidden()}
                importantForAccessibility={hidden() ? "no-hide-descendants" : "auto"}
                style={{ height: row(), gap: t.space[12], paddingHorizontal: t.space[16] }}
              >
                <Text
                  accessible={false}
                  style={{ ...t.type.nav, width: scaled(48), color: ink("secondary") }}
                >
                  {name}
                </Text>
                <Text
                  accessible={false}
                  style={{
                    ...tool.content,
                    flexShrink: 1,
                    fontVariant: "tabular-nums",
                    fontWeight: i === lines.length - 1 ? t.weight.medium : t.weight.regular,
                    color: ink("title"),
                  }}
                >
                  {value}
                </Text>
              </View>
            );
          })}
          <View
            testID="reveal-cover"
            {...pan.panHandlers}
            class="absolute"
            accessible={false}
            style={{
              left: 0,
              right: 0,
              top: 0,
              height: lines.length * row() + lip,
              cursor: dragging() ? "grabbing" : "grab",
              // Opaque: a translucent cover would show the answer.
              backgroundColor: over("tile", "pressed"),
              boxShadow: depth(dragging() ? "lift" : "rest"),
              transform: [{ translateY: y }],
            }}
          >
            <View testID="reveal-handle" class="items-center justify-center" style={{ height: lip }}>
              <View
                class="rounded-full"
                style={{ width: t.space[32], height: t.space[4], backgroundColor: ink("outline") }}
              />
            </View>
          </View>
        </View>
      )}
    </Bench>
  );
}
