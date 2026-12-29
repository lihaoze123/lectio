import { Keyboard, Scroll, Text, View, effect, signal, untracked, type ViewRef } from "nsh";
import { pad } from "../../src/ui/design/row";
import { Action } from "../../src/ui/design/button";
import { Tap, outline } from "../../src/ui/design/tap";
import { Mark } from "../../src/ui/design/choice";
import { afterwards, wave } from "../../src/ui/design/motion";
import { Block, Named, Tile, Tiles, Turn, half, third } from "./blocks";
import { Disclosure } from "../../src/ui/design/disclosure";
import { compact, ink, reduced, t, tint, tool, type } from "../../src/ui/design/theme";
import { sentence } from "../../src/ui/design/type";
import { inWords, empty, filled, passed, slip } from "../compose/judge";
import { QuestionPart, read } from "../compose/lesson";
import { lessons } from "../compose/lessons.generated";
import { Paper } from "./paper";
import { Arrive, Bar, Caption, Column, Flush, Foot, Keys, Main, Panel, Progress, Side, Title, near, top } from "./parts";
import type { Answer, Flow, Route, Scored } from "./course";
import { isTold, type Quiz } from "./quizzes";
import { sectionsOf, type Exam, type Point } from "./outline";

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
      {(props.task.path ? "正确走法：" : "正确答案：") + inWords(props.task)}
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
  // What the buttons at the foot say and do. Every state of a question is one line here.
  type Go = { label: string; go: () => void; quiet?: boolean; disabled?: boolean };
  const buttons = (): { main: Go; side?: Go } => {
    if (exam) return { main: { label: last() ? "交卷" : given() ? "下一题" : "先跳过", go: flow.advance, quiet: !last() && !given() } };
    const { checked, knew } = a();
    const known: Go = { label: last() ? "会，做完了" : "会，下一题", go: flow.know, quiet: true };
    const unknown: Go = { label: "不会", go: flow.giveUp };
    const look: Go = { label: "看答案", go: flow.look };
    // The check has settled it, or the reader has.
    if (checked && knew !== undefined) return { main: { label: "继续", go: flow.advance } };
    if (checked) return { main: known, side: unknown };
    // In a review nothing is taken for known before the answer has been seen.
    if (!tried()) return review ? { main: look } : { main: known, side: unknown };
    return { main: { label: isTold(q()) ? "对照一下" : "检查", go: flow.check, disabled: !given() }, side: review ? look : unknown };
  };
  const proceed = () => {
    const { main } = buttons();
    if (!main.disabled) main.go();
  };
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
          // The answer may come up under the keyboard or below the edge. It is what one asked for.
          let said: ViewRef | undefined;
          let checked = untracked(mine).checked;
          effect(() => {
            const now = mine().checked;
            if (now && !checked) {
              Keyboard.dismiss();
              requestAnimationFrame(() => said?.reveal({ vertical: "nearest", animated: !reduced() }));
            }
            checked = now;
          });
          const why = afterwards(() => mine().checked && !isTold(quiz) && !good() && !empty(mine().given));
          const held: Held = {
            given: () => mine().given,
            set: (value) => flow.answer({ given: value }),
            checked: () => mine().checked,
            check: proceed,
            final: true,
          };
          return (
            <Arrive snug={near()}>
              <Scroll testID="question-scroll" class={near() ? "" : "flex-1"} style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
                <Column top={top()} bottom={t.space[24]}>
                  <View style={{ gap: t.gap.block }}>
                    <View style={{ gap: t.gap.inline }}>
                      <Text testID="question" role="header" style={{ ...type().heading, color: ink("title") }}>
                        {sentence(task.label)}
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
                            {sentence(task.hint ?? "")}
                          </Text>
                        </Disclosure>
                        <If when={!mine().hint}>
                          <View class="self-start" style={{ marginLeft: -pad() }}>
                            <Action id="ask-hint" snug label="提示" onPress={() => flow.answer({ hint: true })} />
                          </View>
                        </If>
                      </View>
                    </If>
                    <Disclosure open={mine().checked}>
                      <View ref={(node) => { said = node; }} style={{ gap: t.gap.label, opacity: why }} accessibilityLiveRegion="polite">
                        <If when={isTold(quiz)}>
                          <Caption>参考说法</Caption>
                        </If>
                        <If when={task.path ? empty(mine().given) : (!!task.blanks || !!task.pieces) && !good() && !empty(mine().given)}>
                          <Fits task={task} />
                        </If>
                        <Text testID="reason" style={{ ...tool.content, color: ink("body") }}>
                          {sentence((good() || empty(mine().given) || isTold(quiz) ? task.right : (slip(task, mine().given) ?? task.wrong ?? task.right)) ?? "")}
                        </Text>
                        <If when={!good()}>
                          <View class="flex-row" style={{ marginLeft: -pad(), gap: t.gap.inline }}>
                            <If when={!!lesson()}>
                              <Action id="explain" snug label="看讲解" popup onPress={() => explain.set(true)} />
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
            <If when={!!buttons().side}>
              <Side>
              <Action id="give-up" snug size="large" label={buttons().side?.label ?? ""} onPress={() => buttons().side?.go()} />
              </Side>
            </If>
          }
        >
          <Side>
          <Action
            id="previous"
            snug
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
            variant={buttons().main.quiet ? "secondary" : "primary"}
            swapLabel
            disabled={!!buttons().main.disabled}
            label={buttons().main.label}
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

