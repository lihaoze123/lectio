// What a lesson imports from "lectio". Everything here runs inside the sandbox,
// next to the author's own components, and is written the same way.
import { Fragment, createContext, h, isValidElement, toChildArray, type ComponentChildren, type FunctionComponent, type VNode } from "preact";
import { useContext, useLayoutEffect, useMemo, useState } from "preact/hooks";
import { Signal, signal } from "@preact/signals";
import { say, type Light } from "./tree.ts";
import type { Scene, Shows } from "./film.ts";

export { Fragment };
export { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "preact/hooks";
export { createContext } from "preact";
export { computed, signal } from "@preact/signals";

type Children = { children?: ComponentChildren };
type At = { __at?: string };
const host = (kind: string, props: object, children?: ComponentChildren) => h("x-lectio" as never, { p: { kind, ...props } } as never, children);
const numbers = new Set("slots reading width height left top gap padding rotate min max step value time wait turn".split(" "));
const tones = ["plain", "tile", "muted", "action", "selected", "line"];
const choices: Record<string, string[]> = {
  tone: tones,
  direction: ["row", "column"],
  align: ["start", "center", "end", "stretch"],
  justify: ["start", "center", "end", "between"],
  round: ["small", "control", "full"],
  size: ["title", "body", "small"],
  block: ["up", "gone", "tried", "right"],
  type: ["line", "bar"],
};
// Wrong names and values are told apart here, where the line is still known.
function kit<P extends object>(name: string, takes: string, draw: (props: P & At) => unknown): FunctionComponent<P> {
  const known = takes.split(" ");
  const made = (props: P & At) => {
    const { __at, ...rest } = props;
    const strange = Object.keys(rest).filter((k) => k !== "children" && !known.includes(k));
    if (strange.length) say(__at, "<" + name + "> 不认识属性 " + strange.join("、") + "，可用的有：" + (takes ? known.join("、") : "（无）"));
    const right = { ...props } as Record<string, unknown>;
    for (const k of strange) delete right[k];
    for (const [k, value] of Object.entries(rest)) {
      const wants = k === "value" && name !== "Slider" ? undefined : numbers.has(k) ? "一个数" : choices[k]?.join("、");
      if (value === undefined || !wants) continue;
      if (numbers.has(k) ? typeof value === "number" && Number.isFinite(value) : choices[k].includes(value as string)) continue;
      say(__at, "<" + name + "> 的 " + k + " 要写" + (numbers.has(k) ? "" : "成：") + wants + "，现在是 " + (JSON.stringify(value) ?? String(value)));
      delete right[k];
    }
    return draw(right as P & At);
  };
  return Object.assign(made, { displayName: name, kit: true }) as never;
}
const flat = (children: ComponentChildren): string =>
  toChildArray(children)
    .map((c) => (typeof c === "object" ? flat((c.props as Children).children) : String(c)))
    .join("")
    .replace(/\s*\n\s*/g, "")
    .trim();

// Steps and choices of one board tell its contents which parts to light.
type Lamp = { step?: { now: number; count: number }; light?: Light; all: Light[]; leads: { light: Light; go: () => void }[] };
const Here = createContext<Signal<Record<number, Lamp>> | null>(null);
const named = (light: Light | undefined, id: string): string[] => (!light ? [] : Array.isArray(light.highlight) ? light.highlight : (light.highlight[id] ?? []));
const useSpots = (id: string) => spotted(Object.values(useContext(Here)?.value ?? {}), id);
function spotted(lamps: Lamp[], id: string) {
  const leads = lamps.flatMap((lamp) => lamp.leads);
  const lit = lamps.flatMap((lamp) => named(lamp.light, id));
  if (!lit.length && !leads.some((l) => named(l.light, id).length)) return undefined;
  return {
    lit,
    leads: [...new Set(leads.flatMap((l) => named(l.light, id)))],
    onPart: (part: string) => leads.find((l) => named(l.light, id).includes(part))?.go(),
  };
}

/** On while the printed version is being made. */
export const printing = signal(false);
export const Handout = kit<Children>("Handout", "", (p) => (printing.value ? h(Fragment, null, p.children) : null) as never);
export const Screen = kit<Children>("Screen", "", (p) => (printing.value ? null : h(Fragment, null, p.children)) as never);

/** `handout` sets the board up for print, once for every picture wanted. `keep` is what is never folded on a small screen. */
export const Board = kit<{ name?: string; keep?: string; handout?: (() => void)[] } & Children>("Board", "name keep handout", (p) => {
  const ways = p.handout;
  if (ways !== undefined && !(Array.isArray(ways) && ways.length && ways.every((f) => typeof f === "function"))) say(p.__at, "<Board> 的 handout 要写成一组函数，每个函数摆好一幅图，例如 [() => { way.value = \"hit\"; }]");
  const prints = printing.value && Array.isArray(ways) ? ways.filter((f) => typeof f === "function") : undefined;
  const lamps = useMemo(() => signal<Record<number, Lamp>>({}), []);
  const lights = Object.values(lamps.value).flatMap((lamp) => lamp.all);
  return h(Here.Provider, { value: lamps }, host("Board", { name: p.name ?? "board", at: p.__at, lights, ...(p.keep !== undefined && { keep: p.keep }), ...(prints?.length && { prints }) }, p.children));
});
// The compiler puts this where a question was written. The answer is not here.
type Rule = (moves: string[]) => unknown;
export const Question = kit<{ name: string; answer?: Rule; others?: Rule[] } & Children>("Question", "name answer others", (p) => {
  // Only while it is compiled. A finished lesson does not hold the rules.
  const route = useMemo(() => p.answer && follow(p.answer, p.others ?? [], p.__at), []);
  return h(Here.Provider, { value: null }, host("Question", { name: p.name, at: p.__at, ...(route && { route }) }, p.children));
});
const longest = 40;
/** Walks by the rule to the end, and asks the other rules at every step what they would do there. */
function follow(rule: Rule, others: Rule[], at: string | undefined) {
  const wrong = (message: string) => void say(at, "<Walk> 的 " + message);
  const plain = (x: unknown) => (typeof x === "number" || (typeof x === "string" && x) ? String(x) : undefined);
  if (typeof rule !== "function") return wrong("answer 要写一个函数，收到已经走过的几步，返回下一步该点哪里，走完了返回 undefined");
  if (others.some((f) => typeof f !== "function")) return wrong("<Feedback> 的 for 要写一个函数，和 answer 一样，返回另一种走法的下一步");
  type Turning = { right: string[]; to: number[]; others: string[] };
  const made: Turning[] = [];
  const known = new Map<string, number>();
  let asks = 0;
  // Where several are right the ways part. They mostly meet again, and are one from there.
  const walk = (moves: string[]): number | undefined => {
    if (moves.length > longest) return wrong("answer 走了 " + longest + " 步还没走完。走完时要返回 undefined");
    if (++asks > 2000) return wrong("answer 几处都对的地方太多，走法数不过来。少走几步，或者只留一处是对的");
    const next = rule([...moves]);
    const right = next === undefined ? [] : (Array.isArray(next) ? next : [next]).map(plain);
    if (next !== undefined && (!right.length || right.some((x) => x === undefined))) return wrong("answer 在第 " + (moves.length + 1) + " 步返回了 " + JSON.stringify(next) + "，要返回那一处的 id，几处都对就返回一组");
    const to: number[] = [];
    for (const id of right as string[]) {
      const at = walk([...moves, id]);
      if (at === undefined) return undefined;
      to.push(at);
    }
    const turning: Turning = {
      right: right as string[],
      to,
      others: right.length
        ? others.map((f) => {
            const other = f([...moves]);
            return plain(Array.isArray(other) ? other[0] : other) ?? "";
          })
        : [],
    };
    const key = JSON.stringify(turning);
    if (!known.has(key)) known.set(key, made.push(turning) - 1);
    return known.get(key);
  };
  if (walk([]) === undefined) return undefined;
  // The beginning was made last. It comes first.
  const last = made.length - 1;
  const route = made.reverse().map((x) => ({ ...x, to: x.to.map((i) => last - i) }));
  const lengths = route.map(() => 0);
  let uneven = false;
  for (let i = last; i >= 0; i--) {
    const all = route[i].to.map((n) => lengths[n] + 1);
    uneven ||= new Set(all).size > 1;
    lengths[i] = all[0] ?? 0;
  }
  if (uneven) return wrong("answer 的几种走法步数不一样，读者看不出还剩几步");
  if (lengths[0] < 2) return wrong("answer 至少要走两步，现在有 " + lengths[0] + " 步。只有一步用 <Pick>");
  return route;
}
const misplaced = (name: string) =>
  kit<Children & Record<string, unknown>>(name, "name among answer parts for id title goal aliases one extra", (p) => {
    say(p.__at, "<" + name + "> 要直接写在讲义正文里，不能放进组件、{…} 或循环，否则没法提前核对答案");
    return null;
  });
export const Mark = misplaced("Mark");
export const Pick = misplaced("Pick");
export const Fill = misplaced("Fill");
export const Reveal = misplaced("Reveal");
export const Write = misplaced("Write");
export const Order = misplaced("Order");
export const Sort = misplaced("Sort");
export const Match = misplaced("Match");
export const Connect = misplaced("Connect");
export const Assemble = misplaced("Assemble");
export const Walk = misplaced("Walk");
export const Point = misplaced("Point");
export const Hint = misplaced("Hint");
export const Right = misplaced("Right");
export const Wrong = misplaced("Wrong");
export const Feedback = misplaced("Feedback");
export const Blank = misplaced("Blank");

export const results = signal<Record<string, boolean>>({});
export const asked = new Set<string>();
/** Whether the reader has solved the question with this name. */
export function solved(name: string) {
  asked.add(name);
  return !!results.value[name];
}
export const walked = signal<Record<string, string[]>>({});
/** What the reader has done so far in the `<Walk>` with this name, one id a step. */
export function moves(name: string): string[] {
  asked.add(name);
  return walked.value[name] ?? [];
}
export const Show = kit<{ when: unknown } & Children>("Show", "when", (p) => host("Show", { open: !!p.when, at: p.__at }, p.children));
export const Link = kit<{ onPress: () => void } & Children>("Link", "onPress", (p) => host("Link", { onPress: p.onPress, at: p.__at }, p.children));

// One of several, by id. Works with a signal, with value and onChange, or alone.
type One = { id: string; when?: unknown; highlight?: Light["highlight"] } & Children;
type Several = { name?: string; value?: string | Signal<string>; onChange?: (id: string) => void } & Children;
/**
 * Without an `id` a step is called by its number, from 1. `show` is what stands over the words until another step
 * shows something else: one picture, several that follow each other within the step, or a function that draws it for
 * every k from 0 to 1. `time` is how many seconds the step moves, `wait` how many it rests before the next one.
 */
export const Step = kit<Partial<One> & { show?: Shows; time?: number; wait?: number }>("Step", "id when highlight show time wait", () => null);
export const Option = kit<One>("Option", "id when highlight", () => null);
let lamp = 0;
function useOne(p: Several & At, of: FunctionComponent<never>, name: string) {
  const alone = useState<string | undefined>(undefined);
  const key = useMemo(() => ++lamp, []);
  const all = toChildArray(p.children).filter((c) => isValidElement(c)).flatMap((c, i) => {
    if (c.type !== of) return (say(p.__at, "这里只能放 <" + name + ">"), []);
    const one = c.props as One & Scene & At;
    if (!one.id && name === "Option") say(one.__at, "<" + name + "> 缺少 id");
    const seconds: { time?: number; wait?: number } = {};
    for (const name of ["time", "wait"] as const) {
      const n = one[name];
      if (n === undefined) continue;
      if (typeof n === "number" && n >= 0 && n <= 20 && (n || name === "wait")) seconds[name] = n;
      else say(one.__at, "<Step> 的 " + name + " 要写秒数，" + (name === "time" ? "大于 0" : "从 0") + "到 20，现在是 " + JSON.stringify(n));
    }
    return [{ ...seconds, id: String(one.id ?? i + 1), at: one.__at, show: one.show, open: one.when === undefined || !!one.when, text: flat(one.children), light: one.highlight && { at: one.__at, highlight: one.highlight } }];
  });
  if (all.length < 2) say(p.__at, "这里至少要有两个 <" + name + ">");
  const value = p.value instanceof Signal ? p.value.value : p.value === undefined ? alone[0] : p.value;
  const set = (id: string) => (p.value instanceof Signal ? void (p.value.value = id) : p.value === undefined ? alone[1](id) : p.onChange?.(id));
  if (value !== undefined && !all.some((o) => o.id === value)) say(p.__at, "没有 “" + value + "” 这一项，可用的有：" + [...new Set(all.map((o) => o.id))].join("、"));
  const left = all.filter((o) => o.open);
  // When the current one goes away, the next one that is left takes its place.
  const now = left.find((o) => o.id === value) ?? all.slice(Math.max(0, all.findIndex((o) => o.id === value))).find((o) => o.open) ?? left[left.length - 1];
  const lamps = useContext(Here);
  useLayoutEffect(() => {
    if (now && value !== undefined && now.id !== value) set(now.id);
    const leads = left.flatMap((o) => (o.light ? [{ light: o.light, go: () => set(o.id) }] : []));
    // What a step lights may come only with that step. The compiler walks them all.
    const next: Lamp = { ...(of === (Step as never) && now && { step: { now: left.indexOf(now), count: left.length } }), light: now?.light, all: now?.light ? [now.light] : [], leads };
    const plain = (l?: Lamp) => JSON.stringify([l?.step, l?.light, l?.leads]);
    if (lamps && plain(lamps.peek()[key]) !== plain(next)) lamps.value = { ...lamps.peek(), [key]: next };
  });
  return { all, left, at: now ? left.indexOf(now) : 0, set };
}
// What the steps show, all of it at once, for the app to play. On the stage nothing
// is lit: that changes with every step, and the pictures do not.
const dark = (picture: ComponentChildren) => h(Here.Provider, { value: null }, picture);
function Film(p: { scenes: Scene[]; now: number }, context: object) {
  const lamps = Object.values(useContext(Here)?.value ?? {});
  return host("Film", { ...p, stage: { context, dark }, spots: (id: string) => spotted(lamps, id) });
}
/**
 * `handout` names the steps to print a picture of. Left out: the last one.
 * `play` lets the reader have the steps go on by themselves.
 */
export const Steps = kit<Several & { play?: boolean; handout?: string[] }>("Steps", "name value onChange play handout", (p) => {
  const { all, left, at, set } = useOne(p, Step, "Step");
  const wanted = p.handout;
  if (wanted !== undefined && !(Array.isArray(wanted) && wanted.length)) say(p.__at, "<Steps> 的 handout 要写成一组步骤的 id");
  for (const id of Array.isArray(wanted) ? wanted : []) if (!all.some((o) => o.id === id)) say(p.__at, "handout 里没有 “" + id + "” 这一步，可用的有：" + [...new Set(all.map((o) => o.id))].join("、"));
  if (!left.length) return null;
  const paper = printing.value && {
    ...(Array.isArray(wanted) && { prints: wanted.filter((id) => left.some((o) => o.id === id)).map((id) => () => set(id)) }),
  };
  const go = (by: number) => () => left[at + by] && set(left[at + by].id);
  const shows = left.some((o) => o.show !== undefined);
  // Paper has room for how a step ends.
  const end = (show: Shows) => (typeof show === "function" ? show(1) : Array.isArray(show) ? show.at(-1) : show) as ComponentChildren;
  const picture = !shows ? null : printing.value ? end(left.slice(0, at + 1).findLast((o) => o.show !== undefined)?.show) : h(Film, { scenes: left, now: at });
  const seconds = (name: "time" | "wait") => left.some((o) => o[name] !== undefined) && { [name + "s"]: left.map((o) => o[name] ?? null) };
  return h(Fragment, null, picture, host("Steps", { name: p.name ?? "steps", text: left[at].text, first: at === 0, last: at === left.length - 1, onPrevious: go(-1), onNext: go(1), now: at, texts: left.map((o) => o.text), onStep: (i: number) => left[i] && set(left[i].id), ...seconds("time"), ...seconds("wait"), ...(p.play && { play: true, onFirst: () => set(left[0].id) }), at: p.__at, ...paper }));
});
export const Choose = kit<Several & { label: string }>("Choose", "name label value onChange", (p) => {
  const { left, at, set } = useOne(p, Option, "Option");
  if (!left.length) return null;
  return host("Choose", { name: p.name ?? "choose", label: p.label, labels: left.map((o) => o.text), value: at, onChange: (i: number) => left[i] && set(left[i].id), at: p.__at });
});

// Content written once can be shown again by its id.
const made = new Map<string, () => VNode>();
function content<P extends { id?: string }>(name: string, takes: string, draw: (props: P & At, id: string, spots: ReturnType<typeof useSpots>) => VNode | null) {
  const own: FunctionComponent<P> = kit<P>(name, "id " + takes, (p) => {
    const id = p.id ?? name.toLowerCase();
    const spots = useSpots(id);
    made.set(id, () => h(own as never, p as never));
    return draw(p, id, spots);
  });
  return own;
}
export const Use = kit<{ id: string }>("Use", "id", (p) => {
  const it = made.get(p.id);
  if (!it) say(p.__at, "前面没有 id 为 “" + p.id + "” 的内容，可用的有：" + ([...made.keys()].join("、") || "（无）"));
  return it?.() ?? null;
});
// `data` comes from the compiler, which reads the fence.
export const Code = content<{ id?: string; language?: string; data?: string } & Children>("Code", "language data", (p, id, spots) => {
  const { language = p.language ?? "", lines = flat2(p.children) } = p.data ? JSON.parse(p.data) : {};
  return host("Code", { id, language, lines, spots, at: p.__at });
});
const flat2 = (children: ComponentChildren) => toChildArray(children).join("").replace(/^\n|\n\s*$/g, "").split("\n").map((text, i) => ({ id: String(i + 1), text }));
export const Diagram = content<{ id?: string; alt?: string; caption?: string; data?: string }>("Diagram", "alt caption data", (p, id, spots) => {
  if (!p.data) return (say(p.__at, "<Diagram> 里要放一个 ```mermaid 代码块，写 flowchart"), null);
  const { label, ...plan } = JSON.parse(p.data);
  if (!p.alt && !label) say(p.__at, "流程图要有一句说明给读屏，写 <Diagram alt=\"…\"> 或在图里写 accDescr: …");
  return host("Diagram", { id, label: p.alt ?? label ?? "", caption: p.caption, ...plan, spots, at: p.__at });
});
export const Table = content<{ id?: string; label?: string; use?: "lookup" | "compare" } & Children>("Table", "label use", (p, id, spots) => host("Table", { id, label: p.label, use: p.use, spots, at: p.__at }, p.children));
/** A table as a chart. The first column runs along the bottom, every other one is a line or a set of bars. `y` names what is counted. Inside a component `data` takes the place of the table, one object a row. */
export const Chart = content<{ id?: string; type?: "line" | "bar"; y?: string; caption?: string; data?: readonly Record<string, string | number>[] } & Children>("Chart", "type y caption data", (p, id, spots) =>
  // What the axis has reached stays, or a change of the numbers would hide in a change of the scale.
  host("Chart", { id, kept: useMemo(() => ({}), []), type: p.type, y: p.y, caption: p.caption, data: p.data, spots, at: p.__at }, p.children),
);
/** `caption` says what the picture shows. What follows from it belongs in the text. */
export const Drawing = content<{ id?: string; alt: string; caption?: string } & Children>("Drawing", "alt caption", (p, id, spots) => {
  if (!p.alt) say(p.__at, "<Drawing> 缺少 alt，读屏读不出这张图画了什么");
  return host("Drawing", { id, label: p.alt ?? "", caption: p.caption, spots, at: p.__at }, p.children);
});
type Word = string | number;
/** `reading` says which one is being read, from 1: it is lit, and those before it are over. With `edit` the reader may put any of these in any place. `items` is then a signal, or comes with `onChange`. */
export const Sequence = content<{ id?: string; items: readonly Word[] | Signal<Word[]>; reading?: number; edit?: readonly Word[]; onChange?: (items: Word[]) => void }>("Sequence", "items reading edit onChange", (p, id, spots) => {
  const { items: given, edit } = p;
  const items = given instanceof Signal ? given.value : given;
  const first = useMemo(() => items.map(String), []);
  const inBoard = useContext(Here);
  const more = () => {
    if (!edit || printing.value) return {};
    if (!Array.isArray(edit) || !edit.length) return void say(p.__at, "<Sequence> 的 edit 要写可以换成哪些，例如 edit={[1, 2, 3]}");
    if (!inBoard) return void say(p.__at, "能改的 <Sequence> 要放进 <Board>");
    if (!(given instanceof Signal) && !p.onChange) return void say(p.__at, "能改的 <Sequence>，items 要写一个 signal，例如 items={visits}，算东西时读 visits.value");
    const all: Word[] = [...edit, ...items];
    // Back to what the author wrote: a number stays a number.
    const change = (texts: string[]) => {
      const next = texts.map((text) => all.find((x) => String(x) === text)!);
      if (given instanceof Signal) given.value = next;
      else p.onChange!(next);
    };
    return { edit: edit.map(String), first, onEdit: change };
  };
  return host("Sequence", { id, items: items.map((x, i) => ({ id: String(i + 1), text: String(x) })), ...(p.reading !== undefined && { reading: p.reading }), spots, ...more(), at: p.__at });
});

/**
 * Blocks standing in slots, from left to right. `items` is one row that stays, to look at or to answer with.
 * With `steps` there is a row for every `<Step>` of the board, and the app plays how one becomes the next:
 * who comes, who has to go and who moves up. `about` names the block each step speaks of.
 * With `slots` the places are drawn too, and `items` may change by themselves: the app plays that as well.
 * `label` stands above the row. `notes` says under it what came of each step, and changes only when that has happened.
 * With `colored` every block keeps a color of its own, up to five of them.
 */
export const Blocks = content<{ id?: string; items?: readonly Word[]; steps?: readonly (readonly Word[])[]; about?: readonly Word[]; slots?: number; colored?: boolean; label?: string; notes?: readonly string[]; name?: (item: Word) => string }>("Blocks", "items steps about slots colored label notes name", (p, id, spots) => {
  const step = Object.values(useContext(Here)?.value ?? {}).find((lamp) => lamp.step)?.step;
  const { steps, about, notes } = p;
  const wrong = (message: string) => (say(p.__at, "<Blocks> " + message), null);
  const rows = steps ?? (p.items && [p.items]);
  if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray)) return wrong("要写 items={[1, 2, 3]}，或者写 steps，每一步一排，例如 steps={[[1], [1, 2]]}");
  if (steps && p.items) return wrong("的 items 和 steps 只写一个");
  if (steps && step && step.count !== steps.length) return wrong("的 steps 有 " + steps.length + " 排，这块题板有 " + step.count + " 步，要一样多");
  if (about && about.length !== rows.length) return wrong("的 about 要和 steps 一样多，现在是 " + about.length + " 和 " + rows.length);
  if (notes && notes.length !== steps?.length) return wrong(steps ? "的 notes 要和 steps 一样多，现在是 " + notes.length + " 和 " + steps.length : "的 notes 要和 steps 一起写，每一步一句");
  const slots = p.slots ?? Math.max(1, ...rows.map((row) => row.length));
  const over = rows.findIndex((row) => row.length > slots);
  if (over >= 0) return wrong("第 " + (over + 1) + " 排有 " + rows[over].length + " 块，slots 只有 " + slots + " 格");
  // A reader who goes wrong may put one in twice. The second goes by another name.
  const slotted = p.slots !== undefined;
  const twice = !(slotted && p.items) && rows.find((row) => new Set(row.map(String)).size < row.length);
  if (twice) return wrong("一排里不能有两块一样的，现在有 " + twice.join("、"));
  const now = steps ? Math.min(step?.now ?? 0, steps.length - 1) : 0;
  const called = (x: Word, i: number, row: readonly Word[]) => {
    const before = row.slice(0, i).filter((y) => String(y) === String(x)).length;
    return { id: String(x) + (before ? "·" + (before + 1) : ""), text: String(x), name: p.name?.(x) ?? String(x) };
  };
  return host("Blocks", { id, slots, ...(slotted && { slotted }), items: rows[now].map(called), ...(steps && { now, steps: rows.map((row) => row.map(called)) }), ...((steps || about) && { about: (about ?? []).map(String) }), ...(p.colored && { colored: true }), ...(p.label && { label: p.label }), ...(notes && { notes: notes.map(String), note: String(notes[now]) }), spots, at: p.__at });
});

