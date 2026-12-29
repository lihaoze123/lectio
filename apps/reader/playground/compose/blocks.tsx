// Blocks in their slots, and how one row becomes the next: who comes, who has to
// go, who moves up. Each is a course in time, worked out before anything moves.
import { View, computed, createAnimatedValue, effect, platform, signal, untracked, type AnimatedNode, type ViewStyle } from "nsh";
import { Button } from "nsh/base";
import { Haptics } from "nsh/mobile";
import { Block, Slot, blockHeight, coloring } from "../../src/ui/design/block";
import { act, hop, push, pressing, rests, sprung } from "../../src/ui/design/motion";
import { ink, ring, t, tint } from "../../src/ui/design/theme";
import { scaled } from "../primitives/kit";
import { Sign, words, type Link } from "./link";
import type { Act } from "./timeline";
import { register, type Thing } from "./views";

type Item = { id: string; text: string; name: string };
export type BlocksThing = Thing & { kind: "blocks"; slots: number; items: readonly Item[]; colored?: boolean; now?: number; steps?: readonly (readonly Item[])[]; about?: readonly string[] };

/** Where a block is. `x` counts slots, and `side` is 1 at the place beside them. `up` is in heights of a block. */
type Pose = { x: number; side: number; up: number; seen: number; sink: number; faded: number };
const at = (x: number): Pose => ({ x, side: 0, up: 0, seen: 1, sink: 0, faded: 0 });
const away: Pose = { ...at(0), seen: 0 };
const part = (time: number, from: number, lasts: number) => Math.max(0, Math.min(1, (time - from) / lasts));
const arc = (k: number) => 4 * k * (1 - k);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
// The face gives way where a block comes down, and comes back.
const landing = (time: number, from: number) => arc(part(time, from, act.hop / 2));

/** Every block on its way from one row to the next, after `time`. */
export function course(before: readonly string[], after: readonly string[], about?: string) {
  const comes = after.filter((id) => !before.includes(id));
  const goes = before.filter((id) => !after.includes(id));
  // First it stands beside the row, asking for room.
  const start = comes.length ? act.come : 0;
  // The first one is pushed out at the end where the others move up. Any other is lifted out.
  const pushed = (id: string) => before.indexOf(id) === 0 && after.length > 1 && before.indexOf(after[0]) === 1;
  const moved = before.filter((id) => after.includes(id) && before.indexOf(id) !== after.indexOf(id));
  const turn = (id: string) => start + (goes.length ? act.push / 4 : 0) + moved.indexOf(id) * act.stagger;
  const last = moved.length ? turn(moved[moved.length - 1]) + act.stagger : start + (goes.length ? act.push / 2 : 0);
  const enters = last + (moved.length ? act.push / 4 : 0);
  const lands = enters + act.push * 0.45;
  const lasts = comes.length ? enters + rests(act.push) : moved.length ? last + rests(act.push) : goes.length ? start + act.push : about && after.includes(about) ? 1.5 * act.hop : 0;
  const pose = (id: string, time: number): Pose => {
    const [i, j] = [before.indexOf(id), after.indexOf(id)];
    if (i < 0 && j < 0) return away;
    if (i < 0) {
      const k = sprung(time - enters, act.push, "lively");
      return { ...at(j * k), side: 1 - k, up: mix(0.3, 0, sprung(time, act.come, "lively")), seen: part(time, 0, act.come / 3), sink: landing(time, lands) };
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
      return { ...at(mix(i, j, k)), up: over ? 0.5 * arc(Math.max(0, Math.min(1, k))) : 0, sink: over ? landing(time, turn(id) + act.push * 0.6) : 0 };
    }
    // It was there already. That is what the step is about.
    if (id === about && !comes.length) return { ...at(i), up: (t.pilot.block.hop / t.space[48]) * arc(part(time, 0, act.hop)), sink: landing(time, act.hop) };
    return at(i);
  };
  return { lasts, lands: comes.length ? lands : undefined, pose };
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
  parts: (thing) => thing.items.map((item) => item.id),
  stays: true,
  View: (props) => {
    // The lesson draws all of it again at every step. The course is worked out anew only when it says something else.
    const plan = computed(() => JSON.stringify([props.thing.steps ?? [props.thing.items], props.thing.about ?? []]));
    const read = computed(() => JSON.parse(plan()) as [Item[][], string[]]);
    const rows = () => read()[0];
    const plays = () => !!props.thing.steps;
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
    const start = () => (plays() ? Math.min((width() - row()) / 2, width() - row() - beside - pitch()) : 0);
    const all = computed(() => [...new Map(rows().flat().map((item) => [item.id, item])).values()]);
    const hue = () => (props.thing.colored ? coloring(all().map((item) => item.id)) : () => "plain" as const);
    const acts = computed(() => rows().map((row, i) => (i ? course(rows()[i - 1].map((x) => x.id), row.map((x) => x.id), read()[1][i]) : { lasts: 0, pose: () => away })));
    if (props.clock) props.clock.join(props.id, () => acts() as readonly Act[]);
    /** What the clock makes of one block. */
    const follow = (id: string) => {
      const clock = props.clock!;
      const steps = acts();
      const first = rows()[0].findIndex((x) => x.id === id);
      const poses: [number, Pose][] = [[0, first < 0 ? away : at(first)]];
      steps.forEach((step, i) => {
        if (!i) return;
        const lasts = clock.lasts(i) || 1;
        const frames = Math.max(1, Math.ceil(lasts / 16));
        for (let f = 0; f <= frames; f++) poses.push([i - 1 + (f || 1e-3) / (f ? frames : 1), step.pose(id, (f / frames) * lasts)]);
        const j = rows()[i].findIndex((x) => x.id === id);
        poses[poses.length - 1] = [i, j < 0 ? { ...poses[poses.length - 1][1], seen: 0 } : at(j)];
      });
      const node = (of: (pose: Pose) => number): AnimatedNode | number => {
        const points = line(poses.map(([u, pose]) => [u, of(pose)]));
        if (points.every(([, n]) => n === points[0][1])) return points[0][1];
        return clock.value.interpolate({ inputRange: points.map(([u]) => u), outputRange: points.map(([, n]) => n) });
      };
      const side = () => row() + gap + beside;
      return {
        x: node((p) => start() + p.x * pitch() + p.side * side()),
        y: node((p) => -p.up * size()),
        seen: node((p) => p.seen),
        sink: node((p) => p.sink * t.pilot.block.sink),
        faded: node((p) => p.faded * 0.7),
      };
    };
    const said = () => (props.thing.items.length ? "从左到右：" + props.thing.items.map((item) => item.name).join("、") : "都空着") + (props.thing.items.length < props.thing.slots ? "，空 " + (props.thing.slots - props.thing.items.length) + " 格" : "");
    return (
      <View onLayout={(e) => width.set(e.bounds.size.width)} accessible={plays()} accessibilityLabel={plays() ? said() : undefined} testID={props.id} style={{ width: whole(), maxWidth: "100%", ...(plays() ? { alignSelf: "center" } : {}), height: blockHeight(size()) }}>
        <If when={width() > 0}>
          <If when={plays()}>
            {Array.from({ length: props.thing.slots }, (_, i) => (
              <View style={{ position: "absolute", top: 0, left: start() + i * pitch() }}>
                <Slot size={size()} />
              </View>
            ))}
          </If>
          <Each of={all()} key={(item) => item.id}>
            {(item) => (
              <If when={plays() && !!props.clock} else={
                <View style={{ position: "absolute", top: 0, left: props.thing.items.findIndex((x) => x.id === item().id) * pitch() }}>
                  <Touched id={props.id} item={item()} link={props.link} size={size()} hue={hue()(item().id)} />
                </View>
              }>
                {() => {
                  const way = follow(item().id);
                  return (
                    <View testID={props.id + "-" + item().id} accessible={false} style={{ position: "absolute", top: 0, left: 0, opacity: way.seen, transform: [{ translateX: way.x }, { translateY: way.y }] }}>
                      <Block text={item().text} size={size()} hue={hue()(item().id)} sink={way.sink} faded={way.faded} />
                    </View>
                  );
                }}
              </If>
            )}
          </Each>
        </If>
      </View>
    );
  },
});

