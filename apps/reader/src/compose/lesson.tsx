// Draws what a lesson in its sandbox asks for. The lesson sends a tree of known
// components and gets back presses. Answers and verdicts never leave this side.
import { locale, Text, View, batch, computed, effect, cleanup, signal, untracked, type AnimatedNode, type JSX, type Signal, type ViewRef, type ViewStyle, windowSize } from "nsh";
import { felt } from "../ui/design/feel";
import { Range } from "../ui/design/range";
import { Action, StepActions } from "../ui/design/button";
import { Disclosure } from "../ui/design/disclosure";
import { explain, lead, respond, span } from "../ui/design/motion";
import { Segmented } from "../ui/design/segmented";
import { Formulas, Heading, Section } from "../ui/design/type";
import { ink, reduced, t, tint, tool, type Ink, scaled } from "../ui/design/theme";
import { Tray } from "../primitives/kit";
import { ChoiceList } from "../ui/design/choice";
import { Draft } from "../ui/design/field";
import { behaviours, hold, type Held, type Run } from "./behaviours";
import { Standing, type Stand } from "./blocks";
import "./chart";
import "./drawing";
import { Held as Foot, InRow, Turns, fit, foots, lies, type Fit } from "./fit";
import { Part, type Link } from "./link";
import { Timeline, Told, clock, inView, type Clock } from "./timeline";
import { Photo, Photos, type Source } from "./photo";
import { cut, type Beat } from "./film";
import { EditSequence } from "./edit";
import { Example, Pitfall } from "../content/prose";
import { Formula, InText, Prose } from "./words";
import type { Passage, Plan, Question } from "./manifest";
import { run as start } from "./sandbox";
import { kinds, kindOf, type Thing } from "./views";
import { Coming } from "../ui/design/waiting";
import { tr } from "../ui/words";

type Call = { call: string };
type Props = Record<string, unknown>;
type Raw = { id: number; type: string; props: Props; children: Raw[] };
// A node keeps its place while its number stays, so a change can be played.
type Live = { id: number; raw: number; type: string; props: Signal<Props>; kids: Signal<Live[]> };
type Room = {
  name: string;
  send: (call: Call, ...args: unknown[]) => void;
  /** What a player presses. It does not stop the player, as the reader does. */
  carry: (call: Call, ...args: unknown[]) => void;
  /** The demonstration that goes on by itself. */
  playing: Signal<string | undefined>;
  /** How far the reader has gone in a walk. The lesson draws it. */
  walked: (name: string, moves: readonly string[]) => void;
  run: (name: string, parts: () => readonly string[]) => Run;
  /** Only on the page itself, not on a board. */
  first?: () => number | undefined;
  // Inside a question every part belongs to it.
  link?: Link;
  selected?: () => boolean;
  /** On a block, where words are as heavy as on every other block. */
  strong?: boolean;
  /** Inside a box. */
  deep?: boolean;
  /** The steps of the board on one clock, for what can be acted out. */
  clock?: Clock;
  /** Inside what the steps show: how a thing was in the picture before, and what is lit in it. */
  film?: { was: (raw: number) => Props | undefined; go: () => AnimatedNode | undefined; lit: (raw: number) => Props | undefined };
  /** Puts a picture of a film where the last one was. */
  put: (into: Signal<Live[]>, raw: Raw[], known: Map<number, Live>) => void;
  /** How long what moves waits for the words. */
  wait?: () => number;
  /** How a board with steps makes do with the screen. */
  fit?: Fit;
  note: (n: number) => string | undefined;
  formulas: Readonly<Record<string, Plan>>;
  picture: (name: string) => Source | undefined;
};

export type Runs = { program: string; manifest: { questions: readonly Question[]; formulas: Readonly<Record<string, Plan>>; pictures?: Readonly<Record<string, string>> }; photos?: Readonly<Record<string, Source>>; answers?: Readonly<Record<string, readonly string[]>> };

/** One running lesson. Pages come and go, what the reader did in it stays. */
export type Reading = {
  room: Room;
  roots: () => Live[];
  broken: () => string;
  /** The piece of the page that was used last. Where it stands still, that is said. */
  used: Signal<number | undefined>;
  /** Started again: the piece that was used last. The page comes back to it. */
  back?: number;
  /** The author saved it. What did not change stays as it stands, answers too. */
  swap: (lesson: Runs) => void;
};