// One small square for each question of a set. Filled is right, hollow is not.
// Before it is handed in, dark gray says only that something was answered.
export function Marks(props: { count: number; scores?: Scored[] }) {
  const missed = (i: number) => props.scores?.[i] === "wrong" || props.scores?.[i] === "blank";
  const face = (i: number) => {
    const score = props.scores?.[i];
    return score === "right" ? ink("action") : score === "given" ? ink("secondary") : missed(i) ? "transparent" : ink("pressed");
  };
  return (
    <View accessible={false} class="flex-row flex-wrap" style={{ gap: t.space[4], pointerEvents: "none" }}>
      {Array.from({ length: props.count }, (_, i) => (
        <View
          style={{
            width: t.space[8],
            height: t.space[8],
            borderRadius: t.optical.limit,
            backgroundColor: face(i),
            boxShadow: missed(i) ? "inset 0 0 0 " + t.optical.step + "px " + ink("action") : undefined,
          }}
        />
      ))}
    </View>
  );
}

// A question of a set that was handed in: what was answered, and what is right.
function Looked(props: { id: string; quiz: Quiz; answer: Answer; point: Point; explain: (point: Point) => void }) {
  const { quiz, answer, point } = props;
  const held: Held = { given: () => answer.given, set: () => {}, checked: () => true, check: () => {}, final: true, asLeft: true };
  return (
    <View testID={props.id} style={{ gap: t.gap.block }}>
      <View style={{ gap: t.gap.label }}>
        <Text role="header" style={{ ...type().heading, color: ink("title") }}>{sentence(quiz.task.label)}</Text>
        <Caption>{point.title}</Caption>
      </View>
      <Body id={props.id + "-shown"} quiz={quiz} held={held} />
      <View style={{ gap: t.gap.label }}>
        <If when={empty(answer.given)}>
          <Text style={{ ...tool.content, color: ink("title") }}>这题没答。</Text>
        </If>
        <If when={(!!quiz.task.blanks || !!quiz.task.pieces || !!quiz.task.path) && !passed(quiz.task, answer.given)}>
          <Fits task={quiz.task} />
        </If>
        <Text style={{ ...tool.content, color: ink("body") }}>{sentence(quiz.task.right ?? "")}</Text>
        <If when={!!point.lesson}>
          <View class="self-start" style={{ marginLeft: -pad() }}>
            <Action id={props.id + "-explain"} snug label="看讲解" popup onPress={() => props.explain(point)} />
          </View>
        </If>
      </View>
    </View>
  );
}

function Result(props: { flow: Flow }) {
  const round = props.flow.round()!;
  return round.kind === "set" ? <SetResult {...props} /> : <Known {...props} />;
}

