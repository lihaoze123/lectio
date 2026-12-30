// A picture an author drew as SVG. The compiler turned it into plain paths, and
// every shape with an id became a part. Colors are ours, so states keep meaning.
import { Canvas, Scroll, Text, View, colorScheme, signal, untracked, type AnimatedNode, type CanvasRenderingContext2D } from "nsh";
import { refuse } from "../../src/ui/design/motion";
import { Tap } from "../../src/ui/design/tap";
import { hit, ink, t, tint, tool, type Ink, type Tint, scaled } from "../../src/ui/design/theme";
import { Action } from "../../src/ui/design/button";
import { Note } from "../../src/ui/design/type";
import { Captioned } from "../content/prose";
import { Panel } from "../flow/parts";
import { Sign, slot, spoken, type Look } from "./link";
import { Picture } from "./photo";
import { flight, type Reel } from "./flight";
import { akin, between, form, held, hold, match, middle, outline, places, strung, type Ends, type Form, type Held } from "./tween";
import { register, type Shown, type Thing } from "./views";
import { joined, tr } from "../../src/ui/words";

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
  photos?: readonly { src: string; x: number; y: number; width: number; height: number }[];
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
    // What a photo shows is small on a phone, wherever it stands.
    if (!props.loose && !untracked(() => props.thing.photos)) return <Captioned text={props.thing.caption}><Sheet {...props} /></Captioned>;
    // Enlarging is offered only where the picture has shrunk too far to read.
    return (
      <View onLayout={(e) => width.set(e.bounds.size.width)}>
        <Captioned text={props.thing.caption} aside={width() > 0 && width() < large() * 0.8 ? <Action id={props.id + "-enlarge"} label={tr("lesson.picture.enlarge")} accessibilityLabel={tr("lesson.picture.enlargeIt")} onPress={() => open.set(true)} /> : undefined}>
          <Sheet {...props} />
        </Captioned>
        <Panel open={open()} title={tr("lesson.picture.title")} close={() => open.set(false)}>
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
const still = (thing: DrawingThing): Scene => ({ thing, shapes: thing.shapes.map((shape) => ({ shape, form: form(shape) })), goneLabels: [] });
const moving = (next: () => DrawingThing, wait: () => number, film: () => Reel<DrawingThing> | undefined) =>
  flight(next, wait, still, (thing, old: Scene, share): Scene | undefined => {
    if (thing.width !== old.thing.width || thing.height !== old.thing.height) return undefined;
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
    return { thing, shapes: [...goes, ...comes], from, goneLabels };
  }, film);

function Sheet(props: Shown<DrawingThing>) {
  const { link } = props;
  const scene = moving(() => props.thing, () => props.wait?.() ?? 0, () => props.film?.());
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
    const photo = !!scene().thing.photos;
    const scheme = photo ? "light" : colorScheme();
    const inked = (name: Ink) => ink(name, scheme);
    const tinted = (name: Tint) => tint(name, scheme);
    const now = look(shape.part);
    const hovered = !!shape.part && over() === shape.part && live() && now === "plain";
    const thick = (shape.width ?? 1.5) / Math.min(1, k());
    const strong = t.component.focus.width / Math.min(1, k());
    if (now === "covered" && !shape.shut) return;
    c.globalAlpha = alpha;
    // Its color says what it is, so a state goes around it and not over it.
    const own = shape.shut && solid(shape.fill);
    // A marked line is drawn over with the marker, like a word is.
    const halo = shape.shut && !own ? undefined : now === "marked" ? tinted("marker") : now === "right" ? inked("correctSurface") : hovered && !own ? tinted("hover") : own && now === "lit" ? inked("selected") : undefined;
    c.setLineDash([]);
    if (halo) {
      c.strokeStyle = halo;
      c.lineWidth = 14 / k();
      c.stroke(line);
    }
    if (photo && !(shape.stroke === "none" && now === "plain")) {
      // Whatever the photo looks like there, the line stands out from it.
      c.strokeStyle = tinted("tile");
      c.lineWidth = (now === "plain" || now === "marked" || now === "covered" ? thick : strong) + 2 / k();
      c.stroke(line);
      if (shape.tip) c.stroke(tips);
    }
    // A frame on a photo has no ground, until it hides what is asked for.
    if (shape.shut && (shape.fill !== "none" || (photo && now === "covered"))) {
      const [from, to] = shape.fill === "none" ? [tinted("tile"), tinted("tile")] : [ground(before ?? shape.fill), ground(shape.fill)];
      c.fillStyle = go && from !== to ? go.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) : to;
      c.fill(line);
      const wash =
        now === "covered" ? tinted("pressed") : hovered ? tinted("hover") : own ? undefined : now === "marked" ? tinted("marker") : now === "lit" ? inked("selected") : now === "right" ? inked("correctSurface") : undefined;
      if (wash) {
        c.fillStyle = wash;
        c.fill(line);
      }
    }
    if (shape.stroke === "none" && now === "plain") return;
    c.strokeStyle = inked(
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
    const onPhoto = () => !label().on && thing().photos?.some((p) => label().x >= p.x && label().x <= p.x + p.width && label().y >= p.y && label().y <= p.y + p.height);
    const color = () => {
      const { on, small } = label();
      if (solid(on)) return tint("onShape");
      if (on === "ink" && now() !== "lit") return tint("tile");
      return ink(now() === "lit" ? (shut() ? "onSelected" : "action") : small ? "secondary" : "title", onPhoto() ? "light" : colorScheme());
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
              // Words on a photo stand on a ground of their own.
              ...(onPhoto() ? { backgroundColor: tint("tile", "light"), borderRadius: t.radius.small, paddingHorizontal: t.space[4], marginHorizontal: -t.space[4] } : {}),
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
    // On a photo it stands before the frame: what is framed has to stay readable.
    const before = () => spot().x - spot().w / 2 - (chip / 2 + t.space[4]) / k();
    const sign = () => {
      const { x, y, w, h } = spot();
      if (spot().sign) return spot().sign!;
      if (thing().photos && before() * k() > chip / 2) return [before(), y];
      // At the corner of a large shape. On a small one it would hide the words, so it stands outside.
      const small = Math.min(w, h) * k() < 2 * chip;
      return small ? [x + w / 2 + t.optical.limit / k(), y - h / 2 - t.optical.limit / k()] : [x + w * 0.4, y - h * 0.4];
    };
    const no = refuse(() => look(id) === "wrong");
    return (
      <>
        <If when={takes(id)}>
          <Tap
            id={props.id + "-" + id}
            label={joined(look(id) === "covered" ? tr("lesson.part.place", { n: spot().i + 1 }) : spot().name, spoken(look(id)))}
            selected={["marked", "picked", "lit"].includes(look(id))}
            disabled={!live()}
            onPress={() => link.press!(id)}
            onMouseMove={() => over.set(id)}
            onMouseLeave={() => over.set(undefined)}
            // The shape itself lights up.
            wash={false}
            rest={look(id) === "covered" && !spot().solid ? tint("pressed") : undefined}
            class="absolute"
            style={box()}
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
              transform: [{ translateX: no }],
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
          <Each of={thing().photos ?? []} key={(photo) => photo.src}>
            {(photo) => (
              <View class="absolute" style={{ left: photo().x * k(), top: photo().y * k(), width: photo().width * k(), height: photo().height * k(), pointerEvents: "none" }}>
                <Picture src={photo().src} />
              </View>
            )}
          </Each>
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