// Which nodes of the page go on as nodes of the changed lesson: the longest run
// of the same kinds in the same order.
function pair(old: readonly string[], now: readonly string[]) {
  const best = old.map(() => now.map(() => 0));
  const at = (i: number, j: number) => best[i]?.[j] ?? 0;
  for (let i = old.length - 1; i >= 0; i--)
    for (let j = now.length - 1; j >= 0; j--) best[i][j] = old[i] === now[j] ? 1 + at(i + 1, j + 1) : Math.max(at(i + 1, j), at(i, j + 1));
  const found = new Map<number, number>();
  for (let i = 0, j = 0; i < old.length && j < now.length; )
    if (old[i] === now[j]) found.set(j++, i++);
    else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  return found;
}

/** Starts a lesson. It ends with the component that called this. */
export function read(id: string, lesson: Runs, back?: number): Reading {
  const roots = signal<Live[]>([]);
  const broken = signal("");
  const used = signal<number | undefined>(undefined);
  // By the number in the program. Another program numbers from the top again.
  let known = new Map<number, Live>();
  let past = 0;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const keep = (raw: Raw, was?: Live, anew?: ReadonlySet<string>, by = known): Live => {
    const id = past + raw.id;
    let node = was ?? by.get(id);
    if (!node) node = { id, raw: raw.id, type: raw.type, props: signal(raw.props), kids: signal<Live[]>([]) };
    else if (!same(untracked(node.props), raw.props)) node.props.set(raw.props);
    node.raw = raw.id;
    by.set(id, node);
    list(node.kids, raw.children, anew, by);
    return node;
  };
  // What a view reads only once has to be the same for the view to stay.
  const kind = (type: string, p: Props) => JSON.stringify([type, ["Steps", "Board", "Question", "Choose"].includes(type) ? p.name : type === "Part" ? p.part : ["Formula", "Example"].includes(type) ? p : ""]);
  /** `anew`: the first tree of a changed lesson, with the questions that changed. */
  const list = (into: Signal<Live[]>, raw: Raw[], anew?: ReadonlySet<string>, by = known) => {
    const now = untracked(into);
    const from = anew && pair(now.map((n) => kind(n.type, untracked(n.props))), raw.map((r) => (r.type === "Question" && anew.has(String(r.props.name)) ? "" : kind(r.type, r.props))));
    const next = raw.map((r, i) => keep(r, now[from?.get(i) ?? -1], anew, by));
    if (now.length !== next.length || next.some((n, i) => n !== now[i])) into.set(next);
  };
  let vm = start(
    lesson.program,
    (tree) => batch(() => list(roots, tree)),
    (why) => broken.set(why),
  );
  const tell = (event: object) => vm.send(event);

  const parts: Record<string, () => readonly string[]> = {};
  const formulas = { ...lesson.manifest.formulas };
  // Read where a photo is drawn: the author may put another one under the same name.
  const now = signal(lesson);
  const picture = (name: string) => now().photos?.[now().manifest.pictures?.[name] ?? ""];
  const make = (task: Question) => behaviours[task.use](task, () => parts[task.name]?.() ?? [], task.name, hold(lesson.answers?.[task.name]));
  const runs = signal<Record<string, Run>>(Object.fromEntries(lesson.manifest.questions.map((task) => [task.name, make(task)])));
  const solved = computed(() => JSON.stringify(Object.fromEntries(Object.entries(runs()).map(([name, run]) => [name, run.passed()]))));
  // What opens answered has to be told too.
  let told = lesson.answers ? "" : untracked(solved);
  const report = () => {
    const now = untracked(solved);
    if (now === told) return;
    told = now;
    tell({ results: JSON.parse(now) });
  };
  effect(() => {
    solved();
    untracked(report);
  });

  const gone: Record<string, readonly string[]> = {};
  const walked = (name: string, moves: readonly string[]) => {
    if (same(gone[name] ?? [], moves)) return;
    gone[name] = moves;
    tell({ moves: { [name]: moves } });
  };

  // The changed lesson starts beside the old one and takes over with its first
  // tree, so the page is never empty and keeps its place.
  let coming: typeof vm | undefined;
  const swap = (next: Runs) => {
    coming?.close();
    let here = false;
    const mine = start(
      next.program,
      (tree) => {
        if (here) return batch(() => list(roots, tree));
        here = true;
        const before = new Map(lesson.manifest.questions.map((q) => [q.name, q]));
        const anew = new Set(next.manifest.questions.filter((q) => !same(before.get(q.name), q)).map((q) => q.name));
        vm.close();
        vm = mine;
        coming = undefined;
        lesson = next;
        known = new Map();
        past += 1_000_000;
        batch(() => {
          Object.assign(formulas, next.manifest.formulas);
          now.set(next);
          const old = untracked(runs);
          // It may think a question solved that has changed, or not know of one that is.
          told = "";
          runs.set(Object.fromEntries(next.manifest.questions.map((q) => [q.name, anew.has(q.name) ? make(q) : old[q.name]])));
          list(roots, tree, anew);
          broken.set("");
        });
        report();
        for (const name of anew) delete gone[name];
        if (Object.keys(gone).length) tell({ moves: gone });
      },
      (why) => {
        coming = undefined;
        broken.set(why);
      },
    );
    coming = mine;
  };
  cleanup(() => {
    vm.close();
    coming?.close();
  });
  const playing = signal<string | undefined>(undefined);
  const room: Room = {
    name: id,
    send: (call, ...args) => {
      playing.set(undefined);
      tell({ ...call, args });
    },
    carry: (call, ...args) => tell({ ...call, args }),
    playing,
    walked,
    run(name, of) {
      parts[name] = of;
      return untracked(runs)[name];
    },
    put: (into, raw, own) => list(into, raw, undefined, own),
    note: (n) => (roots().findLast((node) => node.type === "Notes")?.props().items as string[] | undefined)?.[n - 1],
    formulas,
    picture,
  };
  return { room, roots, broken, used, back, swap };
}

