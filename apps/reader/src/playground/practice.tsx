import {
  Text,
  View,
  signal,
  keymap,
  fontScale,
  platform,
  createMotion,
  createAnimatedValue,
  type AnimatedNode,
} from "nsh";
import { Button } from "nsh/base";
import { Icon } from "../ui/icons";
import { sample } from "../lab/sample.generated";
import { Action } from "../ui/design/button";
import { ChoiceList } from "../ui/design/choice";
import { Paragraph } from "../ui/design/type";
import { compact, hit, ink, reduced, ring, t, type } from "../ui/design/theme";

// NSH removes these bindings when this specimen is hidden by the menu
// or unmounted. The embedded exercise keeps normal scrolling.
function PracticeKeys(props: {
  move: (start: number) => void;
  submit: () => void;
  explain: (visible: boolean) => void;
}) {
  keymap.bind(
    {
      down: () => props.move(0),
      up: () => props.move(1),
      enter: () => props.submit(),
      right: () => props.explain(true),
      left: () => props.explain(false),
    },
    { when: "notEditing" },
  );
  return <></>;
}

const trace = sample.blocks.find((block) => block.kind === "fifo")!;
const lastStep = trace.sequence.length;
const misses3 = trace.three[lastStep].misses;
const misses4 = trace.four[lastStep].misses;

const comparison = "缺页从 " + misses3 + " 次增至 " + misses4 + " 次";

function AnswerDetail(props: {
  label: string;
  description: string;
  showCounts?: boolean;
  preview?: boolean;
  open: boolean;
  toggle: () => void;
}) {
  return (
    <View
      testID={props.preview ? undefined : "answer-feedback"}
      accessibilityLiveRegion="polite"
      class="self-start"
      style={{ maxWidth: "100%" }}
    >
      <Button
        testID={props.preview ? "answer-peek" : "answer-why"}
        expanded={props.open}
        accessibilityLabel={props.description}
        onPress={props.toggle}
        class="flex-row items-center"
        style={{
          paddingLeft: compact() ? t.space[8] : t.space[12],
          paddingRight: compact() ? t.space[4] : t.space[12],
          gap: compact() ? t.gap.label : t.gap.inline,
          minHeight: hit(t.component.primary.height),
          borderRadius: t.radius.control,
          borderCurve: "continuous",
          transitionProperty: "background-color",
          transitionDuration: reduced() ? 0 : t.motion.fast,
        }}
        hoverStyle={{ backgroundColor: ink("hover") }}
        activeStyle={{ backgroundColor: ink("pressed") }}
        focusVisibleStyle={{ boxShadow: ring() }}
      >
        <View
          style={{
            transform: [{ rotate: props.open ? "90deg" : "0deg" }],
            transitionProperty: "transform",
            transitionDuration: reduced() ? 0 : t.motion.fast,
          }}
        >
          <Icon name="right" size={t.component.icon.inline} />
        </View>
        <Text style={{ ...t.type.control, color: ink("title") }}>{props.label}</Text>
        <If when={props.showCounts}>
          <Text
            testID="answer-count"
            style={{ ...t.type.caption, color: ink("secondary"), flexShrink: 1, fontVariant: "tabular-nums" }}
          >
            缺页 {misses3} → {misses4} 次
          </Text>
        </If>
      </Button>
    </View>
  );
}

function AccessMark(props: { fault: boolean; highlight?: boolean }) {
  const land =
    props.fault && props.highlight && !reduced()
      ? createMotion({
          enter: {
            keyframes: { scaleY: [0, 1], opacity: [0, 1] },
            delay: t.motion.pressIn,
            duration: t.motion.normal - t.motion.pressIn,
            easing: "easeOut",
          },
        })
      : undefined;
  return (
    <View
      class="w-full justify-center items-center"
      style={{ height: t.type.control.lineHeight * fontScale() }}
    >
      <View
        class="w-full"
        style={{
          transformOrigin: "center bottom",
          transform: land?.transform,
          opacity: land?.opacity,
          height: props.fault ? t.space[16] : t.space[4],
          maxWidth: props.fault ? t.space[24] : t.space[8],
          borderRadius: t.radius.small,
          borderCurve: "continuous",
          backgroundColor: ink(!props.fault ? "outline" : props.highlight ? "action" : "pressed"),
          boxShadow: props.fault
            ? "inset 0 -" + t.optical.step + "px 0 " + ink(props.highlight ? "actionEdge" : "outline")
            : undefined,
        }}
      />
    </View>
  );
}