// The way through a list of what is not known: read each, then be asked once more.
// Read or not, a point stays on the list until the reader knows it.
export function onward(flow: Flow, points: Point[], list: Route, back: Route | undefined, chapter = false) {
  const lessons = points.filter((p) => p.lesson);
  const trail = { points: lessons.map((p) => p.id), back: list };
  const unread = lessons.find((p) => flow.own().said[p.id] === "unknown");
  if (unread) return { label: unread !== lessons[0] ? (chapter ? "接着学不会的" : "接着学") : chapter ? "先学不会的" : "从这些学起", later: "先不学", go: () => flow.open(unread, trail) };
  if (!points.length) return undefined;
  return { label: chapter ? "再做不会的" : points.length > 1 ? "再做这几个" : "再做一题", later: "先不做", go: () => flow.retest(points, back) };
}
// One that is not known leads on through the list. Any other is only looked up.
export function learn(flow: Flow, point: Point, points: Point[], back: Route) {
  if (!point.lesson) return flow.show(point);
  const known = !points.some((p) => p.id === point.id);
  flow.open(point, { points: known ? [point.id] : points.filter((p) => p.lesson).map((p) => p.id), back });
}

// What there is to learn, not how many were right.
function Known(props: { flow: Flow }) {
  const { flow } = props;
  const round = flow.round()!;
  const list = flow.route();
  const points = flow.unknown(round);
  const ahead = points.length || round.back ? undefined : flow.beyond();
  const next: { label: string; later?: string; go: () => void } | undefined = ahead
    ? { label: "下一节：" + sectionsOf(flow.book()).find((x) => x.id === ahead.section)!.title, go: () => flow.open(ahead) }
    : onward(flow, points, list, round.back);
  const home = round.back ? "完成" : "回地图";
  const known = flow.covered(round).filter((p) => !points.some((x) => x.id === p.id));
  const { right, claimed } = flow.tally(round);
  const split = [right ? "答对 " + right + " 题" : "", claimed ? "自己说会 " + claimed + " 题" : ""].filter(Boolean).join("，");
  const turn = (index: number) => ({ index, count: points.length + known.length, still: round.seen });
  requestAnimationFrame(() => flow.seen(round.id));
  const go = next?.go ?? flow.leave;
  return (
    <View class="flex-1" testID="result">
      <Keys map={{ enter: go, escape: flow.leave }} />
      <Arrive snug={near()}>
        <Scroll class={near() ? "" : "flex-1"} style={{ flexShrink: 1 }}>
          <Column top={top() + t.space[48]} bottom={t.space[24]}>
            <View style={{ gap: t.gap.block }}>
              <View style={{ gap: t.gap.inline }}>
                <Title>
                  {!points.length
                    ? claimed
                      ? split
                      : "都会了"
                    : known.length
                      ? "会 " + known.length + " 个，还有 " + points.length + " 个不会"
                      : "这 " + points.length + " 个还不会"}
                </Title>
                <Caption>{round.title}</Caption>
                <If when={points.length > 0 && claimed > 0}>
                  <Caption>{split}</Caption>
                </If>
              </View>
              <If when={points.length > 0}>
                <Tiles>
                  {points.map((point, i) => (
                    <Tile flow={flow} point={point} turn={turn(i)} onPress={() => learn(flow, point, points, list)} />
                  ))}
                </Tiles>
              </If>
              {/* What is known steps back, unless there is nothing else to show. */}
              <View testID="known" class="flex-row flex-wrap" style={{ rowGap: points.length ? t.space[12] : t.space[16] }}>
                {known.map((point, i) => (
                  <View style={{ width: points.length ? half() : third(), paddingRight: t.space[8] }}>
                    <Turn {...turn(points.length + i)} alone>
                      <If
                        when={points.length > 0}
                        else={
                          <View style={{ gap: t.space[8] }}>
                            <Block mark="known" />
                            <Text style={{ ...t.type.nav, color: ink("title") }}>{point.title}</Text>
                          </View>
                        }
                      >
                        <Named mark="known" title={point.title} />
                      </If>
                    </Turn>
                  </View>
                ))}
              </View>
            </View>
          </Column>
        </Scroll>
      </Arrive>
      <Foot>
        <If when={!!next}>
          <Side>
            <Action id="result-leave" snug size="large" label={round.back ? (next?.later ?? home) : home} onPress={flow.leave} />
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
  const scores = flow.scores(round);
  const right = scores.map((score) => score === "right");
  const wrong = right.filter((good) => !good).length;
  // It opens at the first one that needs looking at.
  const at = signal(Math.max(0, right.indexOf(false)));
  requestAnimationFrame(() => flow.seen(round.id));
  const total = round.questions.length;
  const next = onward(flow, flow.unknown(round), list, list);
  const go = next?.go ?? flow.leave;
  const explain = signal<Point | undefined>(undefined);
  return (
    <View class="flex-1" testID="result">
      <If when={!explain()}>
        <Keys map={{ enter: go, escape: flow.leave }} />
      </If>
      <Arrive snug={near()}>
        <Scroll class={near() ? "" : "flex-1"} style={{ flexShrink: 1 }}>
          <Column top={top() + t.space[48]} bottom={t.space[24]}>
            <View style={{ gap: t.gap.block }}>
              <View style={{ gap: t.gap.inline }}>
                <Title>{wrong ? "答对 " + (total - wrong) + " 题，共 " + total + " 题" : "全部答对"}</Title>
                <Caption>{round.title}</Caption>
              </View>
              <View class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
                {right.map((good, i) => (
                  <Tap
                    id={"answer-" + i}
                    selected={at() === i}
                    label={"第 " + (i + 1) + " 题，" + (good ? "答对了" : scores[i] === "blank" ? "没答" : "答错了")}
                    onPress={() => at.set(i)}
                    rest={ink(good ? "correctSurface" : "experiment")}
                    line={at() === i ? outline(ink("action"), t.component.focus.width) : undefined}
                    class="items-center justify-center"
                    style={{ width: t.hit.touch + t.space[4], paddingVertical: t.space[8], gap: t.space[4] }}
                  >
                    <Text style={{ ...tool.content, color: ink("title"), fontVariant: "tabular-nums" }}>{i + 1}</Text>
                    <View class="items-center justify-center" style={{ width: t.component.icon.size, height: t.component.icon.size }}>
                      <If
                        when={scores[i] !== "blank"}
                        else={<View style={{ width: t.space[12], height: t.optical.limit, borderRadius: t.optical.step, backgroundColor: ink("secondary") }} />}
                      >
                        <Mark id={"mark-" + i} correct={good} chosen={!round.seen} delay={wave(i, total)} />
                      </If>
                    </View>
                  </Tap>
                ))}
              </View>
              <Each of={[at()]} key={(i) => i}>
                {(i) => <Looked id="answer" quiz={round.questions[untracked(i)]} answer={round.answers[untracked(i)]} point={flow.owner(round.questions[untracked(i)].id)!} explain={(p) => explain.set(p)} />}
              </Each>
              <View class="self-start" style={{ marginLeft: -pad() }}>
                <Action
                  id="set-again"
                  snug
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
            <Action id="result-leave" snug size="large" label="完成" onPress={flow.leave} />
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
      <Scroll class={near() ? "" : "flex-1"} style={{ flexShrink: 1 }}>
        <Column top={top()}>
          {/* The front of the paper: what it is, how long, and the rules. */}
          <View
            style={{
              borderRadius: t.radius.panel,
              borderCurve: "continuous",
              boxShadow: "inset 0 0 0 " + t.optical.step + "px " + tint("divider"),
              padding: compact() ? t.space[24] : t.space[48],
              gap: t.space[32],
            }}
          >
            <View style={{ gap: t.gap.inline }}>
              <Title>{set.title}</Title>
              <If when={!!set.note}>
                <Caption>{set.note ?? ""}</Caption>
              </If>
            </View>
            <View accessible={false} class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
              {set.questions.map((_, i) => (
                <View
                  class="items-center justify-center"
                  style={{
                    width: t.space[32],
                    height: t.space[32],
                    borderRadius: t.radius.small,
                    boxShadow: "inset 0 0 0 " + t.optical.step + "px " + tint("divider"),
                  }}
                >
                  <Text style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>{i + 1}</Text>
                </View>
              ))}
            </View>
            <View style={{ gap: t.gap.inline }}>
              {["一共 " + set.questions.length + " 题，做完一起看结果", "中途没有提示和答案", "可以跳过，也可以回头改"].map((rule) => (
                <Text style={{ ...tool.content, color: ink("body") }}>{rule}</Text>
              ))}
            </View>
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