/** Another `lesson` takes the place of the one that runs. `attempt` starts it afresh. */
export function LessonView(props: { id: string; lesson: Runs; attempt?: number; onRestart?: () => void }) {
  const attempt = signal(0);
  let back: number | undefined;
  return (
    <Each of={[attempt() + "-" + (props.attempt ?? 0)]} key={String}>
      {() => {
        let now = untracked(() => props.lesson);
        const reading = read(props.id, now, back);
        back = undefined;
        effect(() => {
          const next = props.lesson;
          if (next === now) return;
          now = next;
          untracked(() => reading.swap(next));
        });
        const restart = () => {
          back = untracked(reading.used);
          props.onRestart?.();
          attempt.update((n) => n + 1);
        };
        return <LessonPage id={props.id} reading={reading} restart={restart} plainly />;
      }}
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
export function LessonPage(props: { id: string; reading: Reading; part?: string; seek?: Passage; restart: () => void; plainly?: boolean }) {
  const { room, roots, broken, used } = props.reading;
  const nodes = () => (props.part === undefined ? roots() : passage(roots(), props.part));
  // A long lesson comes from the top down, a little with each frame, so that its beginning is
  // there at once. Where some place further down is wanted, all of it comes together.
  const come = signal(props.seek || props.reading.back !== undefined ? Infinity : 1);
  const whole = () => nodes().length <= come();
  effect(() => {
    if (whole()) return;
    const frame = requestAnimationFrame(() => come.set(untracked(come) + 1));
    return () => cancelAnimationFrame(frame);
  });
  // Looked for once. What the reader does on the page later does not move the mark.
  let sought: number | undefined;
  const found = () => (sought ??= props.seek && nodes().find((n) => holds(n, props.seek!))?.id);
  const stopped = () => <Stopped id={props.id} why={broken()} blank={!roots().length} plainly={props.plainly} restart={props.restart} />;
  return (
    <Photos.Provider value={room.picture}>
    <Formulas.Provider value={inText(room)}>
    <View testID={props.id} style={{ gap: t.gap.paragraph, minHeight: whole() ? 0 : windowSize().height * 2 }}>
      <If when={!roots().length && !broken()}>
        <Coming id={props.id + "-coming"} />
      </If>
      <Nodes of={whole() ? nodes() : nodes().slice(0, come())} found={found()} room={{ ...room, first: () => (props.part === undefined ? roots()[0]?.id : undefined) }} used={used} back={props.reading.back} after={(id) => <If when={!!broken() && used() === id}>{stopped()}</If>} />
      <If when={!!broken() && !nodes().some((node) => node.id === used())}>{stopped()}</If>
    </View>
    </Formulas.Provider>
    </Photos.Provider>
  );
}

// The program has ended. What it drew stays, so the text can still be read. This stands
// under the tool that was used last, where the reader is looking.
function Stopped(props: { id: string; why: string; blank: boolean; plainly?: boolean; restart: () => void }) {
  const told = signal(!!props.plainly && !abroad(props.why));
  let node: ViewRef | undefined;
  let shown = false;
  return (
    <View
      ref={(v) => { node = v; }}
      onLayout={() => {
        if (!shown && !props.blank) node?.reveal({ vertical: "nearest", animated: !reduced() });
        shown = true;
      }}
      testID={props.id + "-broken"}
      accessibilityLiveRegion="polite"
      style={{ padding: t.space[16], paddingBottom: t.space[8], gap: t.space[8], borderRadius: t.radius.panel, borderCurve: "continuous", backgroundColor: ink("experiment") }}
    >
      <Text style={{ ...tool.prompt, color: ink("title") }}>{tr(props.blank ? "lesson.unopened" : "lesson.stopped")}</Text>
      <Text style={{ ...tool.content, color: ink("body") }}>{tr(props.blank ? "lesson.unopenedWhy" : "lesson.stoppedWhy")}</Text>
      <Disclosure open={told()}>
        <Text testID={props.id + "-why"} style={{ ...t.type.nav, color: ink("secondary"), userSelect: "text" }}>{props.why}</Text>
      </Disclosure>
      <View class="flex-row" style={{ marginLeft: -t.component.control.padX, gap: t.gap.inline }}>
        <Action id={props.id + "-restart"} label={tr(props.blank ? "lesson.retry" : "lesson.restart")} icon="reset" onPress={props.restart} />
        <If when={!told()}>
          <Action id={props.id + "-reason"} label={tr("lesson.reason")} onPress={() => told.set(true)} />
        </If>
      </View>
    </View>
  );
}

function Nodes(props: { of: Live[]; room: Room; found?: number; used?: Signal<number | undefined>; back?: number; after?: (id: number) => JSX.Element }) {
  // Whatever is pressed deep inside a piece counts as that piece.
  const inside = (id: number): Room => {
    const { room, used } = props;
    if (!used) return room;
    return { ...room, send: (...call) => { used.set(id); room.send(...call); }, carry: (...call) => { used.set(id); room.carry(...call); } };
  };
  return (
    <Each of={props.of} key={(node) => String(node.id)}>
      {(node) => {
        const own = untracked(node);
        const room = untracked(() => inside(own.id));
        return (
          <>
            <If when={own.id === props.found} else={<If when={own.id === props.back} else={<Draw node={own} room={room} />}><Back><Draw node={own} room={room} /></Back></If>}>
              <Found plain={own.type !== "Board"}>
                <Draw node={own} room={room} />
              </Found>
            </If>
            {props.after?.(own.id)}
          </>
        );
      }}
    </Each>
  );
}

// In view again after a restart, once.
function Back(props: { children: JSX.Element }) {
  let node: ViewRef | undefined;
  let shown = false;
  return (
    <View
      ref={(v) => { node = v; }}
      onLayout={() => {
        if (!shown) requestAnimationFrame(() => node?.reveal({ vertical: "center", animated: false }));
        shown = true;
      }}
    >
      {props.children}
    </View>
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
    case "Photo":
      return (
        <View style={{ paddingVertical: room.first ? free.figure : 0 }}>
          <Photo id={room.name + "-photo-" + untracked(() => p<string>("src"))} src={p("src")} label={p("label")} caption={p("caption")} width={p("width")} height={p("height")} />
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
      // What goes on by itself, or has a picture for every step, is on a clock.
      const acts = (nodes: Live[]): boolean => nodes.some((n) => n.type === "Film" || (n.type === "Blocks" && !!n.props().steps) || acts(n.kids()));
      const steps = untracked(() => {
        const all = node.kids().find((n) => n.type === "Steps");
        return all?.props().play || acts(node.kids()) ? all : undefined;
      });
      if (steps) return <Course {...props} name={name} steps={steps} />;
      if (untracked(() => node.kids().at(-1)?.type === "Steps")) return <Stepped {...props} name={name} foot={foots.row} />;
      return (
        <View style={{ paddingVertical: free.tool }}>
          <Tray id={name} task={p<string | undefined>("label") ?? ""}>
            {() => (
              <View style={{ gap: t.gap.block }}>{inside({ name, first: undefined })}</View>
            )}
          </Tray>
        </View>
      );
    }
    case "Question":
      return <Asked {...props} />;
    case "Choose":
      return (
        <Segmented
          id={room.name + "-" + p("name")}
          label={p("label")}
          labels={p("labels")}
          value={p("value")}
          choose={(i) => room.send(p("onChange"), i)}
        />
      );
    case "Steps": {
      const id = room.name + "-" + untracked(() => p<string>("name"));
      if (room.clock) {
        const { clock } = room;
        const texts = () => p<string[]>("texts");
        const bar = untracked(() => !!p("play"));
        const line = (tight = false) => <Timeline id={id} clock={clock} bar={bar} tight={tight} words={(i) => texts()[i] ?? ""} />;
        return (
          <If when={!room.fit?.held()} else={
            <Foot id={id} fit={room.fit!}>
              <If when={bar} else={<InRow id={id} fit={room.fit!} text={texts()[clock.now()] ?? ""} first={clock.now() === 0} last={clock.over()} previous={() => clock.go(clock.now() - 1)} next={clock.next} />}>
                <Told id={id} texts={texts()} now={clock.now()} />
                {line(room.fit!.width() < t.container.sequence)}
              </If>
            </Foot>
          }>
            {line()}
          </If>
        );
      }
      return (
        <If
          when={!room.fit?.held()}
          else={<Foot id={id} fit={room.fit!}><InRow id={id} fit={room.fit!} text={p("text")} first={p("first")} last={p("last")} previous={() => room.send(p("onPrevious"))} next={() => room.send(p("onNext"))} /></Foot>}
        >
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
        </If>
      );
    }
    case "Film":
      return <Film {...props} />;
    case "Part": {
      const id = () => p<string>("part");
      const now = () => (room.film?.lit(node.raw) ?? node.props()) as { lit?: boolean; onPress?: Call };
      const own: Link = {
        look: () => (now().lit ? "lit" : "plain"),
        takes: () => !!now().onPress,
        press: () => room.send(now().onPress!),
        loose: true,
      };
      // In a question the look of a part is for the verdict to say.
      if (untracked(() => p("block")) && !room.link)
        return (
          <Standing
            id={room.name + "-" + id()}
            name={p("name")}
            note={p<string | undefined>("note")}
            stand={p<Stand>("block") ?? "up"}
            turn={p<number | undefined>("turn") ?? 0}
            lit={!!now().lit}
            size={length("width") ?? scaled(t.space[48])}
            press={now().onPress && (() => room.send(now().onPress!))}
          >
            {inside({ strong: true })}
          </Standing>
        );
      return (
        <Part
          id={room.name + "-" + id()}
          part={id()}
          name={p("name")}
          text={p<string | undefined>("note") ?? ""}
          link={room.link ?? own}
          sign="corner"
          raised={!!room.link}
          corner={t.radius.control}
          rest={tint("tile")}
          class="items-center justify-center"
          style={{ width: length("width"), height: length("height") }}
        >
          {inside({ selected: () => (room.link ?? own).look(id()) === "lit" })}
        </Part>
      );
    }
    case "Box": {
      // In a film it stands between where it was and where it goes.
      const was = () => room.film?.was(node.raw);
      const go = () => room.film?.go();
      const slide = (name: "left" | "top" | "rotate", size: (n: number) => number) => {
        const [from, to] = [size((was()?.[name] as number | undefined) ?? 0), size(p<number | undefined>(name) ?? 0)];
        return go() && was() && from !== to ? go()!.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) : to;
      };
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
            // Content that can make do with less is held to the room there is.
            ...(p("width") === undefined && !placed() ? { maxWidth: "100%" } : {}),
            width: length("width"),
            height: length("height"),
            ...(p("grow") ? { flexGrow: 1, flexBasis: 0, minWidth: 0 } : {}),
            ...(p("center") ? { alignSelf: "center" } : {}),
            ...(placed() ? { position: "absolute", left: 0, top: 0 } : {}),
            // Moved, not laid out again, so that a new place is reached and not jumped to.
            transform: [{ translateX: slide("left", scaled) }, { translateY: slide("top", scaled) }, { rotate: slide("rotate", (n) => n) }],
            ...(go() && !was() ? { opacity: go() } : {}),
            transitionProperty: room.film ? "none" : "transform",
            transitionDuration: explain(),
            transitionDelay: room.wait?.() ?? 0,
            borderRadius: p("round") === "full" ? scaled(Math.min(p<number>("width") ?? 999, p<number>("height") ?? 999)) / 2 : corners[p<string>("round")],
            borderCurve: "continuous",
            backgroundColor: grounds[p<string>("tone") ?? "plain"](),
          }}
        >
          {inside({ deep: true, ...(p("tone") === "selected" || room.selected ? { selected: () => p("tone") === "selected" || (!p("tone") && !!room.selected?.()) } : {}) })}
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
            ...(room.strong ? { fontWeight: t.weight.strong } : {}),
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
    case "Sequence":
      if (!untracked(() => p("onEdit"))) return <Shown {...props} />;
      return (
        <EditSequence
          id={room.name + "-" + untracked(() => p<string>("id"))}
          items={p<{ text: string }[]>("items").map((item) => item.text)}
          choices={p("edit")}
          first={p("first")}
          lit={(part) => !!p<{ lit: string[] } | undefined>("spots")?.lit.includes(part)}
          change={(items) => room.send(p("onEdit"), items)}
        />
      );
    case "Slider":
      return <Amount {...props} />;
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
          placeholder={tr("lesson.write")}
          height={t.space[48] * 2 + t.space[24]}
          locked={checked()}
          onChange={(text) => draft!.set(text)}
        />
      </If>
    </>
  );
}