// Each column is one access, so the reader can verify a fault without
// switching to the interactive figure. Totals come from the same trace.
function Evidence(props: { prediction: boolean; visible: boolean; opacity: AnimatedNode; width: number }) {
  // Budget four em for the row label, three for the total, and two thirds per tabular digit.
  const gaps = 2 * t.gap.inline + (lastStep - 1) * t.space[4];
  const short = () => props.width - gaps < (7 + (lastStep * 2) / 3) * t.type.control.fontSize * fontScale();
  return (
    <View
      testID="answer-proof"
      accessibilityElementsHidden={!props.visible}
      ref={(node) => node.reveal({ vertical: "nearest", animated: !reduced() })}
      style={{
        gap: t.gap.inline,
        paddingBottom: t.space[16],
        opacity: props.opacity,
        pointerEvents: props.visible ? "auto" : "none",
      }}
    >
      <View
        class="flex-row items-center"
        style={{ gap: short() ? t.gap.label : t.gap.inline }}
        accessible
        accessibilityLabel={
          "按顺序访问页面" +
          trace.sequence.join("、") +
          "。三个页框缺页" +
          misses3 +
          "次，四个页框缺页" +
          misses4 +
          "次。"
        }
      >
        <View style={{ gap: t.gap.inline }}>
          {(short() ? ["页号", "3 框", "4 框"] : ["页号", "3 个页框", "4 个页框"]).map((label, i) => (
            <Text style={{ ...t.type.control, color: ink(i === 0 ? "secondary" : "body") }}>{label}</Text>
          ))}
        </View>
        <View class="flex-row flex-1" style={{ gap: t.space[4] }}>
          {trace.sequence.map((page, i) => (
            <View
              class="flex-1 items-center"
              testID={"answer-column-" + (i + 1)}
              hoverStyle={{ backgroundColor: ink("hover") }}
              activeStyle={{ backgroundColor: ink("pressed") }}
              style={{
                gap: t.gap.inline,
                borderRadius: t.radius.small,
                borderCurve: "continuous",
                transitionProperty: "background-color",
                transitionDuration: reduced() ? t.motion.reduced : t.motion.fast,
              }}
            >
              <Text
                style={{
                  ...(i + 1 === lastStep ? t.type.navSelected : t.type.nav),
                  fontVariant: "tabular-nums",
                  color: ink(i + 1 === lastStep ? "onSelected" : "secondary"),
                }}
              >
                {page}
              </Text>
              {[trace.three, trace.four].map((frames) => (
                <AccessMark fault={frames[i + 1].outcome === "fault"} highlight={i + 1 === lastStep} />
              ))}
            </View>
          ))}
        </View>
        <View class="items-end" style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.control, color: ink("secondary") }}>缺页</Text>
          {[misses3, misses4].map((n, i) => (
            <Text
              style={{
                ...t.type.navSelected,
                fontVariant: "tabular-nums",
                color: ink(i ? "onSelected" : "body"),
              }}
            >
              {n} 次
            </Text>
          ))}
        </View>
      </View>
      <View testID="answer-legend" class="flex-row items-center" style={{ gap: t.gap.paragraph }}>
        {["缺页", "命中"].map((label, i) => (
          <View class="flex-row items-center" style={{ gap: t.gap.label }}>
            <View style={{ width: t.space[16] }}>
              <AccessMark fault={i === 0} />
            </View>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>{label}</Text>
          </View>
        ))}
      </View>
      <If when={!props.prediction}>
        <Paragraph markdown="最后再读第 5 页时，三个页框里还有它。用四个页框时，它刚被换出，多了一次缺页。这就是 Belady 异常。" />
      </If>
    </View>
  );
}

