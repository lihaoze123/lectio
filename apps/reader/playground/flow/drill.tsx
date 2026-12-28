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
import type { Answer, Flow, Route } from "./course";
import { isTold, type Quiz } from "./quizzes";
import type { Exam, Point } from "./outline";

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
  const exam = round().kind === "set";
  const review = round().kind === "review";
  const last = () => round().index + 1 === round().questions.length;
  const explain = signal(false);
  const lesson = () => {
    const point = flow.owner(q().id);
    return point?.lesson ? point : undefined;
  };
  const blank = () => round().answers.filter((x) => empty(x.given)).length;
  const given = () => filled(q().task, a().given);
  const tried = () => !empty(a().given);
  const told = () => isTold(q());
  // Whether it was known has been settled, by the check or by the reader.
  const settled = () => a().checked && a().knew !== undefined;
  // In a review nothing is taken for known before the answer has been seen.
  const hidden = () => review && !a().checked;
  function proceed() {
    if (exam || settled()) flow.advance();
    else if (hidden() && !tried()) flow.look();
    else if (a().checked || !tried()) flow.know();
    else if (given()) flow.check();
  }
  const known = () => (last() ? "会，做完了" : "会，下一题");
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
          right={
            <If when={!exam && round().index > 0}>
              <Action id="previous" shell label="上一题" onPress={flow.goBack} />
            </If>
          }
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
                        <Caption>可以写下来，也可以在心里说一遍。</Caption>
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
                        <If when={!good()}>
                          <View class="flex-row" style={{ marginLeft: -t.component.control.padX, gap: t.gap.inline }}>
                            <If when={!!lesson()}>
                              <Action id="explain" label="看讲解" popup onPress={() => explain.set(true)} />
                            </If>
                            {/* A slip of the hand is not a gap in knowledge. The reader's word counts. */}
                            <If when={mine().knew !== undefined}>
                              <Action
                                id="knew"
                                label={mine().knew ? "其实不会" : "其实我会"}
                                onPress={mine().knew ? flow.giveUp : flow.know}
                              />
                            </If>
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
          <Caption>{"还有 " + blank() + " 题没做，交卷后按不会算。"}</Caption>
        </Column>
      </If>
      <Foot>
        <If
          when={exam}
          else={
            <If when={!settled() && !(hidden() && !tried())}>
              <Side>
              <Action id="give-up" size="large" label={hidden() ? "看答案" : "不会"} onPress={hidden() ? flow.look : flow.giveUp} />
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
            variant={(exam ? !last() && !given() : !settled() && !hidden() && (a().checked || !tried())) ? "secondary" : "primary"}
            swapLabel
            disabled={!exam && !a().checked && tried() && !given()}
            label={
              exam ? (last() ? "交卷" : given() ? "下一题" : "先跳过") : settled() ? "继续" : hidden() && !tried() ? "看答案" : a().checked || !tried() ? known() : told() ? "对照一下" : "检查"
            }
            onPress={proceed}
          />
        </Main>
      </Foot>
      <Explained point={explain() ? lesson() : undefined} close={() => explain.set(false)} />
    </View>
  );
}

// The lesson beside the question, without leaving it.
function Explained(props: { point: Point | undefined; close: () => void }) {
  return (
    <Panel open={!!props.point} title={props.point?.title ?? ""} close={props.close}>
      <Scroll testID="explained" style={{ flexShrink: 1 }}>
        <View style={{ paddingHorizontal: t.space[24], paddingBottom: t.space[32] }}>
          <Each of={[props.point].flatMap((x) => (x ? [x] : []))} key={(x) => x.id}>
            {(point) => <Paper point={point()} />}
          </Each>
        </View>
      </Scroll>
    </Panel>
  );
}

// A question that is owed, with what was answered and what is right.
function Owed(props: { id: string; quiz: Quiz; answer: Answer; point: Point; explain: () => void }) {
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
        hint={props.point.title}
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
            <If when={!!props.point.lesson}>
              <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                <Action id={props.id + "-explain"} label="看讲解" popup onPress={props.explain} />
              </View>
            </If>
          </View>
        </View>
      </Disclosure>
    </View>
  );
}

function Result(props: { flow: Flow }) {
  const round = props.flow.round()!;
  return round.kind === "set" ? <SetResult {...props} /> : <Known {...props} />;
}

// The way through a list of what is not known: read each, then be asked once more.
// Read or not, a point stays on the list until the reader knows it.
export function onward(flow: Flow, points: Point[], list: Route, back: Route | undefined) {
  const lessons = points.filter((p) => p.lesson);
  const trail = { points: lessons.map((p) => p.id), back: list };
  const unread = lessons.find((p) => flow.own().said[p.id] === "unknown");
  if (unread) return { label: unread === lessons[0] ? "从这些学起" : "接着学", later: "先不学", go: () => flow.open(unread, trail) };
  if (!points.length) return undefined;
  return { label: points.length > 1 ? "再做这几个" : "再做一题", later: "先不做", go: () => flow.retest(points, back) };
}
export function Unsure(props: { flow: Flow; points: Point[]; list: Route }) {
  const { flow } = props;
  return (
    <Rows>
      {props.points.map((point) => (
        <Row
          id={"learn-" + point.id}
          title={point.title}
          right={!point.lesson ? "样张没写讲义" : flow.own().said[point.id] === "reread" ? "看过了" : undefined}
          trailing={!!point.lesson}
          onPress={() => {
            const trail = { points: props.points.filter((p) => p.lesson).map((p) => p.id), back: props.list };
            if (point.lesson) flow.open(point, trail);
            else flow.show(point);
          }}
        />
      ))}
    </Rows>
  );
}