// Where the reader is on the way, and one step back.
function Going(props: { name: string; task: string; run: Run; room: Room }) {
  const { walk } = props.run;
  if (!walk) return <></>;
  effect(() => {
    const moves = walk.moves();
    untracked(() => props.room.walked(props.task, moves));
  });
  return (
    <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline, minHeight: t.hit.touch }}>
      <Text testID={props.name + "-going"} accessibilityLiveRegion="polite" style={{ ...tool.content, flexShrink: 1, color: ink("title") }}>
        {walk.said()}
      </Text>
      <If when={!!walk.back}>
        <Action id={props.name + "-back"} label={tr("lesson.previous")} onPress={() => walk.back?.()} />
      </If>
    </View>
  );
}

/** The sandbox gives its reasons in Chinese, for authors. A reader of another language is not shown them. */
const abroad = (why: string) => /\p{Script=Han}/u.test(why) && !locale().startsWith("zh");
const failure = (why: string) => (abroad(why) ? tr("lesson.brokenQuestionPlain") : tr("lesson.brokenQuestion", { why }));
// Words of one's own are neither right nor wrong.
const outcome = (run: Run) => ({ checked: run.checked, passed: () => (run.draft ? undefined : run.passed()), tried: run.ready });

/** One question of a lesson by itself, without its words and buttons. The answer is kept by the page. */
export function QuestionPart(props: { id: string; reading: Reading; task: Question; held: Held }) {
  const { reading, task } = props;
  const { room, roots, broken } = reading;
  const node = () => roots().filter((n) => n.type === "Question" && nameOf(n) === task.name);
  const run = behaviours[task.use](task, () => partsIn(node()), props.id, props.held);
  felt(outcome(run));
  return (
    <Photos.Provider value={room.picture}>
    <Formulas.Provider value={inText(room)}>
    <View style={{ gap: t.gap.block }}>
      <Each of={node().filter((n) => n.kids().length)} key={(n) => String(n.id)}>
        {(n) => (
          <Tray id={props.id + "-content"}>
            {() => (
              <View style={{ gap: t.gap.paragraph }}>
                <Nodes of={n().kids()} room={{ ...room, name: props.id, link: run.link, first: undefined }} />
                <Going name={props.id} task={task.name} run={run} room={room} />
              </View>
            )}
          </Tray>
        )}
      </Each>
      <If when={!!run.board}>
        <Tray id={props.id + "-content"}>{(width) => run.board!(width)}</Tray>
      </If>
      <If when={task.use !== "write"} else={<Tray id={props.id + "-content"}>{() => <Words name={props.id} run={run} />}</Tray>}>
        <Words name={props.id} run={run} />
      </If>
      <If when={!!broken()}>
        <Text testID={props.id + "-broken"} style={{ ...t.type.control, color: ink("error") }}>{failure(broken())}</Text>
      </If>
    </View>
    </Formulas.Provider>
    </Photos.Provider>
  );
}