export function Checkpoint(props: {
  shortcuts?: boolean;
  onReplay?: () => void;
  item?: { prompt: string; options: string[]; correct: number };
}) {
  const prediction = !!props.onReplay;
  const peek = signal(false);
  const correct = props.item?.correct ?? 1;
  const question =
    props.item?.prompt ?? (prediction ? "再读第 5 页，哪边会缺页？" : "页框越多，FIFO 缺页就越少吗？");
  const options =
    props.item?.options ?? (prediction ? ["三个页框", "四个页框"] : ["一定会减少", "不一定，可能增加"]);
  const width = signal(0);
  const value = signal<number | null>(null);
  const checked = signal(false);
  const disclosure = signal<"closed" | "open" | "closing">("closed");
  const open = () => disclosure() === "open";
  const opacity = createAnimatedValue(0);
  function explain(visible: boolean) {
    if (!checked() || visible === open()) return;
    if (visible) props.onReplay?.();
    const target = visible ? 1 : 0;
    if (reduced()) {
      opacity.set(target);
      disclosure.set(visible ? "open" : "closed");
      return;
    }
    // Only the illustration stays mounted during its exit. Reopening reverses
    // the current fade, and an interrupted exit cannot hide the new example.
    disclosure.set(visible ? "open" : "closing");
    void opacity.timing(target, { duration: t.motion.fast, easing: "easeOut" }).then(({ finished }) => {
      if (!visible && finished && disclosure() === "closing") disclosure.set("closed");
    });
  }
  function commit() {
    if (checked()) {
      explain(false);
      peek.set(false);
      checked.set(false);
      value.set(null);
    } else if (value() !== null) checked.set(true);
  }

  function move(initial: number) {
    if (checked()) return;
    const selected = value();
    value.set(selected === null ? initial : 1 - selected);
  }

  return (
    <View
      testID="checkpoint"
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{ gap: compact() ? t.gap.inline : t.gap.paragraph, maxWidth: t.container.sequence }}
    >
      <If when={platform.os === "linux" && props.shortcuts}>
        <PracticeKeys move={move} submit={commit} explain={explain} />
      </If>
      <View
        class="flex-row items-center justify-between flex-wrap"
        style={{ columnGap: t.gap.inline, rowGap: t.gap.label }}
      >
        <Text
          testID="answer-question"
          style={{ ...type().body, fontWeight: t.weight.medium, color: ink("title") }}
        >
          {question}
        </Text>
        <If when={prediction}>
          <Text accessibilityLabel="练习不计入掌握度" style={{ ...t.type.caption, color: ink("secondary") }}>
            不计分
          </Text>
        </If>
      </View>
      <ChoiceList
        id="answer"
        prompt={question}
        options={options}
        value={value()}
        correctIndex={checked() ? correct : undefined}
        onSelect={(i) => value.set(i)}
      />
      <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
        <View class="flex-1">
          <If when={prediction && !checked()}>
            <AnswerDetail
              preview
              label={peek() ? "收起结论" : "直接看结论"}
              description={peek() ? "收起结论" : "直接看结论，不提交作答"}
              open={peek()}
              toggle={() => {
                if (!peek()) props.onReplay?.();
                peek.set(!peek());
              }}
            />
          </If>
          <If when={!prediction && !checked()}>
            <Text
              style={{
                ...t.type.nav,
                color: ink("secondary"),
                paddingLeft: compact() ? t.space[8] : t.space[12],
              }}
            >
              练习不计入掌握度
            </Text>
          </If>
          <If when={checked()}>
            <AnswerDetail
              label={prediction ? "查看轨迹" : "看反例"}
              description={
                (value() === correct ? "答对了" : "回答错误，正确答案是" + options[correct]) +
                "。" +
                comparison +
                (prediction ? "。查看完整访问轨迹" : "。查看反例")
              }
              showCounts={
                !prediction && width() >= 2 * t.hit.touch + 13 * t.type.control.fontSize * fontScale()
              }
              open={open()}
              toggle={() => explain(!open())}
            />
          </If>
        </View>
        <Action
          id="answer-commit"
          swapLabel
          size="large"
          icon={checked() ? "reset" : "check"}
          variant={checked() ? "quiet" : "primary"}
          label={checked() ? "再试一次" : "检查答案"}
          disabled={value() === null}
          onPress={commit}
        />
      </View>
      <If when={prediction && (checked() || peek())}>
        <View
          ref={(node) => node.reveal({ vertical: "nearest", animated: !reduced() })}
          style={{ marginTop: t.gap.inline, paddingBottom: open() ? 0 : t.gap.paragraph }}
          accessibilityLiveRegion="polite"
        >
          <Paragraph
            id="lecture-finish"
            prose
            markdown="第 12 步，三个页框里还有第 5 页，四个页框却刚把它换走。多一个页框，缺页反而从 9 次增至 10 次。这就是 **Belady 异常**。"
          />
        </View>
      </If>
      <If when={disclosure() !== "closed"}>
        <Evidence prediction={prediction} visible={open()} opacity={opacity} width={width()} />
      </If>
    </View>
  );
}
