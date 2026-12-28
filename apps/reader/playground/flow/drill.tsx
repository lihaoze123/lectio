import { Scroll, Text, View, batch, signal, untracked } from "nsh";
import { Action } from "../../src/ui/design/button";
import { FinishMark } from "../../src/ui/design/choice";
import { Disclosure } from "../../src/ui/design/disclosure";
import { ink, t, tool, type } from "../../src/ui/design/theme";
import { Paragraph } from "../../src/ui/design/type";
import { empty, filled, passed, slip } from "../compose/judge";
import { QuestionPart, read } from "../compose/lesson";
import { lessons } from "../compose/lessons.generated";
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
import { outcome, type Answer, type Flow } from "./course";
import { isTold, type Quiz } from "./quizzes";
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

type Held = Parameters<typeof QuestionPart>[0]["held"];
// The question itself. Its little program runs as long as it is on the page.
function Body(props: { id: string; quiz: Quiz; held: Held }) {
  const { quiz } = props;
  return <QuestionPart id={props.id} reading={read(props.id, lessons[quiz.file])} task={quiz.task} held={props.held} />;
}
// A wrong blank keeps what was filled in. What belongs there is said below.
function Fits(props: { task: Quiz["task"] }) {
  return (
    <Text testID="answers" style={{ ...tool.content, color: ink("title") }}>
      {"正确答案：" + (props.task.blanks ?? []).map((b) => b.answer).join("，")}
    </Text>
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
    const step = flow.owner(q().id);
    return step && isPoint(step) && step.lesson ? step : undefined;
  };
  const blank = () => round().answers.filter((x) => empty(x.given)).length;
  const given = () => filled(q().task, a().given);
  function proceed() {
    if (exam || a().checked) flow.advance();
    else if (given()) flow.check();
  }
  const pick = (i: number) => () => {
    const option = q().task.options?.[i];
    if (option && !a().checked) flow.answer({ given: [option.id] });
  };
  const keys = { escape: flow.leave, enter: proceed, "1": pick(0), "2": pick(1), "3": pick(2), "4": pick(3) };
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
        {(at) => {
          // It stays this question while the next one is already on its way.
          const i = untracked(at);
          const quiz = untracked(round).questions[i];
          const { task } = quiz;
          const mine = () => round().answers[i];
          const good = () => passed(task, mine().given);
          const held: Held = {
            given: () => mine().given,
            set: (value) => flow.answer({ given: value }),
            checked: () => mine().checked,
            check: proceed,
            final: true,
          };
          return (
            <Arrive>
              <Scroll testID="question-scroll" class="flex-1" keyboardShouldPersistTaps="handled">
                <Column top={top()} bottom={t.space[24]}>
                  <View style={{ gap: t.gap.block }}>
                    <View style={{ gap: t.gap.inline }}>
                      <Text testID="question" role="header" style={{ ...type().heading, color: ink("title") }}>
                        {task.label}
                      </Text>
                      <If when={isTold(quiz)}>
                        <Caption>写给自己看，不算对错。</Caption>
                      </If>
                    </View>
                    <Body id="ask" quiz={quiz} held={held} />
                    <If when={!exam && !mine().checked && !!task.hint}>
                      <View style={{ gap: t.gap.label }}>
                        <Disclosure open={mine().hint}>
                          <Text testID="hint" style={{ ...tool.content, color: ink("body") }}>
                            {task.hint ?? ""}
                          </Text>
                        </Disclosure>
                        <If when={!mine().hint}>
                          <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                            <Action id="ask-hint" label="提示" onPress={() => flow.answer({ hint: true })} />
                          </View>
                        </If>
                      </View>
                    </If>
                    <Disclosure open={mine().checked}>
                      <View style={{ gap: t.gap.label }} accessibilityLiveRegion="polite">
                        <If when={isTold(quiz)}>
                          <Caption>参考说法</Caption>
                        </If>
                        <If when={!!task.blanks && !good() && !empty(mine().given)}>
                          <Fits task={task} />
                        </If>
                        <Text testID="reason" style={{ ...tool.content, color: ink("body") }}>
                          {(good() || empty(mine().given) || isTold(quiz) ? task.right : (slip(task, mine().given) ?? task.wrong ?? task.right)) ?? ""}
                        </Text>
                        <If when={!good() && !isTold(quiz) && !!lesson()}>
                          <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                            <Action id="explain" label="看讲解" popup onPress={() => explain.set(true)} />
                          </View>
                        </If>
                      </View>
                    </Disclosure>
                  </View>
                </Column>
              </Scroll>
            </Arrive>
          );
        }}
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
              <Action id="give-up" size="large" label={isTold(q()) ? "直接看参考" : "不会做"} onPress={flow.giveUp} />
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
            variant={exam && !last() && !given() ? "secondary" : "primary"}
            swapLabel
            disabled={!exam && !a().checked && !given()}
            label={
              exam ? (last() ? "交卷" : given() ? "下一题" : "先跳过") : a().checked ? "继续" : isTold(q()) ? "对照一下" : "检查"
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

// A question that is owed, with what was answered and what is right.
function Owed(props: { id: string; quiz: Quiz; answer: Answer }) {
  const { quiz, answer } = props;
  const open = signal(false);
  // Drawn when it is first wanted, and kept while it closes.
  const drawn = signal(false);
  const held: Held = { given: () => answer.given, set: () => {}, checked: () => true, check: () => {}, final: true };
  return (
    <View>
      <Row
        id={props.id}
        title={quiz.task.label}
        expanded={open()}
        onPress={() => batch(() => { drawn.set(true); open.set(!open()); })}
      />
      <Disclosure open={open()}>
        <View style={{ paddingHorizontal: t.space[12], paddingTop: t.space[8], paddingBottom: t.space[24], gap: t.gap.paragraph }}>
          <If when={drawn()}>
            <Body id={props.id + "-shown"} quiz={quiz} held={held} />
          </If>
          <View style={{ gap: t.gap.label }}>
            <If when={!!quiz.task.blanks && !empty(answer.given)}>
              <Fits task={quiz.task} />
            </If>
            <Text style={{ ...tool.content, color: ink("body") }}>{quiz.task.right ?? ""}</Text>
          </View>
        </View>
      </Disclosure>
    </View>
  );
}

function Result(props: { flow: Flow }) {
  const { flow } = props;
  const round = flow.round()!;
  const outcomes = round.questions.map((q, i) => outcome(q, round.answers[i]));
  const graded = outcomes.filter((o) => o !== undefined).length;
  const right = outcomes.filter((o) => o === "right" || o === "hinted").length;
  const again = round.questions.flatMap((q, i) =>
    outcomes[i] === "wrong" || outcomes[i] === "unsure" ? [{ q, a: round.answers[i] }] : [],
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
                {again.map(({ q, a }, i) => (
                  <Owed id={"again-" + i} quiz={q} answer={a} />
                ))}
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
            <Title>{flow.examTitle()}</Title>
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