function Asked(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const name = nameOf(node);
  const run = room.run(name, () => partsIn(node.kids()));
  if (!run) return <></>;
  felt(outcome(run));
  return (
    <View style={{ paddingVertical: free.tool }}>
      <Tray
        id={name}
        task={run.label}
        status={run.status()}
        ready={run.ready()}
        checked={run.checked()}
        passed={outcome(run).passed()}
        dirty={run.dirty()}
        labels={run.labels}
        icons={run.icons}
        onClear={run.clear}
        onCheck={run.check}
        onRetry={run.retry}
      >
        {(width) => (
          <View style={{ gap: t.gap.paragraph }}>
            {run.board?.(width)}
            <Nodes of={node.kids()} room={{ ...room, name, link: run.link, first: undefined }} />
            <Going name={name} task={name} run={run} room={room} />
            <Words name={name} run={run} />
          </View>
        )}
      </Tray>
    </View>
  );
}

const thingFrom = (type: string, props: Props): Thing => {
  const { spots: _, ...rest } = props as { spots?: unknown; id: string };
  return { ...rest, kind: type.toLowerCase() };
};
const thingOf = (node: Live) => thingFrom(node.type, node.props());
// Content the app draws. What is lit changes often, what it holds seldom: then it is drawn anew.
function Shown(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const spots = () => ((room.film?.lit(node.raw) ?? node.props()) as { spots?: { lit: string[]; leads: string[]; onPart: Call } }).spots;
  // Deep inside what an author made, only the parts made there are answered with.
  const link: Link = room.link && room.deep ? { look: () => "plain", blank: room.link.blank } : room.link ?? {
    look: (part) => (spots()?.lit.includes(part) ? "lit" : "plain"),
    takes: (part) => !!spots()?.leads.includes(part),
    press: (part) => room.send(spots()!.onPart, part),
    loose: true,
  };
  const held = computed(() => JSON.stringify(thingOf(node)));
  const stays = !!kindOf(untracked(() => thingOf(node))).stays;
  const loose = !!room.first;
  const film = room.film && (() => {
    const was = room.film!.was(node.raw);
    return { from: was && thingFrom(node.type, was), go: room.film!.go() };
  });
  return (
    <View style={{ maxWidth: "100%", paddingVertical: loose ? free.figure : 0 }}>
    <Each of={[held()]} key={(it) => (stays ? "" : it)}>
      {(it) => {
        const thing = computed(() => JSON.parse(it()) as Thing);
        const { View: Draw } = kindOf(untracked(thing));
        return <Draw id={room.name + "-" + thing().id} thing={thing()} link={link} loose={loose} clock={room.clock} film={film} wait={room.wait} rows={() => room.fit?.rows(thing().id)} />;
      }}
    </Each>
    </View>
  );
}

