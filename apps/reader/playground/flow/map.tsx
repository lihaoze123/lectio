import { Canvas, Scroll, Text, View, createAnimatedValue, effect, fontScale, inputModality, signal, untracked, windowSize, type JSX, type ScrollRef } from "nsh";
import { Button, Popover } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { Disclosure } from "../../src/ui/design/disclosure";
import { grow, menuMotion, menuSurface, onward, pop, press, pressing } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, depth, ink, mix, over, reduced, ring, solid, t, tint, tool, type } from "../../src/ui/design/theme";
import { sentence } from "../../src/ui/design/type";
import { side } from "./blocks";
import { covered } from "./dock";
import { Caption, Column, Panel, Row, beside, inset, lift, nav, panelPad, wide } from "./parts";
import { PickBook, importer } from "./shelf";
import type { Flow } from "./course";
import { isPoint, written, type Section, type Step } from "./outline";

const size = t.hit.touch + t.space[8];
// The path swings about the middle of the page and winds on from section to section.
const wave = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7];
const swing = (i: number) => Math.round(wave[i % wave.length] * (compact() ? t.space[48] : t.space[48] + t.space[24]));
const across = () => Math.min(t.window.short, windowSize().width - 2 * inset());
const row = () => Math.max(size + t.space[32], Math.ceil(fontScale() * tool.content.lineHeight * 2) + t.space[32]);
// What stays between the bar and the first node of a section it was sent to.
const air = t.space[16];

// One sentence and one button. Whatever else is known about the step stays out.
function Bubble(props: { flow: Flow; step: Step }) {
  const { flow, step } = props;
  const owed = () => flow.owed(step).length;
  const says = () => {
    if (!written(step)) return "样张里还没写这一个，先看看它在书里的位置。";
    if (flow.again(step) === "reread") return "看过了，做一道题，看看会没会。";
    if (isPoint(step)) return step.goal;
    if (owed()) return "还有 " + owed() + " 题不会。";
    return step.questions.length + " 道题";
  };
  const label = () => {
    if (flow.again(step) === "reread") return "做一道题";
    if (isPoint(step)) return flow.isDone(step) ? "再看一遍" : flow.begun(step) ? "继续学" : "开始学";
    if (owed()) return "重做不会的 " + owed() + " 题";
    return flow.begun(step) ? "继续练习" : flow.isDone(step) ? "再练一次" : "开始练习";
  };
  return (
    <View testID="bubble" style={{ padding: t.space[16], gap: t.gap.paragraph }}>
      <View style={{ gap: t.gap.label }}>
        <Text style={{ ...tool.prompt, color: ink("title") }}>{step.title}</Text>
        <Text style={{ ...t.type.nav, color: ink("body") }}>{says()}</Text>
      </View>
      <If when={written(step)}>
        <Action
          id="bubble-start"
          variant="primary"
          label={label()}
          onPress={() => {
            if (isPoint(step)) return flow.again(step) === "reread" ? flow.retest([step]) : flow.open(step);
            if (owed() && !flow.begun(step)) flow.drill(step, "owed");
            else flow.open(step);
          }}
        />
      </If>
    </View>
  );
}

// The way from one node to the next. Once it was gone, it is blue.
function Link(props: { index: number; gone: boolean; fresh: boolean }) {
  const height = row() - size;
  // A window moves down over the line, and the line stays where it is.
  const edge = createAnimatedValue(props.fresh && !reduced() ? -height : 0);
  if (props.fresh && !reduced()) void edge.timing(0, grow());
  const line = (color: () => string) => (
    <Canvas
      accessible={false}
      class="absolute left-0 top-0 w-full"
      style={{ height, pointerEvents: "none" }}
      draw={(c, { width }) => {
        const from = width / 2 + swing(props.index - 1);
        const to = width / 2 + swing(props.index);
        c.lineWidth = t.space[4];
        c.strokeStyle = color();
        c.beginPath();
        c.moveTo(from, 0);
        c.bezierCurveTo(from, height / 2, to, height / 2, to, height);
        c.stroke();
      }}
    />
  );
  return (
    <View accessible={false} class="absolute left-0 w-full" style={{ top: -(row() - size) / 2, height, pointerEvents: "none" }}>
      {line(() => tint("divider"))}
      <If when={props.gone}>
        <View class="absolute left-0 top-0 w-full" style={{ height, overflow: "hidden", transform: [{ translateY: edge }] }}>
          <View class="w-full" style={{ height, transform: [{ translateY: edge.mul(-1) }] }}>{line(() => solid(1).edge)}</View>
        </View>
      </If>
    </View>
  );
}

