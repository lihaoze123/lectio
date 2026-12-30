// Blocks in their slots, and how one row becomes the next: who comes, who has to
// go, who moves up. Each is a course in time, worked out before anything moves.
import { Text, View, computed, createAnimatedValue, effect, signal, untracked, type AnimatedNode, type JSX } from "nsh";
import { Tap } from "../../src/ui/design/tap";
import { Block, Slot, blockHeight, coloring } from "../../src/ui/design/block";
import { act, refuse, rejoice, rests, run, sprung, teaching } from "../../src/ui/design/motion";
import { ink, reduced, t, tint, tool, scaled } from "../../src/ui/design/theme";
import { Sign, spoken, type Link } from "./link";
import type { Act } from "./timeline";
import { register, type Thing } from "./views";
import { joined, listed, many, tr } from "../../src/ui/words";

type Item = { id: string; text: string; name: string };
export type BlocksThing = Thing & { kind: "blocks"; slots: number; /** The places are drawn, and `items` may change. */ slotted?: boolean; items: readonly Item[]; colored?: boolean; now?: number; steps?: readonly (readonly Item[])[]; about?: readonly string[]; label?: string; /** What came of each step, told when it has come. */ notes?: readonly string[] };

/** Where a block is. `x` counts slots, and `side` is 1 at the place beside them. `up` is in heights of a block. */
type Pose = { x: number; side: number; up: number; seen: number; faded: number };
const at = (x: number): Pose => ({ x, side: 0, up: 0, seen: 1, faded: 0 });
const away: Pose = { ...at(0), seen: 0 };
const part = (time: number, from: number, lasts: number) => Math.max(0, Math.min(1, (time - from) / lasts));
const arc = (k: number) => 4 * k * (1 - k);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Every block on its way from one row to the next, after `time`. Where nothing keeps places, `places` is false and nobody is pushed. */
export function course(before: readonly string[], after: readonly string[], about?: string, places = true) {
  const comes = after.filter((id) => !before.includes(id));
  const goes = before.filter((id) => !after.includes(id));
  // First it stands beside the row, asking for room.
  const start = comes.length ? act.come : 0;
  // The first one is pushed out at the end where the others move up. Any other is lifted out.
  const pushed = (id: string) => places && before.indexOf(id) === 0 && after.length > 1 && before.indexOf(after[0]) === 1;
  const moved = before.filter((id) => after.includes(id) && before.indexOf(id) !== after.indexOf(id));
  const turn = (id: string) => start + (goes.length ? act.push / 4 : 0) + moved.indexOf(id) * act.stagger;
  const last = moved.length ? turn(moved[moved.length - 1]) + act.stagger : start + (goes.length ? act.push / 2 : 0);
  const enters = last + (moved.length ? act.push / 4 : 0);
  const lands = enters + act.push * 0.45;
  const lasts = comes.length ? enters + rests(act.push) : moved.length ? last + rests(act.push) : goes.length ? start + act.push : about && after.includes(about) ? act.hop : 0;
  const pose = (id: string, time: number): Pose => {
    const [i, j] = [before.indexOf(id), after.indexOf(id)];
    if (i < 0 && j < 0) return away;
    if (i < 0) {
      const k = sprung(time - enters, act.push, "lively", (j + 1) * t.space[48]);
      return { ...at(j * k), side: 1 - k, up: mix(0.3, 0, sprung(time, act.come, "lively")), seen: part(time, 0, act.come / 3) };
    }
    if (j < 0) {
      const k = part(time, start, act.push * 0.8);
      const ease = 1 - (1 - k) ** 2;
      return { ...at(pushed(id) ? i - 0.9 * ease : i), up: pushed(id) ? 0 : 0.8 * ease, seen: 1 - part(k, 0.35, 0.65), faded: part(time, start / 2, act.come / 2) };
    }
    if (i !== j) {
      const k = sprung(time - turn(id), act.push, "soft");
      // One that passes over others is lifted. The rest slide.
      const over = j > i && after.length > 1;
      return { ...at(mix(i, j, k)), up: over ? 0.5 * arc(Math.max(0, Math.min(1, k))) : 0 };
    }
    // It was there already. That is what the step is about.
    if (id === about && !comes.length) return { ...at(i), up: (t.pilot.block.hop / t.space[48]) * arc(part(time, 0, act.hop)) };
    return at(i);
  };
  // It only answers: nothing comes, goes or moves.
  const hit = !comes.length && !goes.length && !moved.length && lasts > 0;
  return { lasts, lands: comes.length ? lands : undefined, tells: comes.length ? lands : lasts / 2, hit, pose };
}