// Words and controls. All the rest on a board is something to look at.
const besides = ["Prose", "Text", "Choose", "Slider", "Button", "Steps", "Show"];
const within = (n: Live, id: unknown): boolean => id !== undefined && (n.props().id === id || n.kids().some((x) => within(x, id)));
const whole = (n: Live): unknown => [n.props(), n.kids().map(whole)];

// A board with steps that has to be seen as a whole. `clock` when they are acted out.
function Stepped(props: { node: Live; room: Room; name: string; foot: number; clock?: Clock; told?: () => JSX.Element }) {
  const { node, room, name, clock } = props;
  const drawn = (n: Live) => !!kinds[n.type.toLowerCase()];
  const looked = (n: Live) => !besides.includes(n.type);
  const called = (n: Live) => (drawn(n) ? thingOf(n).id : "node-" + n.id);
  const first = () => {
    const at = node.kids().findIndex(looked);
    return at < 0 ? node.kids().length - 1 : at;
  };
  const pictures = computed(() =>
    node.kids().filter(looked).map((n) =>
      drawn(n)
        ? { id: called(n), thing: thingOf(n), now: JSON.stringify([(n.props().spots as { lit: string[] } | undefined)?.lit, n.props().now]) }
        : { id: called(n), now: clock ? String(clock.now()) : JSON.stringify(whole(n)) },
    ),
  );
  let view: ViewRef | null = null;
  let look = (_: number) => {};
  return (
    <View ref={(v) => { view = v; }} onLayout={(e) => look(e.bounds.size.height - 2 * free.tool)} style={{ paddingVertical: free.tool }}>
      <Tray id={name} task={(node.props().label as string | undefined) ?? ""}>
        {(width, inset) => {
          const it = fit({ width, inset, foot: props.foot, keep: () => { const at = node.kids().find((n) => within(n, node.props().keep)); return at && called(at); }, pictures });
          const lie = lies(name, it, () => view);
          look = (height) => { it.stands(height); lie(); };
          const own: Room = { ...room, name, first: undefined, fit: it };
          return (
            <View style={{ gap: t.gap.block }}>
              <If when={!!props.told && !it.held()}>{props.told?.()}</If>
              <If when={first() > 0}>
                <View testID={name + "-lead"} onLayout={(e) => it.measure("", e.bounds.size.height + t.gap.block)} style={{ gap: t.gap.block }}>
                  <Nodes of={node.kids().slice(0, first())} room={own} />
                </View>
              </If>
              <Turns id={name} fit={it} />
              <Each of={node.kids().slice(first())} key={(n) => String(n.id)}>
                {(n) => {
                  const kid = untracked(n);
                  if (!looked(kid)) return <Draw node={kid} room={own} />;
                  const id = () => called(kid);
                  return (
                    <If when={it.shown(id())}>
                      <View style={{ minHeight: it.least(id()) }}>
                        <View onLayout={(e) => it.measure(id(), e.bounds.size.height)}>
                          <Draw node={kid} room={own} />
                        </View>
                      </View>
                    </If>
                  );
                }}
              </Each>
            </View>
          );
        }}
      </Tray>
    </View>
  );
}

