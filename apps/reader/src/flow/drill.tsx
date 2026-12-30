import { Canvas, Keyboard, Scroll, Text, View, effect, signal, untracked, type ViewRef } from "nsh";
import { pad } from "../ui/design/row";
import { Action } from "../ui/design/button";
import { Tap, outline } from "../ui/design/tap";
import { Mark } from "../ui/design/choice";
import { afterwards, wave } from "../ui/design/motion";
import { Block, Named, Tile, Tiles, Turn, half, square, third } from "./blocks";
import { Disclosure } from "../ui/design/disclosure";
import { compact, ink, reduced, t, tint, tool, type } from "../ui/design/theme";
import { sentence } from "../ui/design/type";
import { inWords, empty, filled, passed, slip } from "../compose/judge";
import { QuestionPart, read } from "../compose/lesson";
import { Paper } from "./paper";
import { Arrive, Bar, Caption, Column, Flush, Foot, Keys, Later, Main, Panel, Progress, Side, Title, near, top } from "./parts";
import { nameOf, type Answer, type Flow, type Route, type Scored } from "./course";
import { isTold, sectionsOf, type Exam, type Point, type Quiz } from "./outline";
import { joined, many, tr } from "../ui/words";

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
function Body(props: { flow: Flow; id: string; quiz: Quiz; held: Held }) {
  const { flow, quiz } = props;
  return <QuestionPart id={props.id} reading={read(props.id, untracked(flow.book).lessons[quiz.file])} task={quiz.task} held={props.held} />;
}
// A wrong blank keeps what was filled in. What belongs there is said below.
function Fits(props: { task: Quiz["task"] }) {
  return (
    <Text testID="answers" style={{ ...tool.content, color: ink("title") }}>
      {tr(props.task.path ? "flow.ask.way" : "flow.ask.answer", { answer: inWords(props.task) })}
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
    if (exam) return { main: { label: tr(last() ? "flow.ask.handIn" : given() ? "flow.ask.next" : "flow.ask.skip"), go: flow.advance, quiet: !last() && !given() } };
    const { checked, knew } = a();
    const known: Go = { label: tr(last() ? "flow.ask.knownLast" : "flow.ask.known"), go: flow.know, quiet: true };
    const unknown: Go = { label: tr("flow.ask.unknown"), go: flow.giveUp };
    const look: Go = { label: tr("flow.ask.look"), go: flow.look };
    // The check has settled it, or the reader has.
    if (checked && knew !== undefined) return { main: { label: tr("flow.ask.onward"), go: flow.advance } };
    if (checked) return { main: known, side: unknown };
    // In a review nothing is taken for known before the answer has been seen.
    if (!tried()) return review ? { main: look } : { main: known, side: unknown };
    return { main: { label: tr(isTold(q()) ? "lesson.compare" : "lesson.check"), go: flow.check, disabled: !given() }, side: review ? look : unknown };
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
          left={<Action id="drill-close" shell icon="close" iconOnly label={tr("flow.ask.leave")} onPress={flow.leave} />}
          right={
            <If when={!exam && round().index > 0}>
              <Action id="previous" shell label={tr("flow.ask.previous")} onPress={flow.goBack} />
            </If>
          }
        >
          <Progress
            filled={round().index + (a().checked ? 1 : 0)}
            total={round().questions.length}
            label={tr("flow.ask.at", { n: round().index + 1 })}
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
                        <Caption>{tr("flow.ask.aloud")}</Caption>
                      </If>
                    </View>
                    <Later>
                      <Body flow={flow} id="ask" quiz={quiz} held={held} />
                    </Later>
                    <If when={!exam && !mine().checked && !!task.hint}>
                      <View style={{ gap: t.gap.label }}>
                        <Disclosure open={mine().hint}>
                          <Text testID="hint" style={{ ...tool.content, color: ink("body") }}>
                            {sentence(task.hint ?? "")}
                          </Text>
                        </Disclosure>
                        <If when={!mine().hint}>
                          <View class="self-start" style={{ marginLeft: -pad() }}>
                            <Action id="ask-hint" snug label={tr("flow.ask.hint")} onPress={() => flow.answer({ hint: true })} />
                          </View>
                        </If>
                      </View>
                    </If>
                    <Later now={untracked(mine).checked}>
                    <Disclosure open={mine().checked}>
                      <View ref={(node) => { said = node; }} style={{ gap: t.gap.label, opacity: why }} accessibilityLiveRegion="polite">
                        <If when={isTold(quiz)}>
                          <Caption>{tr("lesson.model")}</Caption>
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
                              <Action id="explain" snug label={tr("flow.ask.explain")} popup onPress={() => explain.set(true)} />
                            </If>
                            {/* A slip of the hand is not a gap in knowledge. The reader's word counts. */}
                            <If when={mine().knew !== undefined}>
                              <Action
                                id="knew"
                                label={tr(mine().knew ? "flow.ask.notReally" : "flow.ask.afterAll")}
                                onPress={mine().knew ? flow.giveUp : flow.know}
                              />
                            </If>
                          </View>
                        </If>
                      </View>
                    </Disclosure>
                    </Later>
                  </View>
                </Column>
              </Scroll>
            </Arrive>
          );
        }}
      </Each>
      <If when={exam && last() && blank() > 0}>
        <Column>
          <Caption>{many("flow.ask.blank", blank())}</Caption>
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
            label={tr("flow.ask.previous")}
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
  const [size, step] = [t.space[8], t.space[8] + t.space[4]];
  const wide = signal(0);
  const across = () => Math.max(1, Math.floor((wide() + t.space[4]) / step));
  return (
    <View accessible={false} onLayout={(e) => wide.set(e.bounds.size.width)} style={{ pointerEvents: "none" }}>
      <Canvas
        accessible={false}
        style={{ height: Math.ceil(props.count / across()) * step - t.space[4] }}
        draw={(c) => {
          for (let i = 0; i < props.count; i++) {
            const score = props.scores?.[i];
            const look = score === "right" ? "full" : score === "given" ? "dim" : score === "wrong" || score === "blank" ? "hollow" : "none";
            square(c, look, (i % across()) * step, Math.floor(i / across()) * step, size, size);
          }
        }}
      />
    </View>
  );
}

