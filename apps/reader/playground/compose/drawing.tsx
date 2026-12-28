// A picture an author drew as SVG. The compiler turned it into plain paths, and
// every shape with an id became a part. Colors are ours, so states keep meaning.
import { Canvas, Scroll, Text, View, computed, createAnimatedValue, effect, signal, untracked, type AnimatedNode, type AnimatedValue, type CanvasRenderingContext2D } from "nsh";
import { Button } from "nsh/base";
import { hit, ink, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Action } from "../../src/ui/design/button";
import { along, morph } from "../../src/ui/design/motion";
import { Note } from "../../src/ui/design/type";
import { Captioned } from "../content/prose";
import { Panel } from "../flow/parts";
import { scaled } from "../primitives/kit";
import { Sign, slot, words, type Look } from "./link";
import { akin, between, form, held, hold, match, middle, outline, places, strung, type Ends, type Form, type Held } from "./tween";
import { register, type Shown, type Thing } from "./views";

type Point = readonly number[];
type Shape = {
  key: number;
  ends?: readonly string[];
  part?: string;
  shut: boolean;
  path: string;
  points: readonly (readonly Point[])[];
  fill?: string;
  stroke?: string;
  width?: number;
  dash?: readonly number[];
  tip?: string;
};
type Label = { key: number; on?: string; part?: string; text: string; x: number; y: number; anchor: string; small: boolean; strong: boolean };
export type DrawingThing = Thing & {
  kind: "drawing";
  label: string;
  caption?: string;
  width: number;
  height: number;
  shapes: readonly Shape[];
  labels: readonly Label[];
  parts: readonly { id: string; name: string }[];
};

const inside = (run: readonly Point[], x: number, y: number) => {
  let odd = false;
  for (let i = 0, j = run.length - 1; i < run.length; j = i++) {
    const [[a, b], [c, d]] = [run[i], run[j]];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd;
  }
  return odd;
};
const far = (run: readonly Point[], x: number, y: number) => {
  let best = Infinity;
  for (let i = 1; i < run.length; i++) {
    const [[a, b], [c, d]] = [run[i - 1], run[i]];
    const long = (c - a) ** 2 + (d - b) ** 2;
    const at = long ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long)) : 0;
    best = Math.min(best, Math.hypot(x - a - at * (c - a), y - b - at * (d - b)));
  }
  return best;
};

register<DrawingThing>("drawing", {
  parts: (thing) => thing.parts.map((part) => part.id),
  stays: true,
  View: (props) => {
    const open = signal(false);
    const width = signal(0);
    const large = () => scaled(props.thing.width);
    if (!props.loose) return <Captioned text={props.thing.caption}><Sheet {...props} /></Captioned>;
    // Enlarging is offered only where the picture has shrunk too far to read.
    return (
      <View onLayout={(e) => width.set(e.bounds.size.width)}>
        <Captioned text={props.thing.caption} aside={width() > 0 && width() < large() * 0.8 ? <Action id={props.id + "-enlarge"} label="放大" accessibilityLabel="放大插图" onPress={() => open.set(true)} /> : undefined}>
          <Sheet {...props} />
        </Captioned>
        <Panel open={open()} title="插图" close={() => open.set(false)}>
          <Scroll horizontal testID={props.id + "-large"} accessibilityLabel={props.thing.label}>
            <View style={{ width: large(), marginHorizontal: t.space[16] }}>
              <Sheet {...props} id={props.id + "-whole"} link={{ look: props.link.look }} />
            </View>
          </Scroll>
          <View style={{ padding: t.space[16] }}>
            <Note>{props.thing.caption ?? ""}</Note>
          </View>
        </Panel>
      </View>
    );
  },
});

// Red and black in a picture are what the author says something is.
const solid = (fill?: string) => fill === "red" || fill === "black";
const ground = (fill?: string) => (fill === "red" ? tint("shapeRed") : fill === "black" ? tint("shapeBlack") : fill === "ink" ? ink("title") : tint("tile"));

