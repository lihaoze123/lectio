// One picture on its way to the next. The author draws both. What has the same
// key in both goes from the one place to the other, on the native side.
import { Path2D, type AnimatedNode } from "nsh";

type Pair = readonly number[];
/** A shape as numbers: the commands of its path, where they go, and its arrow heads. */
export type Form = { ops: string; at: readonly number[]; tips: readonly number[] };
type Drawn = { path: string; points: readonly (readonly Pair[])[]; tip?: string };

function head([x, y]: Pair, from: Pair) {
  const angle = Math.atan2(y - from[1], x - from[0]);
  const side = (turn: number) => [x - 8 * Math.cos(angle + turn * 0.75), y - 8 * Math.sin(angle + turn * 0.75)];
  return [...side(-1), x, y, ...side(1)];
}
export function form({ path, points, tip }: Drawn): Form {
  const last = points[points.length - 1];
  return {
    ops: path.replace(/[^MLCZ]/g, ""),
    at: (path.match(/-?[\d.]+/g) ?? []).map(Number),
    tips: [
      ...(tip === "end" || tip === "both" ? head(last[last.length - 1], last[last.length - 2]) : []),
      ...(tip === "start" || tip === "both" ? head(points[0][0], points[0][1]) : []),
    ],
  };
}
const mix = (a: readonly number[], b: readonly number[], k: number) => b.map((n, i) => a[i] + (n - a[i]) * k);
/** Two forms can turn into each other when the same pen strokes draw them. */
export const akin = (a: Form | undefined, b: Form): a is Form => a?.ops === b.ops && a.tips.length === b.tips.length;
// Solid shapes that are in both pictures, and how far each goes.
type Body = { from: Box; to: Box; by: Pair };
type Box = readonly [number, number, number, number];
const box = (at: readonly number[]): Box => {
  const [xs, ys] = [at.filter((_, i) => i % 2 === 0), at.filter((_, i) => i % 2 === 1)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
export function body(was: Form, now: Form): Body {
  const [from, to] = [box(was.at), box(now.at)];
  return { from, to, by: [(to[0] + to[2] - from[0] - from[2]) / 2, (to[1] + to[3] - from[1] - from[3]) / 2] };
}
// The smallest one a point lies on.
const on = (all: readonly Body[], side: "from" | "to", x: number, y: number) =>
  all
    .filter(({ [side]: [a, b, c, d] }) => x >= a && x <= c && y >= b && y <= d)
    .sort((p, q) => (p[side][2] - p[side][0]) * (p[side][3] - p[side][1]) - (q[side][2] - q[side][0]) * (q[side][3] - q[side][1]))[0];
const ends: readonly number[] = [0, 2];
/** A straight line has no first end. It is read so that each end stays with its shape, or else has the shorter way. */
export function facing(was: Form, now: Form, all: readonly Body[]): Form {
  if (was.ops !== "ML" || now.ops !== "ML") return was;
  const back = [was.at[2], was.at[3], was.at[0], was.at[1]];
  const kept = (from: readonly number[]) =>
    ends.filter((i) => {
      const it = on(all, "from", from[i], from[i + 1]);
      return it && it === on(all, "to", now.at[i], now.at[i + 1]);
    }).length;
  const far = (from: readonly number[]) => ends.reduce((sum, i) => sum + Math.hypot(from[i] - now.at[i], from[i + 1] - now.at[i + 1]), 0);
  return (kept(back) - kept(was.at) || far(was.at) - far(back)) > 0 ? { ...was, at: back } : was;
}
/**
 * The end of a line that goes from one moving shape to another keeps to the
 * straight way between the two, wherever they are by then. That way is
 * bent: this is by how much, for each number of the line.
 */
export function bend(was: Form, now: Form, all: readonly Body[]): readonly number[] | undefined {
  if (now.ops !== "ML") return undefined;
  const out = ends.flatMap((i) => {
    const [a, b] = [on(all, "from", was.at[i], was.at[i + 1]), on(all, "to", now.at[i], now.at[i + 1])];
    return a && b && a !== b ? [a.by[0] - b.by[0], a.by[1] - b.by[1]] : [0, 0];
  });
  return out.some(Boolean) ? out : undefined;
}
/** A line that is only in one of the pictures goes with the shapes it holds together. */
export function carried(line: Form, all: readonly Body[], side: "from" | "to"): Form {
  if (line.ops !== "ML") return line;
  const sign = side === "from" ? 1 : -1;
  const by = ends.flatMap((i) => (on(all, side, line.at[i], line.at[i + 1])?.by ?? [0, 0]).map((n) => n * sign));
  return { ...line, at: line.at.map((n, i) => n + by[i]) };
}
/** Where it is after this share of the way. */
export const between = (a: Form, b: Form, k: number, bent?: readonly number[]): Form => ({
  ops: b.ops,
  at: mix(a.at, b.at, k).map((n, i) => n + (bent?.[i] ?? 0) * k * (1 - k)),
  tips: mix(a.tips, b.tips, k),
});
const stops = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => i / 8);

/** The outline and the arrow heads, on their way from `was` when it is given. */
export function outline(now: Form, was?: Form, go?: AnimatedNode, bent?: readonly number[]) {
  // Many corners of one shape share a number.
  const made = new Map<string, AnimatedNode>();
  const num = (from: number, to: number) => {
    if (!go || from === to) return to;
    const key = from + " " + to;
    if (!made.has(key)) made.set(key, go.interpolate({ inputRange: [0, 1], outputRange: [from, to] }));
    return made.get(key)!;
  };
  const from = akin(was, now) ? was : now;
  const at = (i: number) =>
    go && bent?.[i] ? go.interpolate({ inputRange: stops, outputRange: stops.map((k) => between(from, now, k, bent).at[i]) }) : num(from.at[i], now.at[i]);
  const tip = (i: number) => num(from.tips[i], now.tips[i]);
  const line = new Path2D();
  let i = 0;
  for (const op of now.ops) {
    if (op === "Z") line.closePath();
    else if (op === "M") line.moveTo(at(i), at(i + 1));
    else if (op === "L") line.lineTo(at(i), at(i + 1));
    else line.bezierCurveTo(at(i), at(i + 1), at(i + 2), at(i + 3), at(i + 4), at(i + 5));
    i += op === "Z" ? 0 : op === "C" ? 6 : 2;
  }
  const tips = new Path2D();
  for (let j = 0; j < now.tips.length; j += 6) {
    tips.moveTo(tip(j), tip(j + 1));
    tips.lineTo(tip(j + 2), tip(j + 3));
    tips.lineTo(tip(j + 4), tip(j + 5));
  }
  return { line, tips };
}
