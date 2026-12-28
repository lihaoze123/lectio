// Draws what a lesson in its sandbox asks for. The lesson sends a tree of known
// components and gets back presses. Answers and verdicts never leave this side.
import { Text, View, batch, computed, effect, cleanup, inputModality, signal, untracked, type JSX, type Signal, type ViewRef, type ViewStyle } from "nsh";
import { Slider } from "nsh/base";
import { Action, StepActions } from "../../src/ui/design/button";
import { Disclosure } from "../../src/ui/design/disclosure";
import { respond, teach } from "../../src/ui/design/motion";
import { Modes } from "../../src/ui/design/samples";
import { Formulas, Heading, Section } from "../../src/ui/design/type";
import { depth, ink, ring, t, tint, tool, type Ink } from "../../src/ui/design/theme";
import { Tray, scaled } from "../primitives/kit";
import { ChoiceList } from "../../src/ui/design/choice";
import { Draft } from "../primitives/reflect";
import { behaviours, type Held, type Run } from "./behaviours";
import "./drawing";
import { Part, type Link } from "./link";
import { Example, Pitfall } from "../content/prose";
import { Formula, InText, Prose } from "./words";
import type { Passage, Plan, Question } from "./manifest";
import { run as start } from "./sandbox";
import { kinds, kindOf, type Thing } from "./views";

type Call = { call: string };
type Props = Record<string, unknown>;
type Raw = { id: number; type: string; props: Props; children: Raw[] };
// A node keeps its place while its number stays, so a change can be played.
type Live = { id: number; type: string; props: Signal<Props>; kids: Signal<Live[]> };
type Room = {
  name: string;
  send: (call: Call, ...args: unknown[]) => void;
  run: (name: string, parts: () => readonly string[]) => Run;
  /** Only on the page itself, not on a board. */
  first?: () => number | undefined;
  // Inside a question every part belongs to it.
  link?: Link;
  selected?: () => boolean;
  note: (n: number) => string | undefined;
  formulas: Readonly<Record<string, Plan>>;
};

type Runs = { program: string; manifest: { questions: readonly Question[]; formulas: Readonly<Record<string, Plan>> } };

/** One running lesson. Pages come and go, what the reader did in it stays. */
export type Reading = { room: Room; roots: () => Live[]; broken: () => string };

/** Starts a lesson. It ends with the component that called this. */
export function read(id: string, lesson: Runs): Reading {
  const roots = signal<Live[]>([]);
  const broken = signal("");
  const known = new Map<number, Live>();
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keep = (raw: Raw): Live => {
    let node = known.get(raw.id);
    if (!node) known.set(raw.id, (node = { id: raw.id, type: raw.type, props: signal(raw.props), kids: signal<Live[]>([]) }));
    else if (!same(untracked(node.props), raw.props)) node.props.set(raw.props);
    list(node.kids, raw.children);
    return node;
  };
  const list = (into: Signal<Live[]>, raw: Raw[]) => {
    const next = raw.map(keep);
    const now = untracked(into);
    if (now.length !== next.length || next.some((n, i) => n !== now[i])) into.set(next);
  };
  const vm = start(
    lesson.program,
    (tree) => batch(() => list(roots, tree)),
    (why) => broken.set(why),
  );
  cleanup(vm.close);
  const tell = vm.send;

  const parts: Record<string, () => readonly string[]> = {};
  const runs: Record<string, Run> = {};
  for (const task of lesson.manifest.questions) runs[task.name] = behaviours[task.use](task, () => parts[task.name]?.() ?? [], task.name);
  const solved = computed(() => JSON.stringify(Object.fromEntries(Object.entries(runs).map(([name, run]) => [name, run.passed()]))));
  let told = untracked(solved);
  effect(() => {
    const now = solved();
    if (now === told) return;
    told = now;
    untracked(() => tell({ results: JSON.parse(now) }));
  });
  const room: Room = {
    name: id,
    send: (call, ...args) => tell({ ...call, args }),
    run(name, of) {
      parts[name] = of;
      return runs[name];
    },
    note: (n) => (roots().findLast((node) => node.type === "Notes")?.props().items as string[] | undefined)?.[n - 1],
    formulas: lesson.manifest.formulas,
  };
  return { room, roots, broken };
}

export function LessonView(props: { id: string; lesson: Runs }) {
  const attempt = signal(0);
  return (
    <Each of={[attempt()]} key={String}>
      {() => <LessonPage id={props.id} reading={read(props.id, props.lesson)} restart={() => attempt.update((n) => n + 1)} />}
    </Each>
  );
}