type Point = [number, number];
/** The way of one number over the whole clock, without the points on a straight line. */
function line(all: Point[]) {
  const out: Point[] = [];
  for (const p of all) {
    const [a, b] = out.slice(-2);
    if (b && Math.abs(mix(a[1], p[1], (b[0] - a[0]) / (p[0] - a[0])) - b[1]) < 0.02 && Math.abs(a[1] - p[1]) < 0.02) out.pop();
    out.push(p);
  }
  return out;
}

register<BlocksThing>("blocks", {
  parts: (thing) => (thing.slotted ? [] : thing.items.map((item) => item.id)),
  stays: true,
  View: (props) => {
    // The lesson draws all of it again at every step. The course is worked out anew only when it says something else.
    const plan = computed(() => JSON.stringify([props.thing.steps ?? [props.thing.items], props.thing.about ?? []]));
    const read = computed(() => JSON.parse(plan()) as [Item[][], string[]]);
    // Without steps the row changes when the lesson says so, and only the last change is played.
    // The time goes on from there, so nothing is seen to jump back.
    const own = createAnimatedValue(0);
    const turn = signal({ base: 0, rows: untracked(read)[0], about: [] as string[] });
    let said = untracked(plan);
    effect(() => {
      const [now, [[items], [about]]] = [plan(), read()];
      if (props.thing.steps || now === said) return;
      said = now;
      untracked(() => {
        const { base, rows } = turn();
        const end = base + rows.length - 1;
        own.set(end);
        turn.set({ base: end, rows: [rows[rows.length - 1], items], about: ["", about ?? ""] });
        const { lasts } = acts()[1];
        if (reduced() || !lasts) own.set(end + 1);
        else void own.timing(end + 1, run(lasts));
      });
    });
    const rows = () => (props.thing.steps ? read()[0] : turn().rows);
    const about = () => (props.thing.steps ? read()[1] : turn().about);
    const plays = () => !!props.thing.steps || !!props.thing.slotted;
    const width = signal(0);
    const gap = t.space[4];
    const beside = t.space[8];
    // Beside the row there is room to come from, and as much to leave to where it fits.
    const places = () => props.thing.slots + (plays() ? 1 : 0);
    // It asks for its full size, and makes do with less on a phone.
    const wanted = () => scaled(t.space[48]);
    const whole = () => props.thing.slots * (wanted() + gap) - gap + (plays() ? 2 * (wanted() + gap + beside) : 0);
    const size = () => (width() ? Math.floor(Math.min(wanted(), (width() + gap - (plays() ? beside : 0)) / places() - gap)) : wanted());
    const pitch = () => size() + gap;
    const row = () => props.thing.slots * pitch() - gap;
    // Without places to stand in it begins at the left, as the words do.
    const start = () => (props.thing.slotted ? Math.min((width() - row()) / 2, width() - row() - beside - pitch()) : 0);
    const stands = () => (width() ? Math.max(0, start()) : 0);
    const all = computed(() => [...new Map(rows().flat().map((item) => [item.id, item])).values()]);
    // Whoever has been here keeps its color.
    const met = new Set<string>();
    const hue = () => {
      for (const { text } of all()) met.add(text);
      return props.thing.colored ? coloring([...met], !props.thing.steps && !!props.thing.slotted) : () => "plain" as const;
    };
    const courses = computed(() => rows().map((row, i) => (i ? course(rows()[i - 1].map((x) => x.id), row.map((x) => x.id), about()[i], !!props.thing.slotted) : { lasts: 0, lands: undefined, tells: 0, hit: false, pose: () => away })));
    // Side by side, one row may answer while another changes. Eyes are in one place at a time.
    const acts = computed(() => courses().map((it, i) => {
      const late = it.hit || !it.lasts || !props.thing.steps ? 0 : (props.clock?.hits(i) ?? 0);
      return late ? { ...it, lasts: it.lasts + late, lands: it.lands && it.lands + late, tells: it.tells + late, pose: (id: string, time: number) => it.pose(id, time - late) } : it;
    }));
    if (props.clock && props.thing.steps) props.clock.join(props.id, () => acts() as readonly Act[], () => courses().map((it) => (it.hit ? it.lasts : 0)));
    /** What has come of it by now. */
    const note = computed(() => {
      const { notes } = props.thing;
      const { clock } = props;
      if (!notes || !clock) return undefined;
      const at = acts().findLastIndex(({ lasts, tells }, i) => !i || clock.here() >= i - 1 + (lasts ? (clock.slower(i) * tells) / clock.lasts(i) : 1) - 1e-6);
      return notes[Math.max(0, at)];
    });
    /** What the clock makes of one block. */
    const follow = (id: string) => {
      const steps = acts();
      const clock = props.thing.steps ? props.clock! : { value: own, lasts: (i: number) => steps[i].lasts, slower: () => 1 };
      const base = props.thing.steps ? 0 : turn().base;
      const first = rows()[0].findIndex((x) => x.id === id);
      const poses: [number, Pose][] = [[0, first < 0 ? away : at(first)]];
      steps.forEach((step, i) => {
        if (!i) return;
        const lasts = clock.lasts(i) || 1;
        const frames = Math.max(1, Math.ceil(lasts / 16));
        for (let f = 0; f <= frames; f++) poses.push([i - 1 + (f || 1e-3) / (f ? frames : 1), step.pose(id, ((f / frames) * lasts) / clock.slower(i))]);
        const j = rows()[i].findIndex((x) => x.id === id);
        poses[poses.length - 1] = [i, j < 0 ? { ...poses[poses.length - 1][1], seen: 0 } : at(j)];
      });
      const node = (of: (pose: Pose) => number): AnimatedNode | number => {
        const points = line(poses.map(([u, pose]) => [u, of(pose)]));
        if (points.every(([, n]) => n === points[0][1])) return points[0][1];
        return clock.value.interpolate({ inputRange: points.map(([u]) => base + u), outputRange: points.map(([, n]) => n) });
      };
      const side = () => row() + gap + beside;
      return {
        x: node((p) => start() + p.x * pitch() + p.side * side()),
        y: node((p) => -p.up * size()),
        seen: node((p) => p.seen),
        faded: node((p) => p.faded * 0.7),
      };
    };
    const spoken = () => {
      const { label, items, slots } = props.thing;
      return joined(label, items.length ? tr("lesson.blocks.row", { names: listed(items.map((item) => item.name)) }) : tr("lesson.blocks.empty"), items.length < slots && many("lesson.blocks.left", slots - items.length), note());
    };
    return (
      <View onLayout={(e) => width.set(e.bounds.size.width)} accessible={plays()} accessibilityLabel={plays() ? spoken() : undefined} testID={props.id} style={{ width: whole(), maxWidth: "100%", ...(props.thing.slotted ? { alignSelf: "center" } : {}), gap: t.gap.caption }}>
        <If when={!!props.thing.label}>
          <Text accessible={false} style={{ ...tool.content, marginLeft: stands(), color: ink("title") }}>{props.thing.label ?? ""}</Text>
        </If>
        <View accessible={false} style={{ height: blockHeight(size()) }}>
        <If when={width() > 0}>
          <If when={!!props.thing.slotted}>
            {Array.from({ length: props.thing.slots }, (_, i) => (
              <View style={{ position: "absolute", top: 0, left: start() + i * pitch() }}>
                <Slot size={size()} />
              </View>
            ))}
          </If>
          <Each of={all()} key={(item) => item.id}>
            {(item) => (
              <If when={plays()} else={
                <View style={{ position: "absolute", top: 0, left: props.thing.items.findIndex((x) => x.id === item().id) * pitch() }}>
                  <Touched id={props.id} item={item()} link={props.link} size={size()} hue={hue()(item().text)} />
                </View>
              }>
                {() => {
                  const way = computed(() => follow(item().id));
                  return (
                    <View testID={props.id + "-" + item().id} accessible={false} style={{ position: "absolute", top: 0, left: 0, opacity: way().seen, transform: [{ translateX: way().x }, { translateY: way().y }] }}>
                      <Block text={item().text} size={size()} hue={hue()(item().text)} faded={way().faded} />
                    </View>
                  );
                }}
              </If>
            )}
          </Each>
        </If>
        </View>
        <If when={note() !== undefined}>
          <Text accessible={false} testID={props.id + "-note"} style={{ ...tool.content, fontVariant: "tabular-nums", marginLeft: stands(), color: ink("title") }}>{note() ?? ""}</Text>
        </If>
      </View>
    );
  },
});