// A question of a set that was handed in: what was answered, and what is right.
function Looked(props: { flow: Flow; id: string; quiz: Quiz; answer: Answer; point: Point; explain: (point: Point) => void }) {
  const { quiz, answer, point } = props;
  const held: Held = { given: () => answer.given, set: () => {}, checked: () => true, check: () => {}, final: true, asLeft: true };
  return (
    <View testID={props.id} style={{ gap: t.gap.block }}>
      <View style={{ gap: t.gap.label }}>
        <Text role="header" style={{ ...type().heading, color: ink("title") }}>{sentence(quiz.task.label)}</Text>
        <Caption>{point.title}</Caption>
      </View>
      <Body flow={props.flow} id={props.id + "-shown"} quiz={quiz} held={held} />
      <View style={{ gap: t.gap.label }}>
        <If when={empty(answer.given)}>
          <Text style={{ ...tool.content, color: ink("title") }}>{tr("flow.ask.unanswered")}</Text>
        </If>
        <If when={(!!quiz.task.blanks || !!quiz.task.pieces || !!quiz.task.path) && !passed(quiz.task, answer.given)}>
          <Fits task={quiz.task} />
        </If>
        <Text style={{ ...tool.content, color: ink("body") }}>{sentence(quiz.task.right ?? "")}</Text>
        <If when={!!point.lesson}>
          <View class="self-start" style={{ marginLeft: -pad() }}>
            <Action id={props.id + "-explain"} snug label={tr("flow.ask.explain")} popup onPress={() => props.explain(point)} />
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
  if (unread) return { label: tr(unread !== lessons[0] ? (chapter ? "flow.onward.chapterMore" : "flow.onward.learnMore") : chapter ? "flow.onward.chapterFirst" : "flow.onward.learnFirst"), later: tr("flow.onward.skipLearning"), go: () => flow.open(unread, trail) };
  if (!points.length) return undefined;
  return { label: tr(chapter ? "flow.onward.chapterRedo" : points.length > 1 ? "flow.onward.redo" : "flow.onward.one"), later: tr("flow.onward.skip"), go: () => flow.retest(points, back) };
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
    ? { label: tr("flow.onward.section", { title: sectionsOf(flow.book()).find((x) => x.id === ahead.section)!.title }), go: () => flow.open(ahead) }
    : onward(flow, points, list, round.back);
  const home = tr(round.back ? "flow.result.done" : "flow.result.home");
  const known = flow.covered(round).filter((p) => !points.some((x) => x.id === p.id));
  const { right, claimed } = flow.tally(round);
  const split = joined(right > 0 && many("flow.result.right", right), claimed > 0 && many("flow.result.claimed", claimed));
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
                      : tr("flow.result.allKnown")
                    : known.length
                      ? tr("flow.result.split", { known: known.length, missed: points.length })
                      : many("flow.result.missed", points.length)}
                </Title>
                <Caption>{nameOf(round)}</Caption>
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
                <Title>{wrong ? tr("flow.result.score", { right: total - wrong, all: total }) : tr("flow.result.allRight")}</Title>
                <Caption>{nameOf(round)}</Caption>
              </View>
              <View class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
                {right.map((good, i) => (
                  <Tap
                    id={"answer-" + i}
                    selected={at() === i}
                    label={joined(tr("flow.ask.at", { n: i + 1 }), tr(good ? "flow.result.wasRight" : scores[i] === "blank" ? "flow.result.wasBlank" : "flow.result.wasWrong"))}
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
                {(i) => <Looked flow={flow} id="answer" quiz={round.questions[untracked(i)]} answer={round.answers[untracked(i)]} point={flow.owner(round.questions[untracked(i)].id)!} explain={(p) => explain.set(p)} />}
              </Each>
              <View class="self-start" style={{ marginLeft: -pad() }}>
                <Action
                  id="set-again"
                  snug
                  label={tr("flow.result.whole")}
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
            <Action id="result-leave" snug size="large" label={tr("flow.result.done")} onPress={flow.leave} />
          </Side>
        </If>
        <Main>
          <Action id="result-next" variant="primary" label={next?.label ?? tr("flow.result.done")} onPress={go} />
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
          <Bar left={<Action id="set-back" shell icon="back" iconOnly label={tr("flow.back.practice")} onPress={back} />} />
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
              {[many("flow.set.size", set.questions.length), tr("flow.set.noHelp"), tr("flow.set.free")].map((rule) => (
                <Text style={{ ...tool.content, color: ink("body") }}>{rule}</Text>
              ))}
            </View>
          </View>
        </Column>
      </Scroll>
      <Foot>
        <Main>
          <Action id="set-start" variant="primary" label={tr("flow.set.start")} onPress={() => flow.openSet(set)} />
        </Main>
      </Foot>
    </View>
  );
}