// A board whose steps are acted out. The app keeps the time and tells the lesson
// which step it is at. A link of the lesson may set the step as well.
function Course(props: { node: Live; room: Room; name: string; steps: Live }) {
  const { node, room, name, steps } = props;
  const p = () => steps.props() as { name: string; now: number; texts: string[]; onStep: Call; times?: (number | null)[]; waits?: (number | null)[] };
  const id = name + "-" + untracked(p).name;
  let view: ViewRef | null = null;
  // What the lesson has been told and has not yet drawn.
  let told: number[] = [];
  const it = clock({
    id,
    count: () => p().texts.length,
    from: untracked(p).now,
    words: (i) => untracked(p).texts[i] ?? "",
    times: (i) => p().times?.[i],
    waits: (i) => p().waits?.[i],
    tell: (i) => {
      told.push(i);
      room.carry(untracked(p).onStep, i);
    },
    playing: room.playing,
    seen: () => inView(view),
  });
  effect(() => {
    const { now } = p();
    const known = told.lastIndexOf(now);
    if (known >= 0) told = told.slice(known + 1);
    else if (now !== untracked(it.now)) untracked(() => it.go(now));
  });
  const own: Room = { ...room, clock: it, wait: () => (it.on() ? lead(p().texts[it.now()] ?? "") : 0) };
  const bar = untracked(() => !!steps.props().play);
  return (
    <View ref={(v) => { view = v; }}>
      <Stepped node={node} room={own} name={name} clock={it} foot={bar ? foots.bar : foots.row} told={() => <Told id={id} texts={p().texts} now={it.now()} />} />
    </View>
  );
}