/** One that can be pressed, picked and judged. */
export function Touched(props: { id: string; item: Item; link: Link; size: number; hue: Parameters<typeof Block>[0]["hue"] }) {
  const { item, link } = props;
  const look = () => link.look(item.id);
  const live = () => !!link.press && (link.takes?.(item.id) ?? true);
  const locked = () => !!link.locked?.();
  const up = rejoice(() => look() === "right", t.pilot.block.hop);
  const no = refuse(() => look() === "wrong");
  const line = () => (look() === "picked" || look() === "lit" ? ink("action") : look() === "wrong" ? ink("error") : look() === "right" ? ink("success") : look() === "missed" ? ink("outline") : undefined);
  const block = (sink?: AnimatedNode) => (
    <View style={{ transform: [{ translateY: up }, { translateX: no }] }}>
      <Block
        text={look() === "covered" ? "" : item.text}
        size={props.size}
        hue={props.hue}
        face={look() === "right" ? ink("correctSurface") : look() === "marked" ? tint("marker") : undefined}
        edge={look() === "right" ? ink("success") : undefined}
        line={line()}
        sink={sink}
      >
        <Sign look={look()} at="corner" />
      </Block>
    </View>
  );
  return (
    <If when={live()} else={<View testID={props.id + "-" + item.id} accessible accessibilityLabel={joined(item.name, spoken(look()))}>{block()}</View>}>
      <Tap
        inner
        raised="block"
        id={props.id + "-" + item.id}
        label={joined(item.name, spoken(look()))}
        selected={["picked", "marked", "lit"].includes(look())}
        disabled={locked()}
        onPress={() => link.press!(item.id)}
        corner={t.radius.panel}
        style={{ cursor: locked() ? "default" : "pointer" }}
      >
        {(touch) => <View style={{ borderRadius: t.radius.panel, borderCurve: "continuous", boxShadow: touch.edge() ?? "none" }}>{block(touch.sink)}</View>}
      </Tap>
    </If>
  );
}

