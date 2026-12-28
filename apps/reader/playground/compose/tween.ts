// One picture on its way to the next. The author draws both. What is the same
// thing in both goes from the one place to the other, on the native side.
import { Path2D, type AnimatedNode } from "nsh";

type Pair = readonly [number, number];
/** A shape as numbers: the commands of its path, where they go, and its arrow heads. */
export type Form = { ops: string; at: readonly number[]; tips: readonly number[] };
type Drawn = { path: string; points: readonly (readonly (readonly number[])[])[]; tip?: string };

const mix = (a: readonly number[], b: readonly number[], k: number) => b.map((n, i) => a[i] + (n - a[i]) * k);
function head([x, y]: readonly number[], from: readonly number[]) {
  const angle = Math.atan2(y - from[1], x - from[0]);
  const side = (turn: number) => [x - 8 * Math.cos(angle + turn * 0.75), y - 8 * Math.sin(angle + turn * 0.75)];
  return [...side(-1), x, y, ...side(1)];
}
const heads = (tip: string | undefined, first: readonly number[], second: readonly number[], last: readonly number[], before: readonly number[]) => [
  ...(tip === "end" || tip === "both" ? head(last, before) : []),
  ...(tip === "start" || tip === "both" ? head(first, second) : []),
];
export function form({ path, points, tip }: Drawn): Form {
  const [run, last] = [points[0] ?? [], points[points.length - 1] ?? []];
  return {
    ops: path.replace(/[^MLCZ]/g, ""),
    at: (path.match(/-?[\d.]+/g) ?? []).map(Number),
    tips: heads(tip, run[0], run[1], last[last.length - 1], last[last.length - 2]),
  };
}
export function middle({ at }: Form): Pair {
  const half = (axis: 0 | 1) => {
    const all = at.filter((_, i) => i % 2 === axis);
    return (Math.min(...all) + Math.max(...all)) / 2;
  };
  return [half(0), half(1)];
}
/** Two forms can turn into each other when the same pen strokes draw them. */
export const akin = (a: Form | undefined, b: Form): a is Form => a?.ops === b.ops && a.tips.length === b.tips.length;
/** Where it is after this share of the way. */
export const between = (a: Form, b: Form, k: number): Form => ({ ops: b.ops, at: mix(a.at, b.at, k), tips: mix(a.tips, b.tips, k) });

// Lines that hold two parts together.
export type Ends = readonly [string, string];
/** Which parts it holds, where its ends are, and how far they stay from the middles. */
export type Held = { ends: Ends; at: readonly [Pair, Pair]; gap: Pair };
/** Where the middle of a part is after this share of the way. */
export type Places = (part: string, k: number) => Pair;
export const places = (old: ReadonlyMap<string, Pair>, now: ReadonlyMap<string, Pair>): Places => (part, k) => {
  const to = now.get(part) ?? old.get(part)!;
  return mix(old.get(part) ?? to, to, k) as unknown as Pair;
};
export function held(ends: Ends, { at }: Form, where: ReadonlyMap<string, Pair>): Held {
  const middles = [where.get(ends[0])!, where.get(ends[1])!] as const;
  return { ends, at: middles, gap: [Math.hypot(at[0] - middles[0][0], at[1] - middles[0][1]), Math.hypot(at[2] - middles[1][0], at[3] - middles[1][1])] };
}
const turned = ({ ends: [a, b], at: [p, q], gap: [g, h] }: Held): Held => ({ ends: [b, a], at: [q, p], gap: [h, g] });
/** The ends of a line after this share. One that changes hands stays on the straight way between the two. */
export function hold(was: Held, now: Held, where: Places, k: number): Held {
  const from = was.ends[0] === now.ends[1] || was.ends[1] === now.ends[0] ? turned(was) : was;
  const end = (i: 0 | 1): Pair => {
    const [start, here] = [where(from.ends[i], 0), where(from.ends[i], k)];
    const carried = from.at[i].map((n, axis) => n + here[axis] - start[axis]);
    return mix(carried, where(now.ends[i], k), k) as unknown as Pair;
  };
  return { ends: now.ends, at: [end(0), end(1)], gap: mix(from.gap, now.gap, k) as unknown as Pair };
}
export function strung({ at: [a, b], gap }: Held, tip?: string): Form {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [p, q] = [mix(a, b, Math.min(0.5, gap[0] / long)), mix(b, a, Math.min(0.5, gap[1] / long))];
  return { ops: "ML", at: [...p, ...q], tips: heads(tip, p, q, q, p) };
}
/**
 * Which line of the old picture each new one was. First those that hold the
 * same two parts. Then one that let go of a part and took the one next to it,
 * as in a rotation. Then an arrow that was turned to something else.
 */
export function match(old: readonly Ends[], now: readonly Ends[]): (number | undefined)[] {
  const found = now.map((): number | undefined => undefined);
  const free = (j: number) => !found.includes(j);
  const is = ([a, b]: Ends, c: string, d: string) => (a === c && b === d) || (a === d && b === c);
  now.forEach((line, i) => {
    const j = old.findIndex((l, j) => free(j) && is(l, ...line));
    if (j >= 0) found[i] = j;
  });
  const kept = now.filter((_, i) => found[i] !== undefined);
  now.forEach((line, i) => {
    if (found[i] !== undefined) return;
    const j = old.findIndex((l, j) => {
      const same = l.find((part) => line.includes(part));
      if (!free(j) || !same) return false;
      const [left, took] = [l, line].map((e) => e.find((part) => part !== same)!);
      return kept.some((k) => is(k, left, took));
    });
    if (j >= 0) found[i] = j;
  });
  now.forEach(([from], i) => {
    if (found[i] !== undefined) return;
    const mine = old.flatMap((l, j) => (free(j) && l[0] === from ? [j] : []));
    if (mine.length === 1 && now.filter((l, n) => found[n] === undefined && l[0] === from).length === 1) found[i] = mine[0];
  });
  return found;
}

const stops = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => i / 8);
/** The outline and the arrow heads. While `go` runs, on the way `way` gives. */
export function outline(now: Form, go?: AnimatedNode, way?: (k: number) => Form, straight = true) {
  const inputRange = straight ? [0, 1] : stops;
  const all = way && inputRange.map(way);
  // Many corners of one shape share a number.
  const made = new Map<string, AnimatedNode>();
  const num = (here: number, of: (form: Form) => number) => {
    const outputRange = all?.map(of);
    if (!go || !outputRange || outputRange.every((n) => n === here)) return here;
    const key = outputRange.join(" ");
    if (!made.has(key)) made.set(key, go.interpolate({ inputRange, outputRange }));
    return made.get(key)!;
  };
  const at = (i: number) => num(now.at[i], (f) => f.at[i]);
  const tip = (i: number) => num(now.tips[i], (f) => f.tips[i]);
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
