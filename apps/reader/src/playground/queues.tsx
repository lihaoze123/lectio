import { Disclosure } from "../ui/design/disclosure";
import { Text, View, colorScheme, fontScale, signal } from "nsh";
import { Button } from "nsh/base";
import { Icon } from "../ui/icons";
import { Phrases } from "../ui/design/type";
import { sample } from "../lab/sample.generated";
import { respond } from "../ui/design/motion";
import { depth, ink, reduced, ring, t, type } from "../ui/design/theme";

const trace = sample.blocks.find((block) => block.kind === "fifo")!;
const rows = [
  { count: 3, frames: trace.three },
  { count: 4, frames: trace.four },
] as const;

// The small figures are fixed observations, independent of later scrubbing in the main demonstration.
export function QueueSnapshot(props: { step: 7 | 8 | 9 | 11 }) {
  const step = props.step;
  const width = signal(0);
  // Reserve four pages in both rows. Use a shorter outcome only when the full
  // label would wrap, keeping the two outcomes in the same column.
  const gaps = 2 * t.gap.intro + 3 * t.gap.label;
  const labels = () => (step === 11 ? 4 : 10) * t.type.control.fontSize * fontScale();
  const fits = (side: number) => width() >= 4 * side + labels() + gaps;
  const size = () => (fits(t.space[32]) ? t.space[32] : t.space[24]);
  const dark = () => colorScheme() === "dark";
  const paper = () => t.fifo.paper[colorScheme()];
  return (
    <View
      testID={"queues-" + step}
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{ gap: t.gap.inline, maxWidth: t.container.sequence }}
    >
      {rows.map(({ count, frames }) => {
        const frame = frames[step];
        const label = count + " 个页框";
        const total = "缺页 " + frame.misses + " 次";
        const hit = frame.outcome === "hit";
        const action = hit ? "命中" : "换出";
        const pageNumber = hit ? trace.sequence[step - 1] : frames[step - 1].queue[0];
        const outcome = action + "第 " + pageNumber + " 页";
        return (
          <View
            class="flex-row items-center flex-wrap"
            accessible
            role="image"
            accessibilityLabel={
              label +
              "，从队首到队尾是" +
              frame.queue.join("、") +
              (step !== 11 ? "，" + outcome + "，" + total : "")
            }
            testID={"snapshot-" + step + "-" + count}
            style={{ columnGap: t.gap.intro, rowGap: t.gap.label }}
          >
            <View>
              <Text style={{ ...t.type.control, color: ink("body") }}>{label}</Text>
              <If when={step !== 11}>
                <Text
                  testID={"snapshot-total-" + step + "-" + count}
                  style={{ ...t.type.caption, color: ink("secondary"), fontVariant: "tabular-nums" }}
                >
                  {total}
                </Text>
              </If>
            </View>
            <View class="flex-row" style={{ gap: t.gap.label, width: 4 * size() + 3 * t.gap.label }}>
              {frame.queue.map((page) => {
                const pigment = t.fifo.pages[page as keyof typeof t.fifo.pages];
                return (
                  <View
                    class="items-center justify-center"
                    style={{
                      width: size(),
                      minHeight: size() + t.space[4],
                      borderRadius: t.radius.small,
                      borderCurve: "continuous",
                      backgroundColor: dark() ? pigment.darkPaper : pigment.paper,
                      backgroundImage: "linear-gradient(135deg, " + paper().lit + ", " + paper().shade + ")",
                      boxShadow: depth("rest"),
                    }}
                  >
                    <Text
                      style={{
                        ...t.type.control,
                        fontFamily: t.font.latin,
                        fontWeight: t.weight.strong,
                        color: dark() ? pigment.darkInk : pigment.ink,
                      }}
                    >
                      {page}
                    </Text>
                  </View>
                );
              })}
            </View>
            <If when={step !== 11}>
              <Text
                testID={"outcome-" + step + "-" + count}
                style={{ ...t.type.nav, color: ink("secondary") }}
              >
                {fits(t.space[24]) ? outcome : action + " " + pageNumber}
              </Text>
            </If>
          </View>
        );
      })}
    </View>
  );
}

const observations = [
  { step: 7, parts: ["读第 5 页，", "换出谁？"] },
  { step: 8, parts: ["读第 1 页，", "哪边命中？"] },
  { step: 9, parts: ["读第 2 页，", "追平了吗？"] },
] as const;

export function Walkthrough(props: { seek: (step: number) => void; position?: number }) {
  return (
    <View testID="linked-steps" style={{ maxWidth: t.container.sequence }}>
      {observations.map(({ step, parts }) => {
        const open = signal(false);
        const label = "第 " + step + " 步";
        const prompt = () =>
          props.position !== undefined && props.position >= step
            ? [step === 7 ? "回看两队的换出页" : step === 8 ? "回看哪队命中" : "对照两队缺页次数"]
            : parts;
        return (
          <View>
            <Button
              testID={"observation-" + step}
              expanded={open()}
              accessibilityLabel={label + "，" + prompt().join("")}
              onPress={() => {
                if (!open()) props.seek(step);
                open.set(!open());
              }}
              class="flex-row items-center"
              style={{
                minHeight: t.hit.touch,
                paddingVertical: t.space[8],
                marginHorizontal: -t.space[8],
                paddingHorizontal: t.space[8],
                gap: t.gap.intro,
                borderRadius: t.radius.control,
                borderCurve: "continuous",
                transitionProperty: "background-color",
                transitionDuration: respond(),
              }}
              hoverStyle={{ backgroundColor: ink("hover") }}
              activeStyle={{ backgroundColor: ink("pressed") }}
              focusVisibleStyle={{ boxShadow: ring() }}
            >
              <Text
                testID={"observation-label-" + step}
                style={{
                  ...type().body,
                  color: ink("onSelected"),
                  fontWeight: t.weight.medium,
                  fontVariant: "tabular-nums",
                }}
              >
                {label}
              </Text>
              <View class="flex-1" style={{ pointerEvents: "none" }}>
                <Phrases id={"prompt-" + step} parts={prompt()} />
              </View>
              <View
                style={{
                  transform: [{ rotate: open() ? "90deg" : "0deg" }],
                  transitionProperty: "transform",
                  transitionDuration: respond(),
                }}
              >
                <Icon name="right" size={t.component.icon.inline} ink="muted-foreground" />
              </View>
            </Button>
            <Disclosure open={open()}>
              <View
                ref={(node) => node.reveal({ vertical: "nearest", animated: !reduced() })}
                style={{ paddingBottom: t.gap.paragraph, paddingTop: t.gap.label }}
              >
                <QueueSnapshot step={step} />
              </View>
            </Disclosure>
          </View>
        );
      })}
    </View>
  );
}
