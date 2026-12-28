// A picture an author drew as SVG. The compiler turned it into plain paths, and
// every shape with an id became a part. Colors are ours, so states keep meaning.
import { Canvas, Path2D, Scroll, Text, View, signal, type CanvasRenderingContext2D } from "nsh";
import { Button } from "nsh/base";
import { hit, ink, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Action } from "../../src/ui/design/button";
import { Note } from "../../src/ui/design/type";
import { Captioned } from "../content/prose";
import { Panel } from "../flow/parts";
import { scaled } from "../primitives/kit";
import { Sign, slot, words, type Look } from "./link";
import { register, type Shown, type Thing } from "./views";

type Point = readonly number[];
type Shape = {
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
type Label = { part?: string; text: string; x: number; y: number; anchor: string; small: boolean; strong: boolean };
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
  View: (props) => {
    const { thing } = props;
    const open = signal(false);
    const width = signal(0);
    const large = () => scaled(thing.width);
    if (!props.loose) return <Captioned text={thing.caption}><Sheet {...props} /></Captioned>;
    // Enlarging is offered only where the picture has shrunk too far to read.
    return (
      <View onLayout={(e) => width.set(e.bounds.size.width)}>
        <Captioned text={thing.caption} aside={width() > 0 && width() < large() * 0.8 ? <Action id={props.id + "-enlarge"} label="放大" accessibilityLabel="放大插图" onPress={() => open.set(true)} /> : undefined}>
          <Sheet {...props} />
        </Captioned>
        <Panel open={open()} title="插图" close={() => open.set(false)}>
          <Scroll horizontal testID={props.id + "-large"} accessibilityLabel={thing.label}>
            <View style={{ width: large(), marginHorizontal: t.space[16] }}>
              <Sheet {...props} id={props.id + "-whole"} link={{ look: props.link.look }} />
            </View>
          </Scroll>
          <View style={{ padding: t.space[16] }}>
            <Note>{thing.caption ?? ""}</Note>
          </View>
        </Panel>
      </View>
    );
  },
});

