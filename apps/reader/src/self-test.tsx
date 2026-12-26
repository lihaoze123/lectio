import { signal, Text, View, token, type ViewRef } from "nsh";
import { Practice, type Question, type ResultView } from "reader-native";
import type { sample } from "./lab/sample.generated";
import { Action } from "./ui/controls";
import { Choices } from "./ui/choices";
import { compact, material, type as fonts, type Scale } from "./ui/theme";

type Item = Extract<(typeof sample.blocks)[number], { kind: "assessment" }>;

export function SelfTest(props: {
  item: Item;
  review: () => void;
  scale: Scale;
  register: (focus: () => void) => void;
}) {
  const item = props.item;
  const question: Question = {
    id: item.id,
    target: item.target,
    prompt: item.prompt,
    options: [...item.options],
    explanation: item.explanation,
  };
  const choice = signal<number | null>(null);
  const last = signal<ResultView | null>(null);
  const phase = signal<"loading" | "answer" | "saving" | "result" | "error">("loading");
  const message = signal("");
  let first: ViewRef;
  let retry: ViewRef;
  let reload: ViewRef;
  const focus = () => {
    if (phase() === "answer") first?.focus();
    if (phase() === "result") retry?.focus();
    if (phase() === "error") reload?.focus();
  };
  props.register(focus);
  async function restore() {
    phase.set("loading");
    try {
      const saved = await Practice.latest(question);
      last.set(saved);
      phase.set(saved ? "result" : "answer");
    } catch {
      message.set("无法读取本地记录，请检查记录文件后重试。");
      phase.set("error");
    }
  }
  async function submit() {
    const index = choice();
    if (index === null || phase() !== "answer") return;
    phase.set("saving");
    try {
      const saved = await Practice.submit(question, index, last()?.attempt ?? 0);
      last.set(saved);
      phase.set("result");
    } catch {
      message.set("无法确认提交结果，请重新读取本地记录。");
      phase.set("error");
    }
    requestAnimationFrame(focus);
  }
  void restore();
  return (
    <View class="border-t border-border pt-6">
      <Text
        testID="quiz-title"
        class="text-foreground"
        style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: fonts.section() }}
      >
        课后自测
      </Text>
      <Text testID="quiz-notice" class="mt-1 text-muted-foreground text-sm">
        正式测评，提交后会在本机记录答案和得分。
      </Text>
      <Text
        testID="quiz-prompt"
        class="mt-6 text-foreground"
        style={{
          fontSize: fonts.body(props.scale),
          lineHeight: fonts.leading(props.scale),
          fontWeight: "500",
        }}
      >
        {question.prompt}
      </Text>
      {/* Keep the question stationary when the controls give way to the longer
          explanation. Larger text can still grow beyond this minimum. */}
      <View style={{ minHeight: (compact() ? 244 : 192) + Math.max(0, props.scale) * 48 }}>
        <If when={phase() === "loading"}>
          <Text class="mt-2 text-muted-foreground">正在读取记录</Text>
        </If>
        <If when={phase() === "error"}>
          <Text testID="quiz-error" accessibilityLiveRegion="polite" class="mt-4 text-destructive">
            {message()}
          </Text>
          <View class="self-start mt-2">
            <Action
              id="reload"
              buttonRef={(v) => {
                reload = v;
              }}
              text="重新读取"
              label="重新读取"
              icon="reset"
              action={restore}
            />
          </View>
        </If>
        <If when={phase() === "answer" || phase() === "saving"}>
          <Choices
            register={(node) => {
              first = node;
            }}
            prompt={question.prompt}
            labels={question.options.map((o) => o.text)}
            selected={choice()}
            choose={choice.set}
            disabled={phase() === "saving"}
          />
          <View class="self-start mt-4">
            <Action
              primary
              id="submit"
              text={phase() === "saving" ? "正在保存" : "提交答案"}
              label="提交答案"
              icon="next"
              disabled={choice() === null || phase() !== "answer"}
              action={submit}
            />
          </View>
        </If>
        <If when={phase() === "result"}>
          <Text
            testID="result"
            accessibilityLiveRegion="polite"
            class="mt-4 font-semibold text-base"
            style={{ color: last()?.correct ? material.positive() : token("destructive") }}
          >
            {last()?.correct ? "回答正确" : "回答有误"}
          </Text>
          <Text testID="last-answer" class="mt-1 text-muted-foreground text-sm">
            第 {last()?.attempt} 次作答，选择了“{question.options[last()?.choice ?? 0].text}”
          </Text>
          <Text
            testID="explanation"
            class="mt-3 text-secondary-foreground"
            style={{ fontSize: fonts.body(props.scale), lineHeight: fonts.leading(props.scale) }}
          >
            {question.explanation}
          </Text>
          <View class="flex-row mt-4 gap-2">
            <Action id="review" text="回到推演" label="回到推演" icon="demo" action={props.review} />
            <Action
              id="retry"
              buttonRef={(node) => {
                retry = node;
              }}
              text="再做一次"
              label="再做一次"
              icon="reset"
              action={() => {
                choice.set(null);
                phase.set("answer");
                requestAnimationFrame(focus);
              }}
            />
          </View>
        </If>
      </View>
    </View>
  );
}
