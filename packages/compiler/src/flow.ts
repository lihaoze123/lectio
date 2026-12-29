// Lays out a Mermaid flowchart with Mermaid's own parser. The app draws the boxes.
import { parseFlowchart } from "@mermaid-js/diagram-flowchart/language";
import * as dagre from "@dagrejs/dagre";

type Point = [number, number];
export type Plan = {
  width: number;
  height: number;
  nodes: { id: string; x: number; y: number; text: string; note?: string }[];
  edges: { id: string; points: Point[]; label?: string; labelAt?: Point; dashed?: boolean; plain?: boolean }[];
};
export type Flow = { label: string; wide: Plan; tall: Plan };
export const box = { w: 96, h: 56 };
const apart = 8;
const round = (n: number) => Math.round(n * 10) / 10;

// `line` counts from the first line of the chart.
export function flow(source: string, say: (line: number, message: string) => void): Flow | undefined {
  const { model, diagnostics } = parseFlowchart(source);
  const lineAt = (at: number) => source.slice(0, at).split("\n").length;
  const wrong = diagnostics.filter((d) => d.severity === "error");
  for (const d of wrong) say(lineAt(d.range?.start ?? 0), "流程图写得不对：" + d.message);
  if (wrong.length) return;
  const find = (text: string) => lineAt(Math.max(0, source.search(new RegExp("(^|[^\\w-])" + text.replace(/[^\w-]/g, "\\$&") + "(?![\\w-])"))));
  let ok = true;
  const no = (line: number, message: string) => {
    ok = false;
    say(line, message);
  };
  if (model.subgraphs.length) no(find("subgraph"), "流程图还不支持 subgraph");
  if (model.classes.length || model.vertices.some((v) => v.styles?.length || v.classes?.length) || model.edges.some((e) => e.style?.length || e.classes?.length))
    no(find("(style|classDef|class|linkStyle)".slice(1, -1).split("|").find((w) => source.includes(w)) ?? "style"), "流程图的颜色由应用上，不能写 style 和 class");
  if (model.links.length || model.callbacks.length) no(find("click"), "流程图里不能写 click");
  for (const v of model.vertices)
    if (v.type && !["square", "round", "rect", "stadium"].includes(v.type)) no(find(v.id), "格子 “" + v.id + "” 用了 " + v.type + " 形状，现在只有方框，写 " + v.id + "[文字]");
  for (const e of model.edges) {
    if (e.start === e.end) no(find(e.start), "“" + e.start + "” 连到了自己，还画不了");
    if (!["arrow_point", "arrow_open"].includes(e.type)) no(find(e.start), "只支持 --> 和 --- 两种线");
  }
  if (!model.vertices.length) no(1, "流程图里没有格子");
  const edges = model.edges.map((e, i) => ({ ...e, id: e.isUserDefinedId ? e.id! : "edge-" + (i + 1) }));
  const names = [...model.vertices.map((v) => v.id), ...edges.map((e) => e.id)];
  for (const name of names) if (names.indexOf(name) !== names.lastIndexOf(name)) no(find(name), "图里有两个 id 都叫 “" + name + "”");
  if (!ok) return;

  // On a phone height is dear.
  const plan = (rankdir: string, ranksep = 56): Plan => {
    const g = new dagre.graphlib.Graph({ multigraph: true });
    const level = rankdir === "LR" || rankdir === "RL";
    g.setGraph({ rankdir, nodesep: level ? 48 : 32, ranksep, marginx: 0, marginy: 0 });
    g.setDefaultEdgeLabel(() => ({}));
    for (const v of model.vertices) g.setNode(v.id, { width: box.w, height: box.h });
    for (const e of edges) g.setEdge(e.start, e.end, e.text ? { width: 12 * e.text.length + 8, height: 20, labelpos: "c" } : {}, e.id);
    dagre.layout(g);
    const at = (id: string) => g.node(id) as unknown as { x: number; y: number };
    const nodes = model.vertices.map((v) => {
      const [text, ...rest] = (v.text ?? v.id).split(/<br\s*\/?>|\n/).map((s) => s.trim());
      return { id: v.id, x: round(at(v.id).x - box.w / 2), y: round(at(v.id).y - box.h / 2), text, ...(rest.length && { note: rest.join(" ") }) };
    });
    const lines: Plan["edges"] = edges.map((e) => {
      const [a, b] = [at(e.start), at(e.end)];
      const points = elbow(a, b, level, model.vertices.filter((v) => v.id !== e.start && v.id !== e.end).map((v) => at(v.id)));
      return {
        id: e.id,
        points,
        ...(e.text && { label: e.text }),
        ...(e.stroke === "dotted" && { dashed: true }),
        ...(e.type === "arrow_open" && { plain: true }),
      };
    });
    const boxes = nodes.map((n) => ({ x: n.x + box.w / 2, y: n.y + box.h / 2, ...box }));
    const taken: Area[] = [];
    for (const l of lines)
      if (l.label) {
        l.labelAt = place(l.label, l.points, [...boxes, ...taken], lines.map((x) => x.points));
        taken.push({ x: l.labelAt[0], y: l.labelAt[1], ...wordsOf(l.label) });
      }
    const xs = [...taken.flatMap((o) => [o.x - o.w / 2, o.x + o.w / 2]), ...nodes.flatMap((n) => [n.x, n.x + box.w]), ...lines.flatMap((l) => l.points.map((p) => p[0]))];
    const ys = [...taken.flatMap((o) => [o.y - o.h / 2, o.y + o.h / 2]), ...nodes.flatMap((n) => [n.y, n.y + box.h]), ...lines.flatMap((l) => l.points.map((p) => p[1]))];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    for (const n of nodes) [n.x, n.y] = [round(n.x - left), round(n.y - top)];
    for (const l of lines) {
      l.points = l.points.map(([x, y]) => [round(x - left), round(y - top)]);
      if (l.labelAt) l.labelAt = [round(l.labelAt[0] - left), round(l.labelAt[1] - top)];
    }
    return { width: round(Math.max(...xs) - left), height: round(Math.max(...ys) - top), nodes, edges: lines };
  };
  return { label: model.accDescr, wide: plan(model.direction), tall: plan(model.direction === "LR" ? "TB" : model.direction === "RL" ? "TB" : model.direction, 40) };
}