type Moving = { shape: Shape; form: Form; way?: (k: number) => Form; straight?: boolean; fill?: string; seen?: "comes" | "goes"; held?: (k: number) => Held };
type Scene = {
  thing: DrawingThing;
  /** From 0 to 1 while the picture before turns into this one. */
  go?: AnimatedValue;
  /** In the order they are drawn. What is no longer there comes first. */
  shapes: readonly Moving[];
  from?: Map<number, readonly [number, number]>;
  goneLabels: readonly Label[];
};
// The middle of every part that a line can hold.
const centers = (all: readonly Moving[]) => {
  const out = new Map<string, readonly [number, number]>();
  for (const { shape, form } of all) if (shape.shut && shape.part && !out.has(shape.part)) out.set(shape.part, middle(form));
  return out;
};
const ties = (shape: Shape, where: ReadonlyMap<string, unknown>) => shape.path.replace(/[^MLCZ]/g, "") === "ML" && shape.ends?.length === 2 && shape.ends.every((part) => where.has(part));
// The picture that was there, wherever it was on its way, is where the next one starts.
function moving(next: () => DrawingThing, wait: () => number) {
  const first = untracked(next);
  const still = (thing: DrawingThing): Scene => ({ thing, shapes: thing.shapes.map((shape) => ({ shape, form: form(shape) })), goneLabels: [] });
  let old = still(first);
  const done = signal<AnimatedValue | undefined>(undefined);
  let [began, lasts] = [0, 0];
  let way = untracked(() => morph(false));
  const step = (thing: DrawingThing): Scene => {
    const now = Date.now();
    way = untracked(() => (now - began < lasts ? morph(true) : morph(false, wait())));
    const share = old.go ? along(Math.min(1, (now - began) / lasts)) : 1;
    if (!way.duration || thing.width !== old.thing.width || thing.height !== old.thing.height) {
      lasts = 0;
      return still(thing);
    }
    const was = old.shapes.filter((m) => m.seen !== "goes").map((m) => ({ ...m, form: m.way ? m.way(share) : m.form }));
    const before = new Map(was.map((m) => [m.shape.key, m]));
    const next = still(thing).shapes;
    // Lines that hold two parts together are known by what they hold, all others by their key.
    const [then, after] = [centers(was), centers(next)];
    const where = places(then, after);
    const [lines, news] = [was.filter((m) => ties(m.shape, then)), next.filter((m) => ties(m.shape, after))];
    const grip = (m: (typeof was)[number]) => m.held?.(share) ?? held(m.shape.ends as Ends, m.form, then);
    const pairs = match(lines.map((m) => m.shape.ends as Ends), news.map((m) => m.shape.ends as Ends));
    const line = (m: Moving, a: Held, b: Held): Moving => {
      const at = (k: number) => hold(a, b, where, k);
      return { ...m, held: at, straight: false, way: (k) => strung(at(k), m.shape.tip) };
    };
    const comes = next.map((m): Moving => {
      const n = news.indexOf(m);
      if (n >= 0) {
        const [mine, old] = [held(m.shape.ends as Ends, m.form, after), lines[pairs[n] ?? -1]];
        if (old) return line(m, grip(old), mine);
        const [a, b] = mine.ends;
        return line({ ...m, seen: "comes" }, { ...mine, at: [where(a, 0), where(b, 0)] }, mine);
      }
      const it = before.get(m.shape.key);
      if (!it || !akin(it.form, m.form)) return { ...m, seen: "comes" };
      return { ...m, fill: it.shape.fill, way: (k) => between(it.form, m.form, k) };
    });
    const stays = new Set(comes.filter((m) => m.way && !m.held).map((m) => m.shape.key));
    const goes = was.flatMap((m): Moving[] => {
      const n = lines.indexOf(m);
      if (n < 0 ? stays.has(m.shape.key) : pairs.includes(n)) return [];
      const left: Moving = { shape: m.shape, form: m.form, seen: "goes" };
      return [n < 0 ? left : line(left, grip(m), grip(m))];
    });
    const from = new Map<number, readonly [number, number]>();
    for (const { key, x, y } of old.thing.labels) {
      const [a, b] = old.from?.get(key) ?? [x, y];
      from.set(key, [a + (x - a) * share, b + (y - b) * share]);
    }
    const labels = new Set(thing.labels.map((l) => l.key));
    const goneLabels = old.thing.labels.filter((l) => !labels.has(l.key)).map((l) => ({ ...l, x: from.get(l.key)![0], y: from.get(l.key)![1] }));
    const go = createAnimatedValue(0);
    [began, lasts] = [now + way.delay, way.duration];
    return { thing, go, shapes: [...goes, ...comes], from, goneLabels };
  };
  const scene = computed(() => {
    const thing = next();
    if (thing !== old.thing) old = step(thing);
    else if (old.go && done() === old.go) old = still(thing);
    return old;
  });
  effect(() => {
    const { go } = scene();
    if (go) void go.timing(1, untracked(() => way)).then(() => done.set(go));
  });
  return scene;
}

