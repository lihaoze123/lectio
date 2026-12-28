import { Scroll, Text, View, signal } from "nsh";
import { Action } from "../../src/ui/design/button";
import { ChoiceList, FinishMark } from "../../src/ui/design/choice";
import { Disclosure } from "../../src/ui/design/disclosure";
import { ink, t, tool, type } from "../../src/ui/design/theme";
import { Paragraph } from "../../src/ui/design/type";
import { Draft } from "../primitives/reflect";
import { Paper } from "./paper";
import {
  Arrive,
  Bar,
  Caption,
  Column,
  Flush,
  Foot,
  Keys,
  Main,
  Panel,
  Progress,
  Row,
  Rows,
  Side,
  Title,
  top,
} from "./parts";
import { isPick, type Flow } from "./course";
import type { Pick } from "./quizzes";
import { isPoint } from "./outline";

export function DrillPage(props: { flow: Flow }) {
  const { flow } = props;
  const round = () => flow.round()!;
  return (
    <If when={!!flow.round()}>
      <If when={!round()?.finished} else={<Result flow={flow} />}>
        <Asking flow={flow} />
      </If>
    </If>
  );
}

function Asking(props: { flow: Flow }) {
  const { flow } = props;
  const round = () => flow.round()!;
  const q = () => round().questions[round().index];
  const a = () => round().answers[round().index];
  const exam = round().kind === "exam";
  const last = () => round().index + 1 === round().questions.length;
  const explain = signal(false);
  const lesson = () => {
    const step = flow.step(q().point);
    return step && isPoint(step) && step.lesson ? step : undefined;
  };
  // The type of a question never changes while it is on the page.
  const p = () => q() as Pick;
  const blank = () => round().answers.filter((x) => x.value === null).length;
  const given = () => (isPick(q()) ? a().value !== null : a().text.trim() !== "");
  function proceed() {
    if (exam || a().checked) flow.advance();
    else if (given()) flow.check();
  }
  const pick = (i: number) => () => {
    if (isPick(q()) && !a().checked && i < p().options.length) flow.answer({ value: i });
  };
  const keys = { escape: flow.leave, enter: proceed, "1": pick(0), "2": pick(1), "3": pick(2), "4": pick(3) };
  const reason = () =>
    a().value === null ? p().explanation : p().feedback[a().value!];
  return (
    <View class="flex-1" testID="drill">
      <If when={!explain()}>
        <Keys map={keys} />
      </If>
      <Column>
        <Flush>
        <Bar
          left={<Action id="drill-close" shell icon="close" iconOnly label="退出，保留进度" onPress={flow.leave} />}
        >
          <Progress
            filled={round().index + (a().checked ? 1 : 0)}
            total={round().questions.length}
            label={"第 " + (round().index + 1) + " 题"}
            count={round().index + 1 + " / " + round().questions.length}
          />
        </Bar>
        </Flush>
      </Column>
      <Each of={[round().index]} key={(i) => i}>
        {() => (
          <Arrive>
            <Scroll testID="question-scroll" class="flex-1">
              <Column top={top()} bottom={t.space[24]}>
                <View style={{ gap: t.gap.block }}>
                  <Text testID="question" role="header" style={{ ...type().heading, color: ink("title") }}>
                    {q().prompt}
                  </Text>
                  <If when={isPick(q())} else={<Telling flow={flow} />}>
                  <ChoiceList
                    id="option"
                    prompt={p().prompt}
                    options={p().options}
                    value={a().value}
                    correctIndex={a().checked ? p().correct : undefined}
                    onSelect={(value) => flow.answer({ value })}
                  />
                  <If when={!exam && !a().checked}>
                    <View style={{ gap: t.gap.label }}>
                      <Disclosure open={a().hint}>
                        <Text testID="hint" style={{ ...tool.content, color: ink("body") }}>
                          {p().hint}
                        </Text>
                      </Disclosure>
                      <If when={!a().hint}>
                        <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                          <Action id="ask-hint" label="提示" onPress={() => flow.answer({ hint: true })} />
                        </View>
                      </If>
                    </View>
                  </If>
                  <Disclosure open={a().checked}>
                    <View style={{ gap: t.gap.label }} accessibilityLiveRegion="polite">
                      <Text testID="reason" style={{ ...tool.content, color: ink("body") }}>
                        {reason()}
                      </Text>
                      <If when={a().value !== p().correct && !!lesson()}>
                        <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                          <Action id="explain" label="看讲解" popup onPress={() => explain.set(true)} />
                        </View>
                      </If>
                    </View>
                  </Disclosure>
                  </If>
                </View>
              </Column>
            </Scroll>
          </Arrive>
        )}
      </Each>
      <If when={exam && last() && blank() > 0}>
        <Column>
          <Caption>{"还有 " + blank() + " 题没做，交卷后按没答对算。"}</Caption>
        </Column>
      </If>
      <Foot>
        <If
          when={exam}
          else={
            <If when={!a().checked}>
              <Side>
              <Action id="give-up" size="large" label={isPick(q()) ? "不会做" : "直接看参考"} onPress={flow.giveUp} />
              </Side>
            </If>
          }
        >
          <Side>
          <Action
            id="previous"
            size="large"
            label="上一题"
            disabled={round().index === 0}
            onPress={flow.goBack}
          />
          </Side>
        </If>
        <Main>
          <Action
            id="proceed"
            variant={exam && !last() && a().value === null ? "secondary" : "primary"}
            swapLabel
            disabled={!exam && !a().checked && !given()}
            label={
              exam ? (last() ? "交卷" : a().value === null ? "先跳过" : "下一题") : a().checked ? "继续" : isPick(q()) ? "检查" : "对照一下"
            }
            onPress={proceed}
          />
        </Main>
      </Foot>
      <Panel open={explain()} title={lesson()?.title ?? ""} close={() => explain.set(false)}>
        <Scroll testID="explained" style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: t.space[24], paddingBottom: t.space[32] }}>
            <Each of={[lesson()].flatMap((x) => (x && explain() ? [x] : []))} key={(x) => x.id}>
              {(point) => <Paper point={point()} />}
            </Each>
          </View>
        </Scroll>
      </Panel>
    </View>
  );
}