// What there is to learn, not how many were right.
function Known(props: { flow: Flow }) {
  const { flow } = props;
  const round = flow.round()!;
  const list = flow.route();
  const points = flow.unknown(round);
  const next = onward(flow, points, list, round.back);
  const home = round.back ? "完成" : "回地图";
  const go = next?.go ?? flow.leave;
  return (
    <View class="flex-1" testID="result">
      <Keys map={{ enter: go, escape: flow.leave }} />
      <Arrive>
        <Scroll class="flex-1">
          <Column top={top() + t.space[48]} bottom={t.space[24]}>
            <View style={{ gap: t.gap.block }}>
              <View style={{ gap: t.gap.inline }}>
                <If when={!points.length}>
                  <FinishMark />
                </If>
                <Title>{points.length ? "这 " + points.length + " 个还不会" : "都会了"}</Title>
                <If when={!points.length}>
                  <Caption>{round.title}</Caption>
                </If>
              </View>
              <Unsure flow={flow} points={points} list={list} />
            </View>
          </Column>
        </Scroll>
      </Arrive>
      <Foot>
        <If when={!!next}>
          <Side>
            <Action id="result-leave" size="large" label={round.back ? (next?.later ?? home) : home} onPress={flow.leave} />
          </Side>
        </If>
        <Main>
          <Action id="result-next" variant="primary" label={next?.label ?? home} onPress={go} />
        </Main>
      </Foot>
    </View>
  );
}

// It stays as it was handed in, and is what the set opens with from then on.
function SetResult(props: { flow: Flow }) {
  const { flow } = props;
  const round = flow.round()!;
  const list = flow.route();
  const wrong = round.questions.flatMap((q, i) => (passed(q.task, round.answers[i].given) ? [] : [{ q, a: round.answers[i] }]));
  const total = round.questions.length;
  const next = onward(flow, flow.unknown(round), list, list);
  const go = next?.go ?? flow.leave;
  const explain = signal<Point | undefined>(undefined);
  return (
    <View class="flex-1" testID="result">
      <If when={!explain()}>
        <Keys map={{ enter: go, escape: flow.leave }} />
      </If>
      <Arrive>
        <Scroll class="flex-1">
          <Column top={top() + t.space[48]} bottom={t.space[24]}>
            <View style={{ gap: t.gap.block }}>
              <View style={{ gap: t.gap.inline }}>
                <If when={!wrong.length}>
                  <FinishMark />
                </If>
                <Title>{wrong.length ? "答对 " + (total - wrong.length) + " 题，共 " + total + " 题" : "全部答对"}</Title>
                <Caption>{round.title}</Caption>
              </View>
              <Rows>
                {wrong.map(({ q, a }, i) => {
                  const point = flow.owner(q.id)!;
                  return <Owed id={"again-" + i} quiz={q} answer={a} point={point} explain={() => explain.set(point)} />;
                })}
              </Rows>
              <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
                <Action
                  id="set-again"
                  label="整套重做"
                  onPress={() => flow.route.set({ page: "set", id: round.id.slice("set-".length) })}
                />
              </View>
            </View>
          </Column>
        </Scroll>
      </Arrive>
      <Foot>
        <If when={!!next}>
          <Side>
            <Action id="result-leave" size="large" label="完成" onPress={flow.leave} />
          </Side>
        </If>
        <Main>
          <Action id="result-next" variant="primary" label={next?.label ?? "完成"} onPress={go} />
        </Main>
      </Foot>
      <Explained point={explain()} close={() => explain.set(undefined)} />
    </View>
  );
}

export function SetIntro(props: { flow: Flow; set: Exam }) {
  const { flow, set } = props;
  const back = () => flow.go("practice");
  return (
    <View class="flex-1" testID="set-intro">
      <Keys map={{ escape: back }} />
      <Column>
        <Flush>
          <Bar left={<Action id="set-back" shell icon="back" iconOnly label="返回练习" onPress={back} />} />
        </Flush>
      </Column>
      <Scroll class="flex-1">
        <Column top={top()}>
          <View style={{ gap: t.gap.paragraph }}>
            <Title>{set.title}</Title>
            <Paragraph
              markdown={
                (set.note ? set.note + "\n\n" : "") +
                "一共 " + set.questions.length + " 题，做完一起看结果。中途没有提示和答案，可以跳过，也可以回头改。"
              }
            />
          </View>
        </Column>
      </Scroll>
      <Foot>
        <Main>
          <Action id="set-start" variant="primary" label="开始" onPress={() => flow.openSet(set)} />
        </Main>
      </Foot>
    </View>
  );
}
