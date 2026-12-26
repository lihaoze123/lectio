import { Text, View, keymap, platform, reduceMotion, signal } from "nsh";
import { Action, StepActions } from "../ui/design/button";
import { Modes } from "../ui/design/samples";
import { Heading, Note, Paragraph, Section } from "../ui/design/type";
import { compact, ink, quietMotion, reduced, t, type } from "../ui/design/theme";
import { Checkpoint } from "./practice";

export function Interactions(props: { page: string; shortcuts: boolean }) {
  return (
    <View style={{ gap: t.gap.section }}>
      <If when={props.page === "actions"}>
        <Actions shortcuts={props.shortcuts} />
      </If>
      <If when={props.page === "choice"}>
        <Choices shortcuts={props.shortcuts} />
      </If>
    </View>
  );
}

function StepKeys(props: { previous: () => void; next: () => void; reset: () => void }) {
  keymap.bind({ left: props.previous, right: props.next, home: props.reset }, { when: "notEditing" });
  return <></>;
}

function Actions(props: { shortcuts: boolean }) {
  const step = signal(0);
  const sequence = [1, 2, 3, 4, 1, 2, 5];
  const last = () => step() === sequence.length - 1;
  const previous = () => step.set(Math.max(0, step() - 1));
  const next = () => step.set(Math.min(sequence.length - 1, step() + 1));
  const reset = () => step.set(0);
  const width = signal(0);
  const narrow = () => width() < t.container.sequence;
  return (
    <>
      <If when={platform.desktop && props.shortcuts}>
        <StepKeys previous={previous} next={next} reset={reset} />
      </If>
      <Heading title="按钮与动效" label="交互组件" />
      <View
        testID="step-sample"
        onLayout={(e) => width.set(e.bounds.size.width)}
        style={{
          backgroundColor: ink("experiment"),
          borderRadius: t.radius.experiment,
          borderCurve: "continuous",
          gap: t.gap.action,
          paddingHorizontal: narrow() ? t.space[12] : t.space[24],
          paddingVertical: t.space[16],
        }}
      >
        <View class="flex-row items-center justify-between">
          <Text style={{ ...t.type.navSelected, color: ink("body") }}>访问序列</Text>
          <Action id="press-reset" label="重置" icon="reset" disabled={!step()} onPress={reset} />
        </View>
        <View
          class="flex-row items-center justify-center self-center w-full"
          style={{ maxWidth: t.container.sequence }}
        >
          {sequence.map((page, i) => (
            <View class="items-center justify-center flex-1" style={{ gap: t.gap.label }}>
              <Text
                style={{
                  ...type().title,
                  fontVariant: "tabular-nums",
                  color: ink(i === step() ? "onSelected" : "secondary"),
                  fontWeight: i === step() ? t.weight.bold : t.weight.regular,
                }}
              >
                {page}
              </Text>
              <View
                style={{
                  width: t.space[16],
                  height: t.space[4],
                  borderRadius: t.radius.small,
                  borderCurve: "continuous",
                  backgroundColor: i === step() ? ink("action") : "transparent",
                }}
              />
            </View>
          ))}
        </View>
        <View
          class="items-center justify-between"
          style={{ flexDirection: narrow() ? "column" : "row", gap: t.gap.inline, marginTop: t.space[8] }}
        >
          <Text
            testID="press-result"
            accessibilityLiveRegion="polite"
            style={{ ...t.type.nav, color: ink("body"), fontVariant: "tabular-nums" }}
          >
            第 {step() + 1} 步，访问页面 {sequence[step()]}。
          </Text>
          <StepActions id="press" first={!step()} last={last()} previous={previous} next={next} />
        </View>
      </View>
      <Section title="按压反馈">
        <Paragraph markdown="按住“下一步”，松开才会前进。移出按钮再松开即可取消。" />
        <If when={platform.desktop && !compact()}>
          <Note>用左右方向键切换步骤，按 Home 回到开头。</Note>
        </If>
      </Section>
      <Section title="动效偏好">
        <Modes
          id="motion"
          label="预览动效"
          labels={["跟随系统", "减少动态"]}
          value={quietMotion() ? 1 : 0}
          choose={(i) => quietMotion.set(i === 1)}
        />
        <Note>
          {reduceMotion()
            ? "系统已开启减少动态。"
            : reduced()
              ? "只改变颜色，按钮不下沉。"
              : "按下 " +
                t.motion.pressIn +
                " ms，下沉 " +
                t.component.primary.travel +
                " px，回位 " +
                t.motion.release +
                " ms。"}
        </Note>
      </Section>
    </>
  );
}

function Choices(props: { shortcuts: boolean }) {
  return (
    <>
      <Heading title="选择与反馈" label="交互组件" />
      <Checkpoint shortcuts={props.shortcuts} />
    </>
  );
}