export type Stand = "up" | "gone" | "tried" | "right";
/** A block an author put somewhere. One that is ruled out drops into its place, and only the hollow is left. */
export function Standing(props: { id: string; name: string; note?: string; stand: Stand; turn: number; lit: boolean; size: number; press?: () => void; children: JSX.Element }) {
  const gone = () => props.stand === "gone";
  const down = createAnimatedValue(untracked(gone) ? 1 : 0);
  let was = untracked(gone);
  effect(() => {
    const now = gone();
    untracked(() => {
      if (now === was) return;
      was = now;
      if (reduced()) down.set(now ? 1 : 0);
      else void down.timing(now ? 1 : 0, teaching(props.turn * act.stagger));
    });
  });
  const up = rejoice(() => props.stand === "right", t.pilot.block.hop);
  const to = (from: number, end: number) => down.interpolate({ inputRange: [0, 1], outputRange: [from, end] });
  const label = () => joined(props.name, props.note);
  const block = (sink?: AnimatedNode) => (
    <View accessible={false} style={{ width: props.size, height: blockHeight(props.size) }}>
      <View class="absolute left-0 top-0"><Slot size={props.size} /></View>
      <View class="absolute left-0 top-0" style={{ transform: [{ translateY: up }] }}>
        <View style={{ opacity: to(1, 0), transform: [{ translateY: to(0, t.space[8]) }, { scale: to(1, 0.8) }] }}>
          <Block
            text=""
            size={props.size}
            hue={props.stand === "tried" ? 4 : props.stand === "right" ? 3 : "plain"}
            line={props.lit ? ink("action") : undefined}
            sink={sink}
          />
        </View>
        <View class="absolute left-0 top-0 items-center justify-center" style={{ width: props.size, height: props.size, opacity: to(1, 0.4), transform: [{ translateY: sink ?? 0 }] }}>
          {props.children}
        </View>
      </View>
    </View>
  );
  return (
    <If when={!!props.press} else={<View testID={props.id} accessible accessibilityLabel={label()}>{block()}</View>}>
      <Tap inner raised="block" id={props.id} label={label()} selected={props.lit} onPress={() => props.press?.()} corner={t.radius.panel}>
        {(touch) => <View style={{ borderRadius: t.radius.panel, borderCurve: "continuous", boxShadow: touch.edge() ?? "none" }}>{block(touch.sink)}</View>}
      </Tap>
    </If>
  );
}
