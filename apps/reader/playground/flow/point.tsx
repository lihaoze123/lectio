// One lesson, on one page that unfolds. The page stops where the reader has
// something to do, and the one button at its foot takes them past it.
import { Scroll, Text, View, batch, createAnimatedValue, effect, signal, type JSX, type ScrollRef, type ViewRef } from "nsh";
import { Popover } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { ChoiceList } from "../../src/ui/design/choice";
import { menuMotion, menuSurface, reveal } from "../../src/ui/design/motion";
import { depth, ink, reduced, t, tool, type } from "../../src/ui/design/theme";
import { Heading, Paragraph } from "../../src/ui/design/type";
import { ActView, forward, initial, isAct, judge, ready, remark, solution, type Act } from "./acts";
import { isPick, settled, type Flow, type Work } from "./course";
import { Board, Drawing } from "./figures";
import { quizzes, terms, type Part, type Pick } from "./lessons";
import { sectionsOf, written, type Point } from "./outline";
import { Arrive, Bar, Caption, Column, Foot, Keys, Main, Panel, Progress, Row, Side, inset, top, wide } from "./parts";

const stops = (part: Part) => isAct(part) || part.kind === "guess" || part.kind === "check";

function Keep(props: { text: string }) {
  return (
    <View class="flex-row" style={{ gap: t.gap.intro }}>
      <View style={{ width: t.space[4], borderRadius: t.radius.small, backgroundColor: ink("action") }} />
      <Text testID="keep" style={{ ...type().heading, flexShrink: 1, color: ink("title") }}>
        {props.text}
      </Text>
    </View>
  );
}