function Sheet(props: Shown<DrawingThing>) {
  const { link } = props;
  const scene = moving(() => props.thing, () => props.wait?.() ?? 0);
  const thing = () => scene().thing;
  const width = signal(0);
  const over = signal<string | undefined>(undefined);
  const k = () => Math.min(scaled(1), width() / thing().width);
  const look = (part?: string): Look => (part ? link.look(part) : "plain");
  const takes = (part: string) => !!link.press && (link.takes?.(part) ?? true);
  const live = () => !link.locked?.();

  // Where a part is held: a shut shape by its box, a line by its middle.
  const spots = () => thing().parts.map(({ id, name }, i) => {
    const mine = thing().shapes.filter((shape) => shape.part === id);
    const solid = mine.find((shape) => shape.shut);
    if (solid) {
      const all = solid.points.flat();
      const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      return { id, name, i, solid: true, x: (left + Math.max(...xs)) / 2, y: (top + Math.max(...ys)) / 2, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
    }
    const run = mine[0]?.points[0];
    const word = thing().labels.find((label) => label.part === id);
    const [x, y] = run?.[run.length >> 1] ?? [word?.x ?? 0, word?.y ?? 0];
    // The verdict sits a third of the way along: the words of a line are mostly at its middle.
    const third = run?.[Math.round(run.length * 0.3)] ?? [x, y];
    return { id, name, i, solid: false, x, y, w: 0, h: 0, sign: third };
  });
  // Lines are thin, so a press goes to the nearest part within a finger's reach.
  const nearest = (e: { position: { x: number; y: number } }) => {
    const [x, y] = [e.position.x / k(), e.position.y / k()];
    const mine = thing().shapes.filter((shape) => shape.part && takes(shape.part));
    const top = mine.filter((shape) => shape.shut && shape.points.some((run) => inside(run, x, y))).pop();
    if (top) return top.part;
    const reach = Math.max(t.space[12], hit(t.space[24]) / 2) / k();
    const [best] = mine
      .map((shape) => ({ part: shape.part, d: Math.min(...shape.points.map((run) => far(run, x, y))) }))
      .sort((a, b) => a.d - b.d);
    return best && best.d <= reach ? best.part : undefined;
  };

  // An outline on the very edge of the picture is drawn at its full width.
  const bleed = t.space[4];
  const paint = (c: CanvasRenderingContext2D) => {
    c.translate(bleed, bleed);
    c.scale(k(), k());
    c.lineCap = c.lineJoin = "round";
    const { go, shapes } = scene();
    const fades = go?.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
    for (const { shape, form, way, straight, fill, seen } of shapes)
      stroke(c, shape, outline(form, go, way, straight), (seen === "comes" ? go : seen && fades) ?? 1, fill);
  };
  const stroke = (c: CanvasRenderingContext2D, shape: Shape, { line, tips }: ReturnType<typeof outline>, alpha: number | AnimatedNode, before?: string) => {
    const { go } = scene();
    const now = look(shape.part);
    const hovered = !!shape.part && over() === shape.part && live() && now === "plain";
    const thick = (shape.width ?? 1.5) / Math.min(1, k());
    const strong = t.component.focus.width / Math.min(1, k());
    if (now === "covered" && !shape.shut) return;
    c.globalAlpha = alpha;
    // Its color says what it is, so a state goes around it and not over it.
    const own = shape.shut && solid(shape.fill);
    // A marked line is drawn over with the marker, like a word is.
    const halo = shape.shut && !own ? undefined : now === "marked" ? tint("marker") : now === "right" ? ink("correctSurface") : hovered && !own ? tint("hover") : own && now === "lit" ? ink("selected") : undefined;
    c.setLineDash([]);
    if (halo) {
      c.strokeStyle = halo;
      c.lineWidth = 14 / k();
      c.stroke(line);
    }
    if (shape.shut && shape.fill !== "none") {
      const [from, to] = [ground(before ?? shape.fill), ground(shape.fill)];
      c.fillStyle = go && from !== to ? go.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) : to;
      c.fill(line);
      const wash =
        now === "covered" ? tint("pressed") : hovered ? tint("hover") : own ? undefined : now === "marked" ? tint("marker") : now === "lit" ? ink("selected") : now === "right" ? ink("correctSurface") : undefined;
      if (wash) {
        c.fillStyle = wash;
        c.fill(line);
      }
    }
    if (shape.stroke === "none" && now === "plain") return;
    c.strokeStyle = ink(
      now === "lit" || now === "picked" ? "action" : now === "right" ? "success" : now === "wrong" ? "error" : now === "marked" ? "title" : "outline",
    );
    c.lineWidth = now === "plain" || now === "marked" || now === "covered" ? thick : strong;
    c.setLineDash(shape.dash ? [...shape.dash] : now === "missed" ? [6, 5] : []);
    c.stroke(line);
    c.setLineDash([]);
    if (shape.tip) c.stroke(tips);
  };
  const reach = 240;
  const Name = (own: { label: Label; gone?: boolean }) => {
    const label = () => own.label;
    const blank = untracked(() => (label().part && slot.test(label().text) ? link.blank?.(label().part!) : undefined));
    const now = () => look(label().part);
    const shut = () => spots().find((spot) => spot.id === label().part)?.solid;
    const side = () => {
      const { anchor, x } = label();
      return anchor === "middle" ? { left: x * k() - reach / 2, width: reach } : anchor === "start" ? { left: x * k() } : { left: x * k() - reach, width: reach };
    };
    // Placed where it goes, and moved back to where it was.
    const back = (axis: 0 | 1) => {
      const { go, from } = scene();
      const was = from?.get(label().key);
      const off = was && !own.gone ? was[axis] - [label().x, label().y][axis] : 0;
      return go && off ? go.interpolate({ inputRange: [0, 1], outputRange: [off * k(), 0] }) : 0;
    };
    const shown = () => {
      const { go, from } = scene();
      if (now() === "covered") return 0;
      if (own.gone) return go ? go.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 0;
      return go && !from?.has(label().key) ? go : 1;
    };
    const color = () => {
      const { on, small } = label();
      if (solid(on)) return tint("onShape");
      if (on === "ink" && now() !== "lit") return tint("tile");
      return ink(now() === "lit" ? (shut() ? "onSelected" : "action") : small ? "secondary" : "title");
    };
    return (
      <View
        class={"absolute justify-center " + (label().anchor === "middle" ? "items-center" : label().anchor === "end" ? "items-end" : "items-start")}
        style={{ ...side(), top: label().y * k() - t.space[24], height: t.space[48], opacity: shown(), transform: [{ translateX: back(0) }, { translateY: back(1) }], pointerEvents: blank ? "box-none" : "none" }}
      >
        {blank ? (
          blank.node()
        ) : (
          <Text
            accessible={false}
            style={{
              ...(label().small ? t.type.caption : tool.content),
              fontVariant: "tabular-nums",
              fontWeight: shut() || label().strong ? t.weight.medium : t.weight.regular,
              color: color(),
            }}
          >
            {label().text}
          </Text>
        )}
      </View>
    );
  };
  const Spot = (own: { spot: ReturnType<typeof spots>[number] }) => {
    const spot = () => own.spot;
    const id = untracked(() => spot().id);
    const box = () => {
      const least = t.space[24];
      const { solid, x, y, w: wide, h: high } = spot();
      const [w, h] = solid ? [wide * k(), high * k()] : [least, least];
      return { left: x * k() - w / 2, top: y * k() - h / 2, width: w, height: h };
    };
    const chip = t.space[24];
    const sign = () => spot().sign ?? [spot().x + spot().w * 0.4, spot().y - spot().h * 0.4];
    return (
      <>
        <If when={takes(id)}>
          <Button
            testID={props.id + "-" + id}
            accessibilityLabel={(look(id) === "covered" ? "第 " + (spot().i + 1) + " 处" : spot().name) + words[look(id)]}
            selected={["marked", "picked", "lit"].includes(look(id))}
            disabled={!live()}
            onPress={() => link.press!(id)}
            onMouseMove={() => over.set(id)}
            onMouseLeave={() => over.set(undefined)}
            class="absolute"
            style={{ ...box(), borderRadius: t.radius.control, backgroundColor: look(id) === "covered" && !spot().solid ? tint("pressed") : "transparent" }}
            focusVisibleStyle={{ boxShadow: ring() }}
          />
        </If>
        <If when={["right", "wrong", "missed"].includes(look(id))}>
          <View
            accessible={false}
            class="absolute items-center justify-center"
            style={{
              left: sign()[0] * k() - chip / 2,
              top: sign()[1] * k() - chip / 2,
              width: chip,
              height: chip,
              borderRadius: chip / 2,
              backgroundColor: tint("tile"),
              pointerEvents: "none",
            }}
          >
            <Sign look={look(id)} at="middle" />
          </View>
        </If>
      </>
    );
  };
  return (
    <View
      testID={props.id}
      accessibilityLabel={props.thing.label}
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{ height: width() ? thing().height * k() : thing().height }}
    >
      <If when={width() > 0}>
        <View style={{ position: "absolute", left: (width() - thing().width * k()) / 2, top: 0, width: thing().width * k(), height: thing().height * k() }}>
        <View
          testID={props.id + "-sheet"}
          accessible={false}
          focusable={false}
          onPress={(e) => {
            const part = live() ? nearest(e) : undefined;
            if (part) link.press!(part);
          }}
          onMouseMove={(e) => over.set(live() ? nearest(e) : undefined)}
          onMouseLeave={() => over.set(undefined)}
          style={{ position: "absolute", left: 0, top: 0, width: thing().width * k(), height: thing().height * k() }}
        >
          <Canvas accessible={false} style={{ position: "absolute", left: -bleed, top: -bleed, right: -bleed, bottom: -bleed, pointerEvents: "none" }} draw={paint} />
        </View>
        <Each of={thing().labels} key={(label) => String(label.key)}>
          {(label) => <Name label={label()} />}
        </Each>
        <Each of={scene().goneLabels} key={(label) => "gone" + label.key}>
          {(label) => <Name label={label()} gone />}
        </Each>
        <Each of={spots()} key={(spot) => spot.id}>
          {(spot) => <Spot spot={spot()} />}
        </Each>
        </View>
      </If>
    </View>
  );
}