// Written first, compared after. Nobody grades it but the reader.
function Telling(props: { flow: Flow }) {
  const { flow } = props;
  const round = () => flow.round()!;
  const q = () => {
    const now = round().questions[round().index];
    return now.kind === "tell" ? now : undefined;
  };
  const a = () => round().answers[round().index];
  return (
    <View style={{ gap: t.gap.paragraph }}>
      <Caption>写给自己看，不算对错。</Caption>
      <Draft
        id="tell"
        label="你的说法"
        value={a().text}
        placeholder="想到什么先写什么"
        height={t.space[48] * 2 + t.space[24]}
        locked={a().checked}
        onChange={(text) => flow.answer({ text })}
      />
      <Disclosure open={a().checked}>
        <View testID="reference" style={{ gap: t.gap.label }}>
          <Caption>参考说法</Caption>
          <Text style={{ ...tool.content, color: ink("title") }}>{q()?.reference ?? ""}</Text>
          <Text style={{ ...tool.content, color: ink("body") }}>{q()?.look ?? ""}</Text>
        </View>
      </Disclosure>
    </View>
  );
}

function Result(props: { flow: Flow }) {
  const { flow } = props;
  const round = flow.round()!;
  const outcomes = round.questions.map((q, i) => flow.outcome(q, round.answers[i]));
  const graded = outcomes.filter((o) => o !== undefined).length;
  const right = outcomes.filter((o) => o === "right" || o === "hinted").length;
  const again = round.questions.flatMap((q, i) =>
    isPick(q) && (outcomes[i] === "wrong" || outcomes[i] === "unsure") ? [{ q, a: round.answers[i] }] : [],
  );
  const goesOn = round.origin === "map" ? "回地图" : "完成";
  return (
    <View class="flex-1" testID="result">
      <Keys map={{ enter: flow.leave, escape: flow.leave }} />
      <Arrive>
        <Scroll class="flex-1">
          <Column top={top() + t.space[48]} bottom={t.space[24]}>
            <View style={{ gap: t.gap.block }}>
              <View style={{ gap: t.gap.inline }}>
                <If when={!again.length}>
                  <FinishMark />
                </If>
                <Title>{again.length ? "答对 " + right + " 题，共 " + graded + " 题" : "全部答对"}</Title>
                <Caption>{again.length ? "下面这些会在下次练习里再出现。" : round.title}</Caption>
              </View>
              <Rows>
                {again.map(({ q, a }, i) => {
                  const open = signal(false);
                  return (
                    <View>
                      <Row
                        id={"again-" + i}
                        title={q.prompt}
                        right={open() ? "收起" : "看答案"}
                        onPress={() => open.set(!open())}
                      />
                      <Disclosure open={open()}>
                        <View style={{ paddingHorizontal: t.space[12], paddingBottom: t.space[16], gap: t.gap.label }}>
                          <Text style={{ ...tool.content, color: ink("title") }}>
                            {"正确答案：" + q.options[q.correct]}
                          </Text>
                          <If when={a.value !== null}>
                            <Caption>{"你选了：" + q.options[a.value ?? 0]}</Caption>
                          </If>
                          <Text style={{ ...tool.content, color: ink("body") }}>{q.explanation}</Text>
                        </View>
                      </Disclosure>
                    </View>
                  );
                })}
              </Rows>
            </View>
          </Column>
        </Scroll>
      </Arrive>
      <Foot>
        <Main>
          <Action id="result-next" variant="primary" label={goesOn} onPress={flow.leave} />
        </Main>
      </Foot>
    </View>
  );
}

export function ExamIntro(props: { flow: Flow }) {
  const { flow } = props;
  const back = () => flow.go("practice");
  return (
    <View class="flex-1" testID="exam-intro">
      <Keys map={{ escape: back }} />
      <Column>
        <Flush>
          <Bar left={<Action id="exam-back" shell icon="back" iconOnly label="返回练习" onPress={back} />} />
        </Flush>
      </Column>
      <Scroll class="flex-1">
        <Column top={top()}>
          <View style={{ gap: t.gap.paragraph }}>
            <Title>{flow.book().exam!.title}</Title>
            <Paragraph
              markdown={
                "一共 " + flow.book().exam!.questions.length + " 题，做完一起看结果。中途没有提示和答案，可以回头改。\n\n结果会记进学习记录，答错的题以后会在练习里再出现。"
              }
            />
          </View>
        </Column>
      </Scroll>
      <Foot>
        <Main>
          <Action id="exam-start" variant="primary" label="开始测验" onPress={flow.exam} />
        </Main>
      </Foot>
    </View>
  );
}