const opens = (node: Live) => {
  const p = node.props();
  return node.type === "Title" || (node.type === "Heading" && p.level === 2) ? String(p.text) : undefined;
};
// From one heading to the next. The heading itself is left to the page.
function passage(nodes: Live[], title: string): Live[] {
  const from = nodes.findIndex((node) => opens(node) === title);
  if (from < 0) return [];
  const rest = nodes.slice(from + 1);
  const to = rest.findIndex((node) => opens(node) !== undefined);
  return to < 0 ? rest : rest.slice(0, to);
}

// Where on the page a passage of the manifest stands: on its board, or in the first
// node that holds its words. Marks and spaces are not the same on both sides.
const bare = (text: string) => text.replace(/[*_`$\\~\s]|\[\d+\]\(#note=\d+\)|\]\([^)]*\)|\[/g, "");
function holds(node: Live, wanted: Passage) {
  const p = untracked(node.props);
  if (wanted.board) return node.type === "Board" && p.name === wanted.board;
  // What the program fills in was left out.
  const words = wanted.text.split(/ · |…/).map(bare).filter(Boolean);
  const all = bare(JSON.stringify(p));
  return node.type !== "Question" && words.length > 0 && words.every((w) => all.includes(bare(JSON.stringify(w).slice(1, -1))));
}

/** The whole lesson, or only what stands under one of its headings. */
const inText = (room: Room) => (tex: string, color: Ink) => <InText tex={tex} color={color} plan={room.formulas["$" + tex.trim() + "$"]} />;
export function LessonPage(props: { id: string; reading: Reading; part?: string; seek?: Passage; restart: () => void }) {
  const { room, roots, broken } = props.reading;
  const nodes = () => (props.part === undefined ? roots() : passage(roots(), props.part));
  // Looked for once. What the reader does on the page later does not move the mark.
  let sought: number | undefined;
  const found = () => (sought ??= props.seek && nodes().find((n) => holds(n, props.seek!))?.id);
  return (
    <Formulas.Provider value={inText(room)}>
    <View testID={props.id} style={{ gap: t.gap.paragraph }}>
      <Nodes of={nodes()} found={found()} room={{ ...room, first: () => (props.part === undefined ? roots()[0]?.id : undefined) }} />
      <If when={!!broken()}>
        <View testID={props.id + "-broken"} accessibilityLiveRegion="polite" class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.control, color: ink("error"), flexShrink: 1 }}>{"这份讲义停下了：" + broken()}</Text>
          <Action id={props.id + "-restart"} label="重新开始" icon="reset" onPress={props.restart} />
        </View>
      </If>
    </View>
    </Formulas.Provider>
  );
}

function Nodes(props: { of: Live[]; room: Room; found?: number }) {
  return (
    <Each of={props.of} key={(node) => String(node.id)}>
      {(node) =>
        untracked(node).id === props.found ? (
          <Found plain={untracked(node).type !== "Board"}>
            <Draw node={untracked(node)} room={props.room} />
          </Found>
        ) : (
          <Draw node={untracked(node)} room={props.room} />
        )
      }
    </Each>
  );
}

// What a search led to. The page opens with it in view, on a ground of its own.
// A board has one already.
function Found(props: { plain: boolean; children: JSX.Element }) {
  let node: ViewRef | undefined;
  return (
    <View
      testID="found"
      ref={(v) => { node = v; }}
      onLayout={() => node?.reveal({ vertical: "center", animated: false })}
      style={
        props.plain
          ? {
              marginHorizontal: -t.space[8],
              marginVertical: -t.space[8],
              padding: t.space[8],
              borderRadius: t.radius.control,
              borderCurve: "continuous",
              backgroundColor: ink("selected"),
            }
          : {}
      }
    >
      {props.children}
    </View>
  );
}

// The page is set with one distance between paragraphs. A picture or a table
// stands a little freer, a tool freer still, and a new section starts afresh.
const more = (gap: number) => Math.max(0, gap - t.gap.paragraph);
const free = { figure: more(t.gap.block), tool: more(t.pilot.gap.tool), section: more(t.pilot.gap.section) };

const between: Record<string, ViewStyle["justifyContent"]> = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" };
const across: Record<string, ViewStyle["alignItems"]> = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" };
const grounds: Record<string, () => string> = {
  plain: () => "transparent",
  tile: () => tint("tile"),
  muted: () => tint("pressed"),
  action: () => ink("action"),
  selected: () => ink("selected"),
  line: () => ink("outline"),
};
const corners: Record<string, number> = { small: t.radius.small, control: t.radius.control };

function Draw(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const p = <T,>(name: string) => node.props()[name] as T;
  const inside = (more: Partial<Room>) => <Nodes of={node.kids()} room={{ ...room, ...more }} />;
  const length = (name: string) => {
    const n = p<number | undefined>(name);
    return n === undefined ? undefined : scaled(n);
  };
  switch (node.type) {
    case "Title":
      return <Heading title={p<string>("text").split(/(?<=，)/)} />;
    case "Heading":
      // The first thing on a page needs no room above it.
      return (
        <View style={{ paddingTop: room.first?.() === node.id ? 0 : p("level") === 2 ? free.section : free.tool }}>
          <Section title={p<string>("text")}>{<></>}</Section>
        </View>
      );
    case "Prose":
      return (
        <Prose
          markdown={p("markdown")}
          note={room.note}
          follow={(link) => {
            const call = p<Call[]>("calls").find((c) => link === "#call=" + c.call);
            if (call) room.send(call);
          }}
        />
      );
    case "Formula":
      return (
        <View style={{ paddingVertical: room.first ? free.figure : 0 }}>
          <Formula id={room.name + "-formula-" + node.id} tex={p("tex")} plan={room.formulas["$$" + untracked(() => p<string>("tex")) + "$$"]} />
        </View>
      );
    case "Pitfall":
      return (
        <View style={{ paddingVertical: free.figure }}>
          <Pitfall id={room.name + "-pitfall-" + node.id} markdown={p("markdown")} />
        </View>
      );
    case "Example":
      return (
        <View style={{ paddingVertical: free.figure }}>
          <Example
            id={room.name + "-example-" + node.id}
            question={p("question")}
            steps={p<string[]>("steps").map((step) => <Prose markdown={step} note={room.note} follow={() => {}} />)}
            result={p("result")}
          />
        </View>
      );
    // Each opens at its number in the text. Paper has them at the end.
    case "Notes":
      return <></>;
    case "Show":
      return (
        <Disclosure open={p("open")}>
          <View style={{ gap: t.gap.paragraph }}>{inside({})}</View>
        </Disclosure>
      );
    case "Board": {
      const name = untracked(() => p<string>("name"));
      return (
        <View style={{ paddingVertical: free.tool }}>
          <Tray id={name} task={p<string | undefined>("label") ?? ""}>
            {() => <View style={{ gap: t.gap.block }}>{inside({ name, first: undefined })}</View>}
          </Tray>
        </View>
      );
    }
    case "Question":
      return <Asked {...props} />;
    case "Choose":
      return (
        <Modes
          id={room.name + "-" + p("name")}
          label={p("label")}
          labels={p("labels")}
          value={p("value")}
          choose={(i) => room.send(p("onChange"), i)}
        />
      );
    case "Steps": {
      const id = room.name + "-" + untracked(() => p<string>("name"));
      return (
        <View class="flex-row flex-wrap items-center justify-between" style={{ gap: t.gap.inline }}>
          <Text testID={id + "-label"} accessibilityLiveRegion="polite" style={{ ...tool.content, flexShrink: 1, color: ink("title") }}>
            {p<string>("text")}
          </Text>
          <View class="ml-auto">
            <StepActions
              id={id}
              first={p("first")}
              last={p("last")}
              previous={() => room.send(p("onPrevious"))}
              next={() => room.send(p("onNext"))}
            />
          </View>
        </View>
      );
    }
    case "Part": {
      const id = untracked(() => p<string>("part"));
      const own: Link = {
        look: () => (p("lit") ? "lit" : "plain"),
        takes: () => !!p("onPress"),
        press: () => room.send(p("onPress")),
        loose: true,
      };
      return (
        <Part
          id={room.name + "-" + id}
          part={id}
          name={p("name")}
          text={p<string | undefined>("note") ?? ""}
          link={room.link ?? own}
          sign="corner"
          corner={t.radius.control}
          rest={tint("tile")}
          class="items-center justify-center"
          style={{ width: length("width"), height: length("height") }}
        >
          {inside({ selected: () => (room.link ?? own).look(id) === "lit" })}
        </Part>
      );
    }
    case "Box": {
      const placed = () => p("left") !== undefined || p("top") !== undefined;
      return (
        <View
          accessible={!!p("label")}
          accessibilityLabel={p("label")}
          style={{
            flexDirection: p("direction") ?? "column",
            flexWrap: p("wrap") ? "wrap" : "nowrap",
            gap: length("gap"),
            padding: length("padding"),
            alignItems: across[p<string>("align") ?? "stretch"],
            justifyContent: between[p<string>("justify") ?? "start"],
            width: length("width"),
            height: length("height"),
            ...(p("grow") ? { flexGrow: 1, flexBasis: 0, minWidth: 0 } : {}),
            ...(p("center") ? { alignSelf: "center" } : {}),
            ...(placed() ? { position: "absolute", left: 0, top: 0 } : {}),
            // Moved, not laid out again, so that a new place is reached and not jumped to.
            transform: [{ translateX: length("left") ?? 0 }, { translateY: length("top") ?? 0 }, { rotate: p<number>("rotate") ?? 0 }],
            transitionProperty: "transform",
            transitionDuration: teach(),
            borderRadius: p("round") === "full" ? scaled(Math.min(p<number>("width") ?? 999, p<number>("height") ?? 999)) / 2 : corners[p<string>("round")],
            borderCurve: "continuous",
            backgroundColor: grounds[p<string>("tone") ?? "plain"](),
          }}
        >
          {inside(p("tone") === "selected" || room.selected ? { selected: () => p("tone") === "selected" || (!p("tone") && !!room.selected?.()) } : {})}
        </View>
      );
    }
    case "Text": {
      const size = () => p<string>("size") ?? "body";
      const tone = () => p<string | undefined>("tone");
      return (
        <Text
          accessibilityLiveRegion={p("live") ? "polite" : undefined}
          style={{
            ...(size() === "title" ? { ...tool.prompt, lineHeight: t.space[24] } : size() === "small" ? t.type.caption : tool.content),
            fontVariant: "tabular-nums",
            color: ink(room.selected?.() ? "onSelected" : tone() === "action" ? "action" : tone() === "muted" || (size() === "small" && !tone()) ? "secondary" : "title"),
            transitionProperty: "color",
            transitionDuration: respond(),
          }}
        >
          {p<string>("text")}
        </Text>
      );
    }
    case "Button":
      return (
        <View class="flex-row">
          <Action
            id={room.name + "-button-" + node.id}
            label={p("label")}
            variant={p("primary") ? "primary" : "secondary"}
            disabled={p("disabled")}
            onPress={() => room.send(p("onPress"))}
          />
        </View>
      );
    case "Slider":
      return <Range {...props} />;
    default:
      return <Shown {...props} />;
  }
}

// One question. The content comes from the lesson, all the rest from the manifest.
const nameOf = (node: Live) => untracked(() => (node.props() as { name: string }).name);
const partsIn = (nodes: Live[]): string[] =>
  nodes.flatMap((n) => (kinds[n.type.toLowerCase()] ? kindOf(thingOf(n)).parts(thingOf(n)) : n.type === "Part" ? [(n.props() as { part: string }).part] : partsIn(n.kids())));
// What is asked in words, and what is answered in words.
function Words(props: { name: string; run: Run }) {
  const { choice, draft, label, checked } = props.run;
  return (
    <>
      <If when={!!choice}>
        <ChoiceList
          id={props.name + "-option"}
          prompt={label}
          options={choice?.options ?? []}
          value={choice?.value() ?? null}
          correctIndex={choice?.correct()}
          onSelect={(i) => choice!.pick(i)}
        />
      </If>
      <If when={!!draft}>
        <Draft
          id={props.name + "-text"}
          label={label}
          value={draft?.text() ?? ""}
          placeholder="想到什么先写什么"
          height={t.space[48] * 2 + t.space[24]}
          locked={checked()}
          onChange={(text) => draft!.set(text)}
        />
      </If>
    </>
  );
}

/** One question of a lesson by itself, without its words and buttons. The answer is kept by the page. */
export function QuestionPart(props: { id: string; reading: Reading; task: Question; held: Held }) {
  const { reading, task } = props;
  const { room, roots, broken } = reading;
  const node = () => roots().filter((n) => n.type === "Question" && nameOf(n) === task.name);
  const run = behaviours[task.use](task, () => partsIn(node()), props.id, props.held);
  return (
    <Formulas.Provider value={inText(room)}>
    <View style={{ gap: t.gap.block }}>
      <Each of={node().filter((n) => n.kids().length)} key={(n) => String(n.id)}>
        {(n) => (
          <Tray id={props.id + "-content"}>
            {() => <Nodes of={n().kids()} room={{ ...room, name: props.id, link: run.link, first: undefined }} />}
          </Tray>
        )}
      </Each>
      <If when={task.use !== "write"} else={<Tray id={props.id + "-content"}>{() => <Words name={props.id} run={run} />}</Tray>}>
        <Words name={props.id} run={run} />
      </If>
      <If when={!!broken()}>
        <Text testID={props.id + "-broken"} style={{ ...t.type.control, color: ink("error") }}>{"这道题停下了：" + broken()}</Text>
      </If>
    </View>
    </Formulas.Provider>
  );
}

function Asked(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const name = nameOf(node);
  const run = room.run(name, () => partsIn(node.kids()));
  if (!run) return <></>;
  return (
    <View style={{ paddingVertical: free.tool }}>
      <Tray
        id={name}
        task={run.label}
        status={run.status()}
        ready={run.ready()}
        checked={run.checked()}
        passed={run.passed()}
        dirty={run.dirty()}
        labels={run.labels}
        icons={run.icons}
        onClear={run.clear}
        onCheck={run.check}
        onRetry={run.retry}
      >
        {() => (
          <View style={{ gap: t.gap.paragraph }}>
            <Nodes of={node.kids()} room={{ ...room, name, link: run.link, first: undefined }} />
            <Words name={name} run={run} />
          </View>
        )}
      </Tray>
    </View>
  );
}

const thingOf = (node: Live): Thing => {
  const { spots: _, ...rest } = node.props() as { spots?: unknown; id: string };
  return { ...rest, kind: node.type.toLowerCase() };
};
// Content the app draws. What is lit changes often, what it holds seldom: then it is drawn anew.
function Shown(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const spots = () => (node.props() as { spots?: { lit: string[]; leads: string[]; onPart: Call } }).spots;
  const link: Link = room.link ?? {
    look: (part) => (spots()?.lit.includes(part) ? "lit" : "plain"),
    takes: (part) => !!spots()?.leads.includes(part),
    press: (part) => room.send(spots()!.onPart, part),
    loose: true,
  };
  const held = computed(() => JSON.stringify(thingOf(node)));
  const loose = !!room.first;
  return (
    <View style={{ paddingVertical: loose ? free.figure : 0 }}>
    <Each of={[held()]} key={(it) => it}>
      {(it) => {
        const thing = JSON.parse(untracked(it)) as Thing;
        const { View: Draw } = kindOf(thing);
        return <Draw id={room.name + "-" + thing.id} thing={thing} link={link} loose={loose} />;
      }}
    </Each>
    </View>
  );
}

function Range(props: { node: Live; room: Room }) {
  type Held = { label: string; min: number; max: number; step: number; value: number; text?: string; onChange: Call };
  const p = () => props.node.props() as unknown as Held;
  const thumb = t.space[24];
  const focused = signal(false);
  return (
    <View>
      <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
        <Text accessible={false} style={{ ...t.type.control, color: ink("secondary") }}>
          {p().label}
        </Text>
        <Text accessible={false} style={{ ...tool.content, fontVariant: "tabular-nums", color: ink("title") }}>
          {p().text ?? String(p().value)}
        </Text>
      </View>
      <Slider
        testID={props.room.name + "-slider"}
        // The thumb reads out its bare number, whatever accessibilityValue says.
        accessibilityLabel={p().text ? p().label + "，" + p().text : p().label}
        min={p().min}
        max={p().max}
        step={p().step}
        value={p().value}
        onChange={(e) => {
          if (typeof e.value === "number" && e.value !== untracked(p).value) props.room.send(p().onChange, e.value);
        }}
        trackClass="w-full justify-center"
        trackStyle={{ height: t.hit.touch, paddingHorizontal: thumb / 2, cursor: "pointer" }}
        indicatorStyle={{ height: t.space[4], borderRadius: t.radius.small, backgroundColor: tint("divider") }}
        thumbStyle={{
          width: thumb,
          height: thumb,
          borderRadius: thumb / 2,
          backgroundColor: tint("thumb"),
          boxShadow: focused() && inputModality() === "keyboard" ? ring("0 0 0 " + t.optical.step + "px " + ink("outline") + ", " + depth("rest")) : "0 0 0 " + t.optical.step + "px " + ink("outline") + ", " + depth("rest"),
          cursor: "grab",
        }}
        // The thumb takes the focus, so the ring goes there.
        onFocusIn={() => focused.set(true)}
        onFocusOut={() => focused.set(false)}
        style={{ height: t.hit.touch, borderRadius: t.radius.control, borderCurve: "continuous" }}
      />
    </View>
  );
}