/** The mistake readers make here, and why it is one. */
export const Pitfall = kit<Children>("Pitfall", "", (p) => host("Pitfall", { at: p.__at }, p.children));
/** A worked example: the question, a numbered list of steps, the result. */
export const Example = kit<Children>("Example", "", (p) => host("Example", { at: p.__at }, p.children));
// The compiler puts these where $…$, $$…$$ and [^note] were written.
export const Tex = kit<{ tex: string }>("Tex", "tex", (p) => host("Tex", { tex: p.tex, at: p.__at }));
export const Formula = kit<{ tex: string }>("Formula", "tex", (p) => host("Formula", { tex: p.tex, at: p.__at }));
/** ![alt](src "caption"). The compiler has measured it. */
export const Photo = kit<{ src: string; alt: string; caption?: string; width: number; height: number }>("Photo", "src alt caption width height", (p) => host("Photo", { src: p.src, label: p.alt, caption: p.caption, width: p.width, height: p.height, at: p.__at }));
export const Cite = kit<{ n: string }>("Cite", "n", (p) => host("Cite", { n: p.n, at: p.__at }));
export const Notes = kit<Children>("Notes", "", (p) => host("Notes", { at: p.__at }, p.children));
export const Note = kit<Children>("Note", "", (p) => host("Note", { at: p.__at }, p.children));