// The words and pictures alone, for looking back in the middle of a question.
export function Explained(props: { point: Point }) {
  return (
    <View style={{ gap: t.gap.paragraph }}>
      {props.point.lesson!.parts.map((part) =>
        part.kind === "text" ? (
          <Paragraph prose markdown={part.markdown.replace(/\[([^\]]+)\]\(#[^)]*\)/g, "$1")} />
        ) : part.kind === "figure" ? (
          <View style={{ padding: t.space[12], borderRadius: t.radius.panel, backgroundColor: ink("experiment") }}>
            <Drawing figure={part.figure} />
          </View>
        ) : part.kind === "keep" ? (
          <Keep text={part.text} />
        ) : (
          <></>
        ),
      )}
    </View>
  );
}

// What lies around this page: the points of the same section, never the whole book.
export function Neighbours(props: { flow: Flow; point: Point; close?: () => void }) {
  const { flow, point } = props;
  const section = sectionsOf(flow.book()).find((s) => s.id === point.section)!;
  return (
    <View>
      {section.steps.map((step) => (
        <Row
          id={"near-" + step.id}
          dense
          title={step.title}
          selected={step.id === point.id}
          right={
            !written(step) ? "样张没写" : flow.owed(step).length ? "再练练" : flow.isDone(step) ? "学完了" : undefined
          }
          onPress={() => {
            props.close?.();
            if (step.id === point.id) return;
            if (written(step)) flow.open(step);
            else flow.show(step);
          }}
        />
      ))}
    </View>
  );
}

// New parts fade in where they stand, together.
function Unfold(props: { still: boolean; children: JSX.Element }) {
  return (
    <If when={!props.still} else={props.children}>
      <Appear>{props.children}</Appear>
    </If>
  );
}
function Appear(props: { children: JSX.Element }) {
  const opacity = createAnimatedValue(reduced() ? 1 : 0);
  if (!reduced()) void opacity.timing(1, reveal(true));
  return <View style={{ opacity }}>{props.children}</View>;
}

export function PointPage(props: { flow: Flow; point: Point }) {
  const { flow, point } = props;
  const lesson = point.lesson!;
  const { parts } = lesson;
  const section = sectionsOf(flow.book()).find((s) => s.id === point.section)!;
  const gates = parts.flatMap((part, i) => (stops(part) ? [i] : []));
  // Learnt before: the whole page lies open, and nothing has to be done again.
  const revisit = flow.isDone(point);
  const visit = () => flow.visit(point.id);
  const stage = () => (revisit ? gates.length : visit().stage);
  const redo = signal<number | undefined>(undefined);
  const work = (i: number): Work | undefined => {
    const own = visit().work[i];
    if (own || !revisit || redo() === i) return own;
    const part = parts[i];
    if (isAct(part)) return { value: solution(part), state: "shown" };
    if (part.kind === "check") return { value: (quizzes[part.quiz] as Pick).correct, state: "right" };
    return { value: null, state: "shown" };
  };
  const write = (i: number, next: Work | undefined) => {
    const all = { ...visit().work };
    if (next) all[i] = next;
    else delete all[i];
    flow.keep(point.id, { work: all });
  };
  // The part the button at the foot belongs to.
  const active = () => redo() ?? (stage() < gates.length ? gates[stage()] : undefined);
  const end = () => active() ?? parts.length - 1;
  const shown = () => (revisit ? parts.length : stage() < gates.length ? gates[stage()] + 1 : parts.length);

  // What was open when the page opened does not arrive a second time.
  const first = shown();

  let scroll: ScrollRef | undefined;
  const y = signal(0);
  const height = signal(0);
  const lead = signal(0);
  const boxes = signal<Record<number, { top: number; bottom: number }>>({});
  let toward: number | undefined;
  let restored = false;
  const place = (to: number, animated: boolean) => scroll?.scrollTo({ y: Math.max(0, to), animated: animated && !reduced() });
  // New words arrive under what was just done, which stays in sight above them.
  effect(() => {
    // Read first, so the effect hears of a part that is not laid out yet.
    const all = boxes();
    const box = toward === undefined ? undefined : all[toward];
    if (!box || !height()) return;
    const to = lead() + box.top - height() * 0.3;
    toward = undefined;
    requestAnimationFrame(() => place(Math.max(to, y()), true));
  });
  effect(() => {
    if (restored || !height() || !lead() || Object.keys(boxes()).length < shown()) return;
    restored = true;
    const at = revisit ? 0 : visit().y;
    if (at) requestAnimationFrame(() => place(at, false));
  });
  // The part waiting for an answer must be on screen before its button asks for one.
  const seen = () => {
    const box = boxes()[end()];
    if (!box || !height()) return true;
    const from = lead() + box.top;
    const to = lead() + box.bottom;
    return to <= y() + height() + t.space[24] || from <= y() + t.space[48];
  };
  const look = () => {
    const box = boxes()[end()];
    if (box) place(Math.max(lead() + box.bottom - height() + t.space[24], Math.min(lead() + box.top - t.space[24], y() + height() * 0.8)), true);
  };

  function pass() {
    if (redo() !== undefined) return redo.set(undefined);
    const now = gates[stage()];
    if (now + 1 < parts.length) toward = now + 1;
    flow.keep(point.id, { stage: stage() + 1 });
  }
  function grade(i: number, value: number | null) {
    const quiz = quizzes[(parts[i] as Extract<Part, { kind: "check" }>).quiz];
    if (!isPick(quiz)) return;
    batch(() => {
      flow.record(quiz.id, flow.outcome(quiz, { value })!);
      flow.finish(point.id);
      write(i, { value, state: value === quiz.correct ? "right" : "shown" });
    });
  }
  const after = () => flow.following(point);
  const onward = () => {
    const step = after();
    return !step ? "学完了，回地图" : step.kind === "drill" ? "做小节练习" : "下一个：" + step.title;
  };

  type Button = { label: string; disabled?: boolean; run: () => void };
  const main = (): Button => {
    const i = active();
    // Nothing is left to do. A page without a question still has to be read to its end.
    if (i === undefined)
      return seen() || revisit ? { label: onward(), run: () => flow.leavePoint(point) } : { label: "往下看", run: look };
    const part = parts[i];
    const now = work(i);
    if (settled(now)) {
      if (redo() !== undefined) return { label: "好了", run: pass };
      if (i === parts.length - 1) return { label: onward(), run: () => flow.leavePoint(point) };
      return { label: "继续", run: pass };
    }
    if (!seen() && now?.value === undefined) return { label: "往下看", run: look };
    if (isAct(part)) {
      const value = now?.value ?? initial(part);
      if (now?.state === "wrong") return { label: "再试一次", run: () => write(i, { value, state: "open" }) };
      const step = forward(part, value);
      if (step) return { label: step.label, run: () => put(i, part, step.value) };
      return {
        label: "检查",
        disabled: !ready(part, value),
        run: () => write(i, { value, state: judge(part, value) ? "right" : "wrong" }),
      };
    }
    const value = (now?.value ?? null) as number | null;
    if (part.kind === "guess")
      return {
        label: "就选这个",
        disabled: value === null,
        run: () => batch(() => { write(i, { value, state: "shown" }); pass(); }),
      };
    return { label: "检查", disabled: value === null, run: () => grade(i, value) };
  };
  const side = (): (Button & { id: string }) | undefined => {
    const i = active();
    if (i === undefined || settled(work(i))) {
      // The set at the end of a section can wait. Nobody asks why.
      const step = after();
      const finished = i === undefined || i === parts.length - 1;
      return finished && !revisit && redo() === undefined && step?.kind === "drill"
        ? { id: "later", label: "先不做", run: () => batch(() => { flow.finish(point.id); flow.skip(step); flow.home(); }) }
        : undefined;
    }
    // An answer is not offered before its question is on screen.
    if (!seen() && work(i)?.value === undefined) return undefined;
    const part = parts[i];
    if (part.kind === "guess")
      return { id: "pass", label: "先不猜", run: () => batch(() => { write(i, { value: null, state: "shown" }); pass(); }) };
    if (part.kind === "check") return { id: "give-up", label: "不会做", run: () => grade(i, null) };
    return isAct(part)
      ? { id: "show", label: "直接看答案", run: () => write(i, { value: solution(part), state: "shown" }) }
      : undefined;
  };
  // A step that completes the act by itself needs no check.
  function put(i: number, part: Act, value: unknown) {
    const done = !!forward(part, value) && judge(part, value);
    write(i, { value, state: done ? "right" : "open" });
  }

  const keepPlace = () => {
    if (!revisit) flow.keep(point.id, { y: y() });
  };
  const back = () => batch(() => { keepPlace(); flow.leaveTo(point); });
  const pick = (n: number) => () => {
    const i = active();
    const part = i === undefined ? undefined : parts[i];
    if (i === undefined || !part || settled(work(i))) return;
    const options = part.kind === "guess" ? part.options : part.kind === "check" ? (quizzes[part.quiz] as Pick).options : [];
    if (n < options.length) write(i, { value: n, state: "open" });
  };
  const keys = {
    escape: back,
    enter: () => {
      const button = main();
      if (!button.disabled) button.run();
    },
    "1": pick(0),
    "2": pick(1),
    "3": pick(2),
    "4": pick(3),
  };

  const near = signal(false);
  const rail = signal(true);
  const docked = () => wide() && rail();
  const term = signal<string | undefined>(undefined);
  const source = signal<ViewRef | undefined>(undefined);
  const said = () => (term() ? terms[term()!] : undefined);

  function Again(own: { index: number }) {
    return (
      <If when={revisit && redo() !== own.index}>
        <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
          <Action
            id={"redo-" + own.index}
            icon="reset"
            label="重做"
            onPress={() => batch(() => { write(own.index, undefined); redo.set(own.index); })}
          />
        </View>
      </If>
    );
  }

  function PartView(own: { part: Part; index: number }): JSX.Element {
    const { part, index } = own;
    const now = () => work(index);
    if (part.kind === "text") {
      let node: ViewRef | undefined;
      return (
        <View ref={(ref) => { node = ref; }}>
          <Paragraph
            prose
            markdown={part.markdown}
            follow={(link) => batch(() => { source.set(node); term.set(link.slice(1)); })}
          />
        </View>
      );
    }
    if (part.kind === "keep") return <Keep text={part.text} />;
    if (part.kind === "figure")
      return (
        <Board id={"figure-" + index}>
          <Drawing figure={part.figure} />
        </Board>
      );
    if (part.kind === "guess")
      return (
        <Board id="guess" task={part.prompt} note={settled(now()) ? undefined : "凭感觉选，不算对错。"}>
          <If when={!!part.figure}>
            <Drawing figure={part.figure!} />
          </If>
          <ChoiceList
            id="guess"
            prompt={part.prompt}
            options={part.options}
            value={(now()?.value ?? null) as number | null}
            onSelect={(value) => {
              if (!settled(now())) write(index, { value, state: "open" });
            }}
          />
        </Board>
      );
    if (part.kind === "check") {
      const quiz = quizzes[part.quiz] as Pick;
      const value = () => (now()?.value ?? null) as number | null;
      return (
        <View testID="check" style={{ gap: t.gap.paragraph }}>
          <View style={{ gap: t.gap.label }}>
            <Caption>小检查，结果会用来安排复习</Caption>
            <Text role="header" style={{ ...type().heading, color: ink("title") }}>
              {quiz.prompt}
            </Text>
          </View>
          <ChoiceList
            id="option"
            prompt={quiz.prompt}
            options={quiz.options}
            value={value()}
            correctIndex={settled(now()) ? quiz.correct : undefined}
            silent={revisit && redo() !== index}
            onSelect={(next) => write(index, { value: next, state: "open" })}
          />
          <If when={settled(now())}>
            <View style={{ gap: t.gap.label }}>
              <Text testID="reason" accessibilityLiveRegion="polite" style={{ ...tool.content, color: ink("body") }}>
                {value() === null ? quiz.explanation : quiz.feedback[value()!]}
              </Text>
              <If when={value() !== quiz.correct}>
                <Caption>这道题以后会在练习里再出现。</Caption>
              </If>
              <Again index={index} />
            </View>
          </If>
        </View>
      );
    }
    const width = signal(0);
    return (
      <Board
        id={"act-" + part.kind}
        task={part.task}
        note={remark(part, now())}
        tone={now()?.state === "right" ? "success" : now()?.state === "open" || !now() ? "secondary" : "title"}
      >
        <View onLayout={(e) => width.set(e.bounds.size.width)}>
          <If when={width() > 0}>
            <ActView id={part.kind} part={part} work={now} set={(value) => put(index, part, value)} width={width} />
          </If>
        </View>
        <Again index={index} />
      </Board>
    );
  }

  const gap = (i: number) =>
    !i ? 0 : parts[i].kind === "check" ? t.pilot.gap.section : parts[i].kind === "text" && parts[i - 1].kind === "text" ? t.gap.paragraph : t.gap.block;
  return (
    <View class="flex-1 flex-row" testID="point">
      <If when={!term() && !near()}>
        <Keys map={keys} />
      </If>
      <If when={docked()}>
        <View
          testID="point-rail"
          style={{ width: t.reader.side, backgroundColor: ink("sidebar"), paddingHorizontal: t.space[12], gap: t.gap.block }}
        >
          <View class="flex-row items-center justify-between" style={{ minHeight: t.component.toolbar.height }}>
            <Action id="point-back" shell icon="back" label="返回地图" onPress={back} />
            <Action id="rail-hide" shell icon="panel" iconOnly label="收起目录" onPress={() => rail.set(false)} />
          </View>
          <View style={{ gap: t.gap.inline }}>
            <View style={{ paddingHorizontal: t.space[12] }}>
              <Caption>{section.number + " " + section.title}</Caption>
            </View>
            <Neighbours flow={flow} point={point} />
          </View>
        </View>
      </If>
      <View class="flex-1">
        <Bar
          line={y() > 0}
          lead={docked() ? inset() : undefined}
          left={
            <If when={!docked()}>
              <Action id="point-back" shell icon="back" iconOnly={!wide()} label="返回地图" onPress={back} />
            </If>
          }
          right={
            <If when={!docked()}>
              <Action
                id="point-contents"
                shell
                icon={wide() ? "panelOpen" : "stack"}
                iconOnly
                popup={!wide()}
                label="这一小节的内容"
                onPress={() => (wide() ? rail.set(true) : near.set(true))}
              />
            </If>
          }
        >
          <If when={!revisit && gates.length > 0}>
            <View class="self-center w-full" style={{ maxWidth: t.reader.measure }}>
              <Progress
                filled={stage() + (active() !== undefined && settled(work(active()!)) ? 1 : 0)}
                total={gates.length}
                label="这一页学了多少"
              />
            </View>
          </If>
        </Bar>
        <Arrive>
          <Scroll
            testID="reading"
            class="flex-1"
            ref={(node) => { scroll = node; }}
            onLayout={(e) => height.set(e.bounds.size.height)}
            onScroll={(e) => y.set(Math.max(0, e.offset.y))}
            onScrollEnd={keepPlace}
          >
            <Column top={top()} bottom={t.space[48]}>
              <Heading label={section.number + " " + section.title + "　" + point.title} title={lesson.headline} />
              <View onLayout={(e) => lead.set(e.bounds.origin.y)} style={{ marginTop: t.gap.block }}>
                <Each of={parts.slice(0, shown())} key={(_, i) => i}>
                  {(part, i) => (
                    <View
                      testID={"part-" + i()}
                      style={{ paddingTop: gap(i()) }}
                      onLayout={(e) => {
                        const { origin, size } = e.bounds;
                        const at = i();
                        boxes.set({ ...boxes(), [at]: { top: origin.y + gap(at), bottom: origin.y + size.height } });
                      }}
                    >
                      <Unfold still={i() < first}>
                        <PartView part={part()} index={i()} />
                      </Unfold>
                    </View>
                  )}
                </Each>
              </View>
            </Column>
          </Scroll>
        </Arrive>
        <Foot>
          <If when={side()}>
            {(button) => (
              <Side>
                <Action id={button().id} size="large" label={button().label} onPress={() => button().run()} />
              </Side>
            )}
          </If>
          <Main>
            <Action
              id="proceed"
              variant="primary"
              swapLabel
              truncate
              disabled={main().disabled}
              label={main().label}
              onPress={() => main().run()}
            />
          </Main>
        </Foot>
      </View>
      <Panel open={near()} side="left" title={section.number + " " + section.title} close={() => near.set(false)}>
        <View style={{ paddingHorizontal: t.space[12], paddingBottom: t.space[24] }}>
          <Neighbours flow={flow} point={point} close={() => near.set(false)} />
        </View>
      </Panel>
      <Panel open={!!said() && !wide()} title={said()?.title ?? ""} close={() => term.set(undefined)}>
        <View testID="term" style={{ paddingHorizontal: t.space[24], paddingBottom: t.space[32] }}>
          <Paragraph prose markdown={said()?.text ?? ""} />
        </View>
      </Panel>
      <Popover
        open={!!said() && wide()}
        anchor={source()}
        placement="bottom"
        align="start"
        offset={t.space[4]}
        margin={t.space[16]}
        onOpenChange={(e) => {
          if (!e.open) term.set(undefined);
        }}
        popupStyle={{
          width: t.window.short - t.space[48],
          padding: t.space[16],
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          backgroundColor: ink("floating"),
          boxShadow: depth("float"),
          ...menuSurface("top"),
        }}
        {...menuMotion()}
      >
        <View testID="term" style={{ gap: t.gap.label }}>
          <Text style={{ ...t.type.control, color: ink("title") }}>{said()?.title ?? ""}</Text>
          <Text style={{ ...tool.content, color: ink("body") }}>{said()?.text ?? ""}</Text>
        </View>
      </Popover>
    </View>
  );
}