export function Node(props: {
  flow: Flow;
  step: Step;
  index: number;
  // The step before it in its section.
  before?: Step;
  current: boolean;
  open: () => void;
}) {
  const { flow, step, index } = props;
  const done = () => flow.isDone(step);
  // Finished, but not all of it is known. It says so instead of showing a check.
  const note = () => {
    const again = flow.again(step);
    if (again) return again === "reread" ? "再做一题" : "要再看";
    const owed = done() ? flow.owed(step).length : 0;
    return owed ? owed + " 题不会" : "";
  };
  const learnt = () => done() && (!note() || flow.again(step) === "reread");
  // The words stand on the side the path bends away from, where there is room.
  const left = () => swing(index) > 0;
  const margin = () => across() / 2 - Math.abs(swing(index)) - size / 2 - t.space[8];
  const hovered = signal(false);
  const { down, on, sink } = pressing(() => t.pilot.block.sink);
  const focused = signal(false);
  // Back from a step just finished: it answers, the way grows on, and the next one is ready.
  const fresh = untracked(flow.fresh);
  const goes = !!fresh && props.before?.id === fresh;
  const scale = createAnimatedValue(1);
  if (fresh === step.id) pop(scale, 0.16, onward.done);
  else if (goes && untracked(() => props.current)) pop(scale, 0.1, onward.next);
  // The title is part of the target, but only the node answers. A row of gray
  // would turn the path into a list.
  const fill = () => {
    if (props.current) return ink(down() ? "actionPressed" : hovered() ? "actionTop" : "action");
    const rest = learnt() ? solid(1).face : solid("quiet").face;
    return down() ? mix(rest, tint("pressed")) : hovered() ? mix(rest, tint("hover")) : rest;
  };
  const edge = () => side(props.current ? ink("actionEdge") : solid(learnt() ? 1 : "quiet").edge, down());
  return (
    <View class="justify-center" style={{ minHeight: row() }}>
      <If when={!!props.before}>
        <Link index={index} gone={flow.isDone(props.before!) && (done() || props.current)} fresh={goes} />
      </If>
      <Popover
        style={{
          alignSelf: left() ? "flex-end" : "flex-start",
          marginLeft: left() ? 0 : margin(),
          marginRight: left() ? margin() : 0,
          maxWidth: across() - margin(),
        }}
        open={flow.offered() === step.id}
        onOpenChange={(e) => {
          // The bubble of another node may have opened before this one hears it has closed.
          if (e.open) flow.offered.set(step.id);
          else if (flow.offered() === step.id) flow.offered.set(undefined);
          if (e.open) props.open();
        }}
        placement="bottom"
        align={compact() ? "center" : left() ? "end" : "start"}
        offset={t.space[4]}
        margin={t.reader.compactInset}
        popupStyle={{
          width: compact() ? windowSize().width - 2 * t.reader.compactInset : t.reader.side + t.space[48],
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          backgroundColor: ink("floating"),
          boxShadow: depth("float"),
          ...menuSurface("top"),
        }}
        {...menuMotion()}
        trigger={
          <Button
            testID={"step-" + step.id}
            hasPopup
            expanded={flow.offered() === step.id}
            accessibilityLabel={
              step.title +
              (note() ? "，" + note() : "") +
              (props.current ? "，现在学这里" : done() && !note() ? "，已完成" : "")
            }
            class="items-center"
            style={{
              flexDirection: left() ? "row-reverse" : "row",
              padding: t.space[8],
              gap: t.gap.action,
            }}
            onMouseEnter={() => hovered.set(true)}
            onMouseLeave={() => hovered.set(false)}
            {...on}
            onFocusIn={() => focused.set(true)}
            onFocusOut={() => focused.set(false)}
          >
            <View
              testID={"node-" + step.id}
              class="items-center justify-center"
              style={{
                width: size,
                height: size,
                borderRadius: isPoint(step) ? t.pilot.stage.compactCorner : t.radius.control,
                borderCurve: "continuous",
                backgroundColor: fill(),
                boxShadow: focused() && inputModality() === "keyboard" ? ring(edge()) : edge(),
                transform: [{ translateY: sink }, { scale }],
                transitionProperty: "background-color, box-shadow",
                transitionDuration: press(down()),
              }}
            >
              <SymbolIcon
                name={flow.again(step) === "reread" ? "book" : note() ? "reset" : done() ? "check" : isPoint(step) ? "book" : "quiz"}
                active={done()}
                on={props.current}
              />
            </View>
            <View style={{ flexShrink: 1, alignItems: left() ? "flex-end" : "flex-start" }}>
              <Text
                style={{
                  textAlign: left() ? "right" : "left",
                  ...tool.content,
                  fontWeight: props.current ? t.pilot.weight.heading : t.weight.regular,
                  color: written(step) || done() ? ink(props.current || done() ? "title" : "body") : ink("secondary"),
                }}
              >
                {sentence(step.title)}
              </Text>
              <If when={!!note()}>
                <Caption>{note()}</Caption>
              </If>
            </View>
          </Button>
        }
      >
        <Bubble flow={flow} step={step} />
      </Popover>
    </View>
  );
}