// For tools of one's own. Lengths are at the normal text size and grow with it.
/**
 * Something the reader can point at, mark or pick. `name` is what a screen reader says.
 * With `block` it is a thick block: it stands, is gone and leaves its place empty, was
 * tried, or is the right one. Several that change at once go in their `turn`, from 0.
 */
export const Part = kit<{ id: string | number; name: string; note?: string; width?: number; height?: number; block?: "up" | "gone" | "tried" | "right"; turn?: number; onPress?: () => void } & Children>("Part", "id name note width height block turn onPress", (p) => {
  const spots = useSpots("");
  const id = String(p.id);
  const leads = spots?.leads.includes(id);
  const { __at, children, id: _, onPress, ...rest } = p;
  return host("Part", { ...rest, part: id, lit: !!spots?.lit.includes(id), onPress: onPress ?? (leads ? () => spots!.onPart(id) : undefined), at: __at }, children);
});
type Tone = "plain" | "tile" | "muted" | "action" | "selected" | "line";
export type BoxProps = {
  direction?: "row" | "column";
  gap?: number;
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  wrap?: boolean;
  /** Takes an equal share of the room that is left. */
  grow?: boolean;
  /** Stands in the middle of the board. */
  center?: boolean;
  width?: number;
  height?: number;
  /** With left or top the box is placed inside its parent box. A change is played as a move. */
  left?: number;
  top?: number;
  rotate?: number;
  padding?: number;
  tone?: Tone;
  round?: "small" | "control" | "full";
  /** What a screen reader says in place of what is inside. */
  label?: string;
} & Children;
export const Box = kit<BoxProps>("Box", "direction gap align justify wrap grow center width height left top rotate padding tone round label", ({ __at, children, ...rest }) => host("Box", { ...rest, at: __at }, children));
export const Text = kit<{ size?: "title" | "body" | "small"; tone?: Tone; live?: boolean } & Children>("Text", "size tone live", ({ __at, children, ...rest }) => host("Text", { ...rest, text: "", at: __at }, children));
export const Button = kit<{ onPress: () => void; primary?: boolean; disabled?: boolean } & Children>("Button", "onPress primary disabled", ({ __at, children, ...rest }) => host("Button", { ...rest, label: "", at: __at }, children));
export const Slider = kit<{ label: string; min: number; max: number; step?: number; value: number; text?: string; onChange: (value: number) => void }>("Slider", "label min max step value text onChange", ({ __at, ...rest }) => host("Slider", { step: 1, ...rest, at: __at }));