// Lines run level and upright only. The first way that meets no other box is taken.
type Spot = { x: number; y: number };
function elbow(a: Spot, b: Spot, level: boolean, others: Spot[]): Point[] {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const side = (s: Spot, x: number, y: number): Point => [s.x + x * (box.w / 2 + apart), s.y + y * (box.h / 2 + apart)];
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  const ways: Point[][] = [];
  if (Math.abs(dy) < 1) ways.push([side(a, sx, 0), side(b, -sx, 0)]);
  if (Math.abs(dx) < 1) ways.push([side(a, 0, sy), side(b, 0, -sy)]);
  const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  if (Math.abs(dx) >= 1 && Math.abs(dy) >= 1) {
    const one: Point[] = [side(a, sx, 0), [b.x, a.y], side(b, 0, -sy)];
    const two: Point[] = [side(a, 0, sy), [a.x, b.y], side(b, -sx, 0)];
    const across: Point[] = [side(a, sx, 0), [mx, a.y], [mx, b.y], side(b, -sx, 0)];
    const down: Point[] = [side(a, 0, sy), [a.x, my], [b.x, my], side(b, 0, -sy)];
    ways.push(...(level ? [across, one, two, down] : [down, two, one, across]));
  }
  // Around: outside everything on one side.
  const far = level ? Math.max(a.y, b.y, ...others.map((o) => o.y)) + box.h / 2 + 24 : Math.max(a.x, b.x, ...others.map((o) => o.x)) + box.w / 2 + 24;
  ways.push(level ? [side(a, 0, 1), [a.x, far], [b.x, far], side(b, 0, 1)] : [side(a, 1, 0), [far, a.y], [far, b.y], side(b, 1, 0)]);
  const free = (way: Point[]) =>
    way.slice(1).every(([x2, y2], i) => {
      const [x1, y1] = way[i];
      return others.every((o) => Math.max(x1, x2) < o.x - box.w / 2 || Math.min(x1, x2) > o.x + box.w / 2 || Math.max(y1, y2) < o.y - box.h / 2 || Math.min(y1, y2) > o.y + box.h / 2);
    });
  return (ways.find(free) ?? ways[ways.length - 1]).map(([x, y]) => [round(x), round(y)]);
}
// The middle of the words of a line: beside its longest stretch that has room.
type Area = { x: number; y: number; w: number; h: number };
const wordsOf = (text: string) => ({ w: [...text].reduce((n, c) => n + (c > "\u2e80" ? 12 : 7), 0), h: 20 });
function place(text: string, points: Point[], boxes: Area[], lines: Point[][]): Point {
  const size = wordsOf(text);
  const runs = points.slice(1).map((p, i) => ({ a: points[i], b: p, long: Math.abs(p[0] - points[i][0]) + Math.abs(p[1] - points[i][1]) }));
  // Of equals the last: near its end a line runs alone.
  runs.reverse().sort((x, y) => y.long - x.long);
  const spots = runs.flatMap(({ a, b }): Point[] => {
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const [over, beside] = [size.h / 2 + 4, size.w / 2 + 12];
    return a[1] === b[1] ? [[x, y - over], [x, y + over]] : [[x + beside, y], [x - beside, y]];
  });
  const meets = ([x, y]: Point, o: Area) => Math.abs(x - o.x) < (size.w + o.w) / 2 && Math.abs(y - o.y) < (size.h + o.h) / 2;
  const stretches = lines.flatMap((l) => l.slice(1).map((p, i) => ({ x: (p[0] + l[i][0]) / 2, y: (p[1] + l[i][1]) / 2, w: Math.abs(p[0] - l[i][0]), h: Math.abs(p[1] - l[i][1]) })));
  const [x, y] = spots.find((at) => ![...boxes, ...stretches].some((o) => meets(at, o))) ?? spots[0];
  return [round(x), round(y)];
}