// What the steps show. All pictures are there from the start, and the clock says
// between which two of them it is.
function Film(props: { node: Live; room: Room }) {
  const { node, room } = props;
  const clock = room.clock!;
  const p = () => node.props() as unknown as { beats: Beat[]; frames: Raw[][] };
  const cuts = computed(() => cut(p().beats));
  clock.join("film-" + node.id, cuts);
  const places = computed(() => cuts().flatMap(({ turns }, i) => turns.map((turn) => {
    const at = (time: number) => i - 1 + (time * clock.slower(i)) / clock.lasts(i);
    return { ...turn, begins: at(turn.begins), ends: at(turn.ends) };
  })));
  const now = computed(() => places().findLastIndex((turn) => turn.begins < clock.here() - 1e-6));
  const propsIn = (nodes: Raw[], into = new Map<number, Props>()) => {
    for (const n of nodes) {
      into.set(n.id, n.props);
      propsIn(n.children, into);
    }
    return into;
  };
  const lit = computed(() => {
    const all = new Map<number, Props>();
    const see = (nodes: Live[]) => nodes.forEach((n) => (all.set(n.raw, n.props()), see(n.kids())));
    see(node.kids());
    return all;
  });
  const kids = signal<Live[]>([]);
  const known = new Map<number, Live>();
  const turn = signal<{ was?: Map<number, Props>; go?: AnimatedNode }>({});
  const show = () => {
    const [{ frames, beats }, it] = [p(), places()[now()]];
    untracked(() => batch(() => {
      turn.set(it ? { was: propsIn(frames[it.from]), go: span(clock.value, it.begins, it.ends, it.smooth) } : {});
      room.put(kids, frames[it ? it.to : beats[0].frames[0]], known);
    }));
  };
  untracked(show);
  effect(show);
  return <Nodes of={kids()} room={{ ...room, film: { was: (raw) => turn().was?.get(raw), go: () => turn().go, lit: (raw) => lit().get(raw) } }} />;
}

function Amount(props: { node: Live; room: Room }) {
  type Held = { label: string; min: number; max: number; step: number; value: number; text?: string; onChange: Call };
  const p = () => props.node.props() as unknown as Held;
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
      <Range
        id={props.room.name + "-slider"}
        // The thumb reads out its bare number, whatever accessibilityValue says.
        label={p().text ? p().label + "，" + p().text : p().label}
        min={p().min}
        max={p().max}
        step={p().step}
        value={p().value}
        change={(to) => {
          if (to !== untracked(p).value) props.room.send(p().onChange, to);
        }}
      />
    </View>
  );
}
