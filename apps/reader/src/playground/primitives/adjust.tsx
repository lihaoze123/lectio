import { Text, View, signal } from "nsh";
import { Slider } from "nsh/base";
import { teach } from "../../ui/design/motion";
import { ink, ring, t, tint } from "../../ui/design/theme";
import { Action } from "../../ui/design/button";
import { Bench, scaled } from "./kit";

const sequence = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
const max = 6;
function faults(frames: number): boolean[] {
  const queue: number[] = [];
  return sequence.map((page) => {
    if (queue.includes(page)) return false;
    if (queue.length === frames) queue.shift();
    queue.push(page);
    return true;
  });
}
const runs = Array.from({ length: max }, (_, i) => faults(i + 1));
const misses = runs.map((run) => run.filter(Boolean).length);

export function Adjust() {
  const frames = signal(2);
  const seen = signal<number[]>([2]);
  const choose = (n: number) => {
    const next = Math.max(1, Math.min(max, Math.round(n)));
    frames.set(next);
    if (!seen().includes(next)) seen.set([...seen(), next]);
  };
  const found = () => seen().includes(3) && seen().includes(4);
  const total = () => misses[frames() - 1];
  const status = () =>
    found() ? "找到了。从 3 个加到 4 个，缺页反而从 9 次变成 10 次。" : "拖动滑块，试过的结果会留在图上";
  return (
    <Bench
      id="adjust"
      title="调节"
      task="用 FIFO 置换，页框一个一个加上去，哪一次缺页反而更多？"
      status={status()}
      checked={found()}
      passed={found()}
    >
      {(width) => {
        const chart = 120;
        const column = () => width() / max;
        const barHeight = (i: number) =>
          (misses[i] / sequence.length) * (chart - scaled(t.type.caption.lineHeight) - t.space[8]);
        const trackInset = () => column() / 2;
        return (
          <View style={{ gap: t.space[16] }}>
            <View class="flex-row items-end" style={{ gap: t.space[8] }}>
              <Text
                testID="adjust-total"
                accessibilityLiveRegion="polite"
                accessibilityLabel={frames() + " 个页框，缺页 " + total() + " 次"}
                style={{
                  ...t.type.regular.title,
                  fontFamily: t.font.latin,
                  fontVariant: "tabular-nums",
                  color: ink("title"),
                }}
              >
                {total()}
              </Text>
              <Text style={{ ...t.type.control, color: ink("secondary"), paddingBottom: t.space[8] }}>
                次缺页，{frames()} 个页框
              </Text>
            </View>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>依次访问的页，蓝色表示缺页</Text>
            <View class="flex-row" style={{ gap: t.space[4], marginTop: -t.space[8] }} accessible={false}>
              {sequence.map((page, i) => (
                <View class="flex-1 items-center" style={{ gap: t.space[4] }}>
                  <View
                    testID={"adjust-access-" + i}
                    class="w-full"
                    style={{
                      height: t.space[24],
                      borderRadius: t.radius.small,
                      borderCurve: "continuous",
                      backgroundColor: runs[frames() - 1][i] ? ink("action") : tint("well"),
                      transitionProperty: "background-color",
                      transitionDuration: teach(),
                    }}
                  />
                  <Text style={{ ...t.type.caption, fontVariant: "tabular-nums", color: ink("secondary") }}>
                    {page}
                  </Text>
                </View>
              ))}
            </View>
            <View>
              <View class="flex-row items-end" style={{ height: chart }}>
                {runs.map((_, i) => {
                  const shown = () => seen().includes(i + 1);
                  const now = () => frames() === i + 1;
                  return (
                    <View class="flex-1 items-center" style={{ gap: t.space[4] }}>
                      <Text
                        style={{
                          ...t.type.caption,
                          fontVariant: "tabular-nums",
                          color: ink(now() ? "title" : "secondary"),
                          opacity: shown() ? 1 : 0,
                        }}
                      >
                        {misses[i]}
                      </Text>
                      <View
                        testID={"adjust-bar-" + (i + 1)}
                        style={{
                          width: Math.min(t.space[48], column() - t.space[12]),
                          height: barHeight(i),
                          transformOrigin: "center bottom",
                          transform: [{ scaleY: shown() ? 1 : t.optical.limit / barHeight(i) }],
                          borderRadius: t.radius.small,
                          borderCurve: "continuous",
                          backgroundColor: now() ? ink("action") : shown() ? ink("outline") : tint("well"),
                          transitionProperty: "transform, background-color",
                          transitionDuration: teach(),
                        }}
                      />
                    </View>
                  );
                })}
              </View>
              <Slider
                testID="adjust-slider"
                accessibilityLabel="页框数"
                min={1}
                max={max}
                step={1}
                value={frames()}
                onChange={(e) => {
                  if (typeof e.value === "number") choose(e.value);
                }}
                trackClass="w-full justify-center"
                trackStyle={{ height: t.hit.touch, paddingHorizontal: trackInset(), cursor: "pointer" }}
                indicatorStyle={{
                  height: t.space[4],
                  borderRadius: t.radius.small,
                  backgroundColor: ink("pressed"),
                }}
                thumbStyle={{
                  width: t.space[24],
                  height: t.space[24],
                  borderRadius: t.space[12],
                  backgroundColor: tint("thumb"),
                  boxShadow: "0 0 0 " + t.optical.step + "px " + ink("outline") + ", " + t.shadow.light.menu,
                  cursor: "grab",
                }}
                focusVisibleStyle={{ boxShadow: ring() }}
                style={{ height: t.hit.touch, borderRadius: t.radius.control, borderCurve: "continuous" }}
              />
              <View class="flex-row items-center">
                {runs.map((_, i) => (
                  <Text
                    accessible={false}
                    class="flex-1"
                    style={{
                      ...(frames() === i + 1 ? t.type.navSelected : t.type.nav),
                      textAlign: "center",
                      fontVariant: "tabular-nums",
                      color: ink(frames() === i + 1 ? "title" : "secondary"),
                    }}
                  >
                    {i + 1}
                  </Text>
                ))}
              </View>
              <Text
                accessible={false}
                style={{ ...t.type.caption, textAlign: "center", marginTop: t.space[4], color: ink("secondary") }}
              >
                页框数
              </Text>
            </View>
            <View class="flex-row justify-center" style={{ gap: t.space[8] }}>
              <Action
                id="adjust-less"
                label="少一个"
                size="large"
                retainAtLimit
                disabled={frames() === 1}
                onPress={() => choose(frames() - 1)}
              />
              <Action
                id="adjust-more"
                label="加一个"
                size="large"
                variant="primary"
                retainAtLimit
                disabled={frames() === max}
                onPress={() => choose(frames() + 1)}
              />
            </View>
          </View>
        );
      }}
    </Bench>
  );
}