/** One that can be pressed, picked and judged. */
function Touched(props: { id: string; item: Item; link: Link; size: number; hue: Parameters<typeof Block>[0]["hue"] }) {
  const { item, link } = props;
  const look = () => link.look(item.id);
  const live = () => !!link.press && (link.takes?.(item.id) ?? true);
  const locked = () => !!link.locked?.();
  const sink = createAnimatedValue(0);
  const up = createAnimatedValue(0);
  const tap = pressing();
  effect(() => {
    const down = tap.down() && !locked();
    untracked(() => push(sink, down, t.pilot.block.sink));
  });
  // It rejoices once, when it turns out to be right, and not when the page is opened again.
  let was = untracked(look);
  effect(() => {
    const now = look();
    if (now === "right" && was !== "right") {
      hop(up, t.pilot.block.hop);
      if (!platform.desktop) Haptics.notification("success");
    }
    was = now;
  });
  const line = () => (look() === "picked" || look() === "lit" ? ink("action") : look() === "wrong" ? ink("error") : look() === "right" ? ink("success") : look() === "missed" ? ink("outline") : undefined);
  const block = () => (
    <View style={{ transform: [{ translateY: up }] }}>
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
  const shape: ViewStyle = { borderRadius: t.radius.panel, borderCurve: "continuous" };
  return (
    <If when={live()} else={<View testID={props.id + "-" + item.id} accessible accessibilityLabel={item.name + words[look()]}>{block()}</View>}>
      <Button
        testID={props.id + "-" + item.id}
        accessibilityLabel={item.name + words[look()]}
        selected={["picked", "marked", "lit"].includes(look())}
        disabled={locked()}
        disabledStyle={{ opacity: 1 }}
        {...tap.on}
        onPress={() => link.press!(item.id)}
        style={{ ...shape, cursor: locked() ? "default" : "pointer" }}
        focusVisibleStyle={{ boxShadow: ring() }}
      >
        {block()}
      </Button>
    </If>
  );
}