// The way through a long book: chapters first, the sections of one of them below.
function Contents(props: { flow: Flow; close: () => void }) {
  const { flow } = props;
  const opened = signal<number | undefined>(flow.chapter());
  return (
    <View testID="contents" style={{ paddingHorizontal: panelPad(), paddingBottom: panelPad(), gap: t.space[4] }}>
      {flow.book().chapters.map((chapter, c) => {
        const count = () => flow.count(flow.book(), c);
        return (
          <View>
            <Row
              id={"chapter-" + c}
              title={"第 " + (c + 1) + " 章 " + chapter.title}
              right={count().done === count().all ? "学完了" : "学了 " + count().done + " / " + count().all}
              expanded={opened() === c}
              onPress={() => opened.set(opened() === c ? undefined : c)}
            />
            <Disclosure open={opened() === c}>
              <View style={{ paddingLeft: t.space[16], paddingTop: t.space[4], paddingBottom: t.space[8], gap: t.space[4] }}>
                {chapter.sections.map((section) => (
                  <Row
                    id={"section-" + section.id}
                    dense
                    title={section.number + " " + section.title}
                    right={flow.next()?.section === section.id ? "正在学" : undefined}
                    onPress={() => {
                      props.close();
                      flow.chapter.set(c);
                      flow.show(undefined, section.id);
                    }}
                  />
                ))}
              </View>
            </Disclosure>
          </View>
        );
      })}
    </View>
  );
}