function Sheet(props: Shown<DrawingThing>) {
  const { thing, link } = props;
  const width = signal(0);
  const over = signal<string | undefined>(undefined);
  const k = () => Math.min(scaled(1), width() / thing.width);
  const look = (part?: string): Look => (part ? link.look(part) : "plain");
  const takes = (part: string) => !!link.press && (link.takes?.(part) ?? true);
  const live = () => !link.locked?.();
  const paths = thing.shapes.map((shape) => new Path2D(shape.path));

  // Where a part is held: a shut shape by its box, a line by its middle.
  const spots = thing.parts.map(({ id, name }, i) => {
    const mine = thing.shapes.filter((shape) => shape.part === id);
    const solid = mine.find((shape) => shape.shut);
    if (solid) {
      const all = solid.points.flat();
      const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      return { id, name, i, solid: true, x: (left + Math.max(...xs)) / 2, y: (top + Math.max(...ys)) / 2, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
    }
    const run = mine[0]?.points[0];
    const word = thing.labels.find((label) => label.part === id);
    const [x, y] = run?.[run.length >> 1] ?? [word?.x ?? 0, word?.y ?? 0];
    // The verdict sits a third of the way along: the words of a line are mostly at its middle.
    const third = run?.[Math.round(run.length * 0.3)] ?? [x, y];
    return { id, name, i, solid: false, x, y, w: 0, h: 0, sign: third };
  });
  // Lines are thin, so a press goes to the nearest part within a finger's reach.
  const nearest = (e: { position: { x: number; y: number } }) => {
    const [x, y] = [e.position.x / k(), e.position.y / k()];
    const mine = thing.shapes.filter((shape) => shape.part && takes(shape.part));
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
    thing.shapes.forEach((shape, i) => {
      const now = look(shape.part);
      const hovered = !!shape.part && over() === shape.part && live() && now === "plain";
      const thick = (shape.width ?? 1.5) / Math.min(1, k());
      const strong = t.component.focus.width / Math.min(1, k());
      if (now === "covered" && !shape.shut) return;
      if (shape.shut && shape.fill !== "none") {
        c.fillStyle = shape.fill === "ink" ? ink("title") : tint("tile");
        c.fill(paths[i]);
        const wash =
          now === "marked" ? tint("marker") : now === "lit" ? ink("selected") : now === "right" ? ink("correctSurface") : now === "covered" ? tint("pressed") : hovered ? tint("hover") : undefined;
        if (wash) {
          c.fillStyle = wash;
          c.fill(paths[i]);
        }
      }
      // A marked line is drawn over with the marker, like a word is.
      const halo = shape.shut ? undefined : now === "marked" ? tint("marker") : now === "right" ? ink("correctSurface") : hovered ? tint("hover") : undefined;
      c.setLineDash([]);
      if (halo) {
        c.strokeStyle = halo;
        c.lineWidth = 14 / k();
        c.stroke(paths[i]);
      }
      if (shape.stroke === "none" && now === "plain") return;
      c.strokeStyle = ink(
        now === "lit" || now === "picked" ? "action" : now === "right" ? "success" : now === "wrong" ? "error" : now === "marked" ? "title" : "outline",
      );
      c.lineWidth = now === "plain" || now === "marked" || now === "covered" ? thick : strong;
      c.setLineDash(shape.dash ? [...shape.dash] : now === "missed" ? [6, 5] : []);
      c.stroke(paths[i]);
      c.setLineDash([]);
      const run = shape.points[shape.points.length - 1];
      const tip = (to: Point, from: Point) => {
        const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
        for (const turn of [-1, 1]) {
          c.beginPath();
          c.moveTo(to[0], to[1]);
          c.lineTo(to[0] - 8 * Math.cos(angle + turn * 0.75), to[1] - 8 * Math.sin(angle + turn * 0.75));
          c.stroke();
        }
      };
      if (shape.tip === "end" || shape.tip === "both") tip(run[run.length - 1], run[run.length - 2]);
      if (shape.tip === "start" || shape.tip === "both") tip(shape.points[0][0], shape.points[0][1]);
    });
  };
  const reach = 240;
  return (
    <View
      testID={props.id}
      accessibilityLabel={thing.label}
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{ height: width() ? thing.height * k() : thing.height }}
    >
      <If when={width() > 0}>
        <View style={{ position: "absolute", left: (width() - thing.width * k()) / 2, top: 0, width: thing.width * k(), height: thing.height * k() }}>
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
          style={{ position: "absolute", left: 0, top: 0, width: thing.width * k(), height: thing.height * k() }}
        >
          <Canvas accessible={false} style={{ position: "absolute", left: -bleed, top: -bleed, right: -bleed, bottom: -bleed, pointerEvents: "none" }} draw={paint} />
        </View>
        {thing.labels.map((label) => {
          const blank = label.part ? link.blank?.(label.part) : undefined;
          const now = () => look(label.part);
          const solid = spots.find((spot) => spot.id === label.part)?.solid;
          const side = label.anchor === "middle" ? { left: label.x * k() - reach / 2, width: reach } : label.anchor === "start" ? { left: label.x * k() } : { left: label.x * k() - reach, width: reach };
          return (
            <View
              class={"absolute justify-center " + (label.anchor === "middle" ? "items-center" : label.anchor === "end" ? "items-end" : "items-start")}
              style={{ ...side, top: label.y * k() - t.space[24], height: t.space[48], opacity: now() === "covered" ? 0 : 1, pointerEvents: blank && slot.test(label.text) ? "box-none" : "none" }}
            >
              {blank && slot.test(label.text) ? (
                blank.node()
              ) : (
                <Text
                  accessible={false}
                  style={{
                    ...(label.small ? t.type.caption : tool.content),
                    fontVariant: "tabular-nums",
                    fontWeight: solid || label.strong ? t.weight.medium : t.weight.regular,
                    color: ink(now() === "lit" ? (solid ? "onSelected" : "action") : label.small ? "secondary" : "title"),
                  }}
                >
                  {label.text}
                </Text>
              )}
            </View>
          );
        })}
        {spots.map((spot) => {
          const box = () => {
            const least = t.space[24];
            const [w, h] = spot.solid ? [spot.w * k(), spot.h * k()] : [least, least];
            return { left: spot.x * k() - w / 2, top: spot.y * k() - h / 2, width: w, height: h };
          };
          const chip = t.space[24];
          const [sx, sy] = spot.sign ?? [spot.x + spot.w * 0.4, spot.y - spot.h * 0.4];
          return (
            <>
              <If when={takes(spot.id)}>
                <Button
                  testID={props.id + "-" + spot.id}
                  accessibilityLabel={(look(spot.id) === "covered" ? "第 " + (spot.i + 1) + " 处" : spot.name) + words[look(spot.id)]}
                  selected={["marked", "picked", "lit"].includes(look(spot.id))}
                  disabled={!live()}
                  onPress={() => link.press!(spot.id)}
                  onMouseMove={() => over.set(spot.id)}
                  onMouseLeave={() => over.set(undefined)}
                  class="absolute"
                  style={{ ...box(), borderRadius: t.radius.control, backgroundColor: look(spot.id) === "covered" && !spot.solid ? tint("pressed") : "transparent" }}
                  focusVisibleStyle={{ boxShadow: ring() }}
                />
              </If>
              <If when={["right", "wrong", "missed"].includes(look(spot.id))}>
                <View
                  accessible={false}
                  class="absolute items-center justify-center"
                  style={{
                    left: sx * k() - chip / 2,
                    top: sy * k() - chip / 2,
                    width: chip,
                    height: chip,
                    borderRadius: chip / 2,
                    backgroundColor: tint("tile"),
                    pointerEvents: "none",
                  }}
                >
                  <Sign look={look(spot.id)} at="middle" />
                </View>
              </If>
            </>
          );
        })}
        </View>
      </If>
    </View>
  );
}
