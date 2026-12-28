import { PanResponder, Text, View, signal } from "nsh";
import { Button } from "nsh/base";
import { teach } from "../../src/ui/design/motion";
import { ink, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Bench, inside, scaled, useTask, type Box } from "./kit";

// Phrases wrap as the sentence does. Answers name phrases, never coordinates.
const phrases = [
  "程序读地址 8205，",
  "处理器先查 TLB，",
  "没有找到，",
  "再查页表，",
  "发现存在位为 0，",
  "于是触发缺页异常。",
  "内核挑出一个页框，",
  "从磁盘读入这一页，",
  "再更新页表。",
  "程序重新执行这条指令，",
  "这次命中。",
];
const answer = [6, 7, 8];

export function MarkText() {
  const { checked } = useTask();
  const marked = signal<number[]>([]);
  const boxes: Box[] = [];
  const passed = () => marked().length === answer.length && answer.every((i) => marked().includes(i));
  const paint = (i: number, on: boolean) => {
    if (marked().includes(i) === on) return;
    marked.set(on ? [...marked(), i] : marked().filter((n) => n !== i));
  };
  const at = (x: number, y: number) => boxes.findIndex((b) => b && inside(b, x, y));
  let origin = { x: 0, y: 0 };
  let before: number[] = [];
  let brush: boolean | undefined;
  function sweep(x: number, y: number) {
    const i = at(x, y);
    if (i < 0) return;
    // The first phrase decides whether this stroke paints or rubs out.
    brush ??= !marked().includes(i);
    paint(i, brush);
  }
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !checked() && Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy),
    onPanResponderGrant: () => {
      before = marked();
      brush = undefined;
    },
    onPanResponderMove: (_, g) => sweep(origin.x + g.dx, origin.y + g.dy),
    onPanResponderTerminate: () => marked.set(before),
    onPanResponderTerminationRequest: () => false,
  });
  const status = () => {
    if (checked()) {
      if (passed()) return "全对。硬件只报告问题，这三件事由内核完成。";
      const missed = answer.filter((i) => !marked().includes(i)).length;
      const extra = marked().filter((i) => !answer.includes(i)).length;
      return [missed && "漏了 " + missed + " 处", extra && "多了 " + extra + " 处"].filter(Boolean).join("，") + "。";
    }
    return marked().length ? "已标 " + marked().length + " 处，再划一次可擦掉" : "点一句，或横着划过几句";
  };
  return (
    <Bench
      id="mark"
      title="标记"
      task="标出操作系统做的事。"
      status={status()}
      ready={marked().length > 0}
      checked={checked()}
      passed={passed()}
      dirty={marked().length > 0}
      onClear={() => marked.set([])}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {() => (
        <View class="flex-row flex-wrap" testID="mark-text" {...pan.panHandlers}>
          {phrases.map((text, i) => {
            const on = () => marked().includes(i);
            const missed = () => checked() && !on() && answer.includes(i);
            const wrong = () => checked() && on() && !answer.includes(i);
            return (
              <View
                onLayout={(e) => {
                  const { origin: o, size } = e.bounds;
                  boxes[i] = { x: o.x, y: o.y, w: size.width, h: size.height };
                }}
                onTouchStart={(e) => {
                  origin = {
                    x: (boxes[i]?.x ?? 0) + e.locationX,
                    y: (boxes[i]?.y ?? 0) + e.locationY,
                  };
                }}
              >
              <Button
                testID={"mark-" + i}
                accessibilityLabel={
                  text + (on() ? "已标记" : "未标记") + (missed() ? "，漏标" : wrong() ? "，不该标" : "")
                }
                selected={on()}
                disabled={checked()}
                onPress={() => paint(i, !on())}
                class="justify-center"
                style={{ minHeight: scaled(44), cursor: "text", borderRadius: t.radius.small }}
                hoverStyle={{ backgroundColor: checked() || on() ? "transparent" : ink("hover") }}
                focusVisibleStyle={{ boxShadow: ring() }}
              >
                <View
                  accessible={false}
                  class="absolute"
                  style={{
                    pointerEvents: "none",
                    left: 0,
                    right: 0,
                    top: scaled(12),
                    bottom: scaled(8),
                    borderRadius: t.radius.small,
                    backgroundColor: tint("marker"),
                    transformOrigin: "left center",
                    transform: [{ scaleX: on() ? 1 : 0 }],
                    transitionProperty: "transform",
                    transitionDuration: teach(),
                  }}
                />
                <Text
                  style={{
                    ...tool.content,
                    color: ink(wrong() ? "error" : "title"),
                    textDecorationLine: wrong() ? "line-through" : missed() || !checked() ? "underline" : "none",
                    textDecorationStyle: missed() || wrong() ? "solid" : "dotted",
                    textDecorationColor: missed() || wrong() ? undefined : ink("outline"),
                    textUnderlineOffset: t.space[4],
                  }}
                >
                  {text}
                </Text>
              </Button>
              </View>
            );
          })}
        </View>
      )}
    </Bench>
  );
}