// The bar names the place on the path, and is the way to any other.
function Where(props: { flow: Flow; section: () => Section }) {
  const { flow, section } = props;
  const open = signal(false);
  const chapter = () => flow.book().chapters[flow.chapter()];
  const limit = () => windowSize().height * 0.6;
  const tap = pressing();
  const bar = (
    <Button
      testID="where"
      hasPopup
      expanded={open()}
      accessibilityLabel={
        "第 " + (flow.chapter() + 1) + " 章 " + chapter().title + "，" + section().number + " " + section().title + "，打开目录"
      }
      {...tap.on}
      onPress={() => {
        if (!wide()) open.set(true);
      }}
      class="flex-row items-center w-full"
      style={{
        minHeight: t.component.toolbar.height,
        paddingVertical: t.space[8],
        paddingHorizontal: t.space[16],
        gap: t.gap.inline,
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: tap.down() ? over("experiment", "pressed") : ink("experiment"),
        transitionProperty: "background-color",
        transitionDuration: press(tap.down()),
      }}
      hoverStyle={{ backgroundColor: over("experiment", "hover") }}
      activeStyle={{ backgroundColor: over("experiment", "pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <View class="flex-1">
        <Text style={{ ...t.type.caption, color: ink("secondary"), numberOfLines: 1 }}>
          {"第 " + (flow.chapter() + 1) + " 章 " + chapter().title}
        </Text>
        <Text testID="where-section" style={{ ...tool.prompt, color: ink("title"), numberOfLines: 1 }}>
          {section().number + " " + section().title}
        </Text>
      </View>
      <SymbolIcon name="down" />
    </Button>
  );
  return (
    <If
      when={wide()}
      else={
        <View>
          {bar}
          <Panel open={open()} title="目录" close={() => open.set(false)}>
            <Scroll style={{ flexShrink: 1 }}>
              <Contents flow={flow} close={() => open.set(false)} />
            </Scroll>
          </Panel>
        </View>
      }
    >
      <Popover
        class="w-full"
        open={open()}
        onOpenChange={(e) => open.set(e.open)}
        placement="bottom"
        align="start"
        offset={t.space[4]}
        margin={t.space[16]}
        popupStyle={{
          width: t.window.short,
          maxHeight: limit(),
          paddingTop: t.space[12],
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          backgroundColor: ink("floating"),
          boxShadow: depth("float"),
          ...menuSurface("top"),
        }}
        {...menuMotion()}
        trigger={bar}
      >
        <Scroll style={{ maxHeight: limit() - t.space[12] }}>
          <Contents flow={flow} close={() => open.set(false)} />
        </Scroll>
      </Popover>
    </If>
  );
}

// Where the main button of the map leads.
export function onto(flow: Flow) {
  const step = flow.next();
  const any = flow.steps().some(written);
  return {
    label: step ? (flow.own().last ? "继续：" : "开始：") + step.title : any ? "这本书学完了，去练习" : "样张没写这本的讲义",
    // It keeps its place while a bubble offers the same thing, but steps back.
    quiet: flow.offered() !== undefined,
    off: !any,
  };
}

export function LearnMap(props: { flow: Flow; scroll: (y: number) => void }) {
  const { flow } = props;
  const books = signal(false);
  const { bring, busy, Notice } = importer(flow);
  const current = () => flow.next();
  const name = (
    <Button
      testID="book-name"
      hasPopup
      accessibilityLabel={"当前教材，" + flow.book().title + "，点按更换"}
      expanded={books()}
      onPress={() => {
        if (!wide()) books.set(true);
      }}
      class="flex-row items-center"
      style={{
        flexShrink: 1,
        minHeight: t.hit.touch,
        paddingHorizontal: t.space[16],
        gap: t.gap.inline,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <Text role="header" style={{ ...type().heading, color: ink("title"), flexShrink: 1, numberOfLines: 1 }}>
        {flow.book().title}
      </Text>
      <SymbolIcon name="swap" size={t.component.icon.inline} />
    </Button>
  );
  const sections = () => flow.book().chapters[flow.chapter()].sections;
  const at = signal(0);
  // Which way the current step lies once it is out of sight.
  const away = signal<Way>(undefined);
  const scrolled = signal(false);
  // Pressing it again on the same chapter must work too.
  const recall = signal(0);
  return (
    <View class="flex-1" testID="learn">
      <Column narrow top={wide() ? t.space[24] : t.space[8]} bottom={t.space[8]}>
        {/* Both rows share their edges: the washes line up with the bar, the words and icons with its own. */}
        <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
          <If
            when={wide()}
            else={name}
          >
            <Popover
              open={books()}
              onOpenChange={(e) => books.set(e.open)}
              placement="bottom"
              align="start"
              offset={t.space[4]}
              margin={t.space[16]}
              popupStyle={{
                width: t.space[24] * 15,
                maxHeight: windowSize().height * 0.6,
                borderRadius: t.radius.panel,
                borderCurve: "continuous",
                backgroundColor: ink("floating"),
                boxShadow: depth("float"),
                ...menuSurface("top left"),
              }}
              {...menuMotion()}
              trigger={name}
            >
              <Scroll style={{ maxHeight: windowSize().height * 0.6 }}>
                <PickBook flow={flow} busy={busy()} bring={bring} close={() => books.set(false)} />
              </Scroll>
            </Popover>
          </If>
          <Button
            testID="open-search"
            accessibilityLabel="查找知识点"
            onPress={flow.search}
            class="items-center justify-center"
            style={{
              width: t.component.icon.size + 2 * t.space[16],
              height: t.hit.touch,
              borderRadius: t.radius.control,
              borderCurve: "continuous",
            }}
            hoverStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <SymbolIcon name="search" />
          </Button>
        </View>
        <View style={{ height: t.space[8] }} />
        <Where flow={flow} section={() => sections()[Math.min(at(), sections().length - 1)]} />
      </Column>
      <View style={{ height: t.optical.step, backgroundColor: scrolled() ? tint("divider") : "transparent" }} />
      <View class="flex-1">
        <Each of={[flow.book().id + flow.chapter()]} key={(id) => id}>
          {() => (
            <Path
              flow={flow}
              at={(i) => at.set(i)}
              away={(v) => away.set(v)}
              scrolled={(v) => scrolled.set(v)}
              moved={props.scroll}
              recall={recall}
            />
          )}
        </Each>
        <If when={!!away() && !!current()}>
          <Recall
            up={away() === "up"}
            right={Math.max(inset(), (windowSize().width - beside() - across()) / 2)}
            above={cover() + t.space[8]}
            onPress={() => {
              flow.offered.set(undefined);
              flow.target.set(undefined);
              flow.chapter.set(current()!.chapter);
              recall.update((n) => n + 1);
            }}
          />
        </If>
      </View>
      <If when={nav() !== "dock"}>
        <Column narrow top={t.space[8]} bottom={Math.max(t.space[12], lift() - t.space[4])}>
          <Action
            id="continue"
            variant={onto(flow).quiet ? "secondary" : "primary"}
            truncate
            disabled={onto(flow).off}
            label={onto(flow).label}
            onPress={flow.resume}
          />
        </Column>
      </If>
      <Panel open={books() && !wide()} title="换一本书" close={() => books.set(false)}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: t.space[8], paddingBottom: t.space[16] }}>
            <PickBook flow={flow} busy={busy()} bring={bring} close={() => books.set(false)} />
          </View>
        </Scroll>
      </Panel>
      <Notice />
    </View>
  );
}

// What of the path lies under the dock and the button above it.
const cover = () => (nav() === "dock" ? covered(true) + lift() : 0);

// A tile of the path that points to the current one: same corner, same edge, in its color.
function Recall(props: { up: boolean; right: number; above: number; onPress: () => void }) {
  const { down, on, sink } = pressing(() => t.pilot.block.sink);
  const edge = () => "inset 0 0 0 " + t.optical.step + "px " + solid("plain").edge + ", " + side(solid("plain").edge, down());
  return (
    <Button
      testID="recall"
      accessibilityLabel="回到正在学的地方"
      onPress={props.onPress}
      {...on}
      class="absolute items-center justify-center"
      style={{
        right: props.right,
        bottom: props.above,
        width: t.hit.touch,
        height: t.hit.touch,
        borderRadius: t.pilot.stage.compactCorner,
        borderCurve: "continuous",
        backgroundColor: ink("floating"),
        boxShadow: edge(),
        transform: [{ translateY: sink }],
        transitionProperty: "background-color, box-shadow",
        transitionDuration: press(down()),
      }}
      hoverStyle={{ backgroundColor: over("floating", "hover") }}
      activeStyle={{ backgroundColor: over("floating", "pressed") }}
      focusVisibleStyle={{ boxShadow: ring(edge()) }}
    >
      <View style={{ transform: [{ rotate: props.up ? "90deg" : "-90deg" }] }}>
        <SymbolIcon name="back" active />
      </View>
    </Button>
  );
}

type Way = "up" | "down" | undefined;

// One chapter, from top to bottom.
function Path(props: {
  flow: Flow;
  at: (section: number) => void;
  away: (way: Way) => void;
  scrolled: (scrolled: boolean) => void;
  moved: (y: number) => void;
  recall: () => number;
}): JSX.Element {
  const { flow } = props;
  const c = flow.chapter();
  const chapter = flow.book().chapters[c];
  const after = flow.book().chapters[c + 1];
  const tops = signal<number[]>([]);
  const y = signal(0);
  const full = signal(0);
  const height = () => full() - cover();
  let scroll: ScrollRef | undefined;
  const animated = () => !reduced();
  // Where a section's first node begins, just under the bar.
  const start = (i: number) => tops()[i] + heading(i) - air;
  // Where the middle of a step sits on this path, counted from the top.
  const spot = (id?: string) => {
    const s = chapter.sections.findIndex((x) => x.steps.some((step) => step.id === id));
    if (s < 0) return undefined;
    return { s, y: tops()[s] + heading(s) + (chapter.sections[s].steps.findIndex((x) => x.id === id) + 0.5) * row() };
  };
  const measured = () => tops().filter((n) => n !== undefined).length === chapter.sections.length && full() > 0;
  // The bar takes over a section's name as its heading leaves, so it is never said twice.
  function report() {
    if (!measured()) return;
    props.at(Math.max(0, chapter.sections.findLastIndex((_, i) => start(i) <= y() + t.space[8])));
    props.scrolled(y() > 0);
    const step = flow.next();
    const here = spot(step?.id);
    if (!step) return props.away(undefined);
    if (!here) return props.away(step.chapter < c ? "up" : "down");
    props.away(here.y < y() ? "up" : here.y > y() + height() ? "down" : undefined);
  }
  // A step is shown from the start of its section if both fit, with room for its bubble.
  function bring(id: string | undefined, animated: boolean) {
    const at = spot(id);
    if (!at) return;
    const room = flow.offered() ? 3 * row() : row();
    const top = at.y + room <= start(at.s) + height() ? start(at.s) : at.y - height() / 2;
    scroll?.scrollTo({ y: Math.max(0, top), animated });
  }
  // Once shown it is over. Nothing plays again when the map is only looked at.
  requestAnimationFrame(() => flow.fresh.set(undefined));
  let arrived = false;
  effect(() => {
    // Which place to open at: a section asked for, the step just finished, or the current one.
    const target = flow.target();
    if (!measured()) return;
    if (target) {
      const i = chapter.sections.findIndex((s) => s.id === target);
      const first = !arrived;
      arrived = true;
      requestAnimationFrame(() => {
        if (i >= 0) scroll?.scrollTo({ y: Math.max(0, start(i)), animated: !first && animated() });
        else bring(target, false);
        // Asking for the same section again must work.
        flow.target.set(undefined);
      });
      return;
    }
    if (arrived) return;
    arrived = true;
    const id = flow.offered() ?? flow.next()?.id;
    requestAnimationFrame(() => bring(id, false));
  });
  let recalled = props.recall();
  effect(() => {
    if (props.recall() === recalled) return;
    recalled = props.recall();
    bring(flow.next()?.id, animated());
  });
  let index = -1;
  return (
    <Scroll
      testID="path"
      class="flex-1"
      ref={(node) => {
        scroll = node;
      }}
      onLayout={(e) => {
        full.set(e.bounds.size.height);
        report();
      }}
      onScroll={(e) => {
        y.set(Math.max(0, e.offset.y));
        props.moved(y());
        report();
      }}
    >
      <Column narrow>
        {chapter.sections.map((section, s) => (
          <View
            testID={"path-" + section.id}
            onLayout={(e) => {
              const next = [...tops()];
              next[s] = e.bounds.origin.y;
              tops.set(next);
              report();
            }}
          >
            <View class="justify-end" style={{ height: heading(s), paddingBottom: s ? t.space[24] : 0 }}>
              <If when={s > 0}>
                <View class="flex-row items-center" style={{ gap: t.space[16] }}>
                  <Rule />
                  <Text role="header" style={{ ...tool.prompt, color: ink("title"), flexShrink: 1, numberOfLines: 1 }}>
                    {section.number + " " + section.title}
                  </Text>
                  <Rule />
                </View>
              </If>
            </View>
            {section.steps.map((step, i) => (
              <Node
                flow={flow}
                step={step}
                index={++index}
                before={section.steps[i - 1]}
                current={flow.next()?.id === step.id}
                open={() => {
                  // The page moves only when the bubble would not fit under the node.
                  const at = spot(step.id);
                  if (at && at.y + 3 * row() > y() + height())
                    scroll?.scrollTo({ y: at.y - height() / 2, animated: animated() });
                }}
              />
            ))}
          </View>
        ))}
        <View
          class="items-center"
          style={{
            // Tall enough for the last section to reach the bar like any other.
            minHeight:
              chapter.sections.length > 1
                ? Math.max(0, full() - air - chapter.sections.at(-1)!.steps.length * row())
                : 0,
            paddingTop: t.space[32],
            paddingBottom: t.pilot.page.end + cover(),
            gap: t.space[12],
          }}
        >
          <If when={!!after}>
            <Caption>下一章</Caption>
            <Action
              id="next-chapter"
              variant="secondary"
              label={"第 " + (c + 2) + " 章 " + (after?.title ?? "")}
              onPress={() => {
                flow.offered.set(undefined);
                flow.target.set(undefined);
                flow.show(undefined, after!.sections[0].id);
                flow.chapter.set(c + 1);
              }}
            />
          </If>
        </View>
      </Column>
    </Scroll>
  );
}
const Rule = () => <View class="flex-1" style={{ height: t.optical.step, backgroundColor: tint("divider") }} />;
// The first section needs no heading: the bar above it already says the name.
const heading = (s: number) => (s ? Math.ceil(fontScale() * tool.prompt.lineHeight) + t.space[48] + t.space[24] : t.space[24]);
