// All that the steps of a board show, drawn before anything moves. Every frame is
// drawn over the one before, so a thing with the same key keeps its number.
import { h, options, render, type ComponentChildren, type VNode } from "preact";
import { El } from "./dom.ts";
import { flush } from "./later.ts";
import type { Node } from "./parts.ts";
import { calls, say } from "./tree.ts";

/** One picture, several one after another, or one that follows a number from 0 to 1. */
export type Shows = ComponentChildren | readonly ComponentChildren[] | ((k: number) => ComponentChildren);
export type Scene = { show?: Shows; time?: number; wait?: number; at?: string };
/** Where the steps stand in the lesson, and how to draw something with nothing lit. */
export type Stage = { context: object; dark: (picture: ComponentChildren) => VNode };
type Beat = { frames: number[]; smooth?: true };
type Film = { beats: Beat[]; frames: Node[][] };

// How often a change that runs through is looked at, and how long it takes if nobody says.
const rate = 12;
const usual = 2;
const samples = (time = usual) => Math.max(rate, Math.min(5 * rate, Math.round(time * rate)));

function Place(this: { getChildContext?: () => object }, p: { context: object; children?: ComponentChildren }) {
  this.getChildContext = () => p.context;
  return p.children;
}
type Inner = VNode & { __?: Inner };
type Kept = { root: El; shows: Shows[]; film?: Film; calls: typeof calls };
const stages = new Map<number, Kept>();
// A picture that reads a signal draws itself again. Then the film is old.
let filming = false;
const before = (options as { __r?: (v: Inner) => void }).__r;
(options as { __r?: (v: Inner) => void }).__r = (vnode) => {
  before?.(vnode);
  if (filming) return;
  for (let v: Inner | undefined = vnode; v; v = v.__) if (v.type === (Place as never)) stages.get((v.props as unknown as { id: number }).id)!.film = undefined;
};

/** The first step is where it begins, so it has one picture. A step without any keeps the last one. */
export function film(id: number, scenes: readonly Scene[], stage: Stage, read: (els: El[]) => Node[]): Film {
  let kept = stages.get(id);
  if (!kept) stages.set(id, (kept = { root: new El("film"), shows: [], calls: new Map() }));
  const shows = scenes.map((s) => s.show);
  if (kept.film && shows.length === kept.shows.length && shows.every((s, i) => s === kept.shows[i])) {
    for (const [name, run] of kept.calls) calls.set(name, run);
    return kept.film;
  }
  const frames: Node[][] = [];
  const known = new Map<string, number>();
  const { root } = kept;
  const draw = (picture: ComponentChildren) => {
    render(h(Place as never, { id, context: stage.context } as never, stage.dark(picture)), root as never);
    flush();
    const made = read(root.childNodes);
    const text = JSON.stringify(made);
    if (!known.has(text)) known.set(text, frames.push(made) - 1);
    return known.get(text)!;
  };
  // What can be pressed in the pictures has to be there again when they are not drawn anew.
  const others = [...calls];
  calls.clear();
  filming = true;
  try {
    let last = -1;
    const beats = scenes.map(({ show, time, at }, i): Beat => {
      const runs = typeof show === "function";
      const all: ComponentChildren[] = runs
        ? Array.from({ length: samples(time) + 1 }, (_, n, k = n / samples(time)) => (show as (k: number) => ComponentChildren)(k))
        : show === undefined ? [] : Array.isArray(show) ? [...(show as ComponentChildren[])] : [show as ComponentChildren];
      if (!i && (runs || all.length > 1)) {
        say(at, "第一步是开始时的样子，show 只能给一张图。把要演的放到后面一步");
        all.splice(1);
      }
      const drawn = all.map(draw);
      const first = drawn[0];
      // The picture that stands there already. A change that runs through says itself where it begins.
      if (!runs && first === last) drawn.shift();
      if (last < 0 && first === undefined) drawn.push(draw(null));
      last = drawn.at(-1) ?? last;
      return { frames: drawn, ...(runs && { smooth: true as const }) };
    });
    kept.film = { beats, frames };
  } finally {
    filming = false;
    kept.calls = new Map(calls);
    for (const [name, run] of others) calls.set(name, run);
  }
  kept.shows = shows;
  return kept.film;
}
