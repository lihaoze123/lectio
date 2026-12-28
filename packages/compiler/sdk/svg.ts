// A small, safe part of SVG, turned into paths the reader draws itself.
// Everything becomes absolute M, L, C and Z, so the reader needs no SVG parser.
export type Shape = {
  // The same number means the same thing in the next picture, so a change can be played.
  key: number;
  part?: string;
  // Shut shapes can be filled. Open ones are lines.
  shut: boolean;
  path: string;
  // Points along the outline, to tell which shape a press is nearest to.
  // One run for each time the pen is lifted.
  points: [number, number][][];
  fill?: "none" | Fill;
  stroke?: "none";
  width?: number;
  dash?: number[];
  tip?: "end" | "start" | "both";
  /** The two parts a line holds together. */
  ends?: [string, string];
};
// Red and black are told apart in a red-black tree, so they stay what they are in the dark.
type Fill = "ink" | "red" | "black";
// `on` is the solid color a label stands on.
export type Label = { key: number; on?: Fill; part?: string; text: string; x: number; y: number; anchor: "start" | "middle" | "end"; small: boolean; strong: boolean };
export type Named = { id: string; name: string };
/** A photo beside the lesson. It lies under all that is drawn. */
export type Photo = { src: string; x: number; y: number; width: number; height: number };
export type Picture = { width: number; height: number; photos?: Photo[]; shapes: Shape[]; labels: Label[]; parts: Named[] };

type Matrix = [number, number, number, number, number, number];
type Point = [number, number];
type Seg = { op: "M" | "L" | "Z"; p: Point[] } | { op: "C"; p: Point[] };
export type Tag = { key: number; name: string; attrs: Record<string, unknown>; children: Tag[]; text: string; node: unknown };
type Say = (node: unknown, message: string) => void;

const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
const at = (m: Matrix, [x, y]: Point): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const number = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const numbers = (text: string) => (text.match(number) ?? []).map(Number);
const short = (n: number) => String(Math.round(n * 100) / 100);

function matrix(text: string): Matrix | undefined {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  if (text.replace(/[a-z]+\s*\([^)]*\)[\s,]*/gi, "").trim()) return undefined;
  for (const [, name, inside] of text.matchAll(/([a-z]+)\s*\(([^)]*)\)/gi)) {
    const n = numbers(inside);
    if (name === "translate") m = times(m, [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0]);
    else if (name === "scale") m = times(m, [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0]);
    else if (name === "rotate") {
      const a = ((n[0] ?? 0) * Math.PI) / 180;
      const [x, y] = [n[1] ?? 0, n[2] ?? 0];
      m = times(times(times(m, [1, 0, 0, 1, x, y]), [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), [1, 0, 0, 1, -x, -y]);
    } else return undefined;
  }
  return m;
}

// An elliptical arc as cubics (SVG 2, B.2.4).
function arc(from: Point, rx: number, ry: number, turn: number, large: boolean, sweep: boolean, to: Point): Point[][] {
  if (!rx || !ry) return [[from, to, to]];
  if (from[0] === to[0] && from[1] === to[1]) return [];
  [rx, ry] = [Math.abs(rx), Math.abs(ry)];
  const f = (turn * Math.PI) / 180;
  const [c, s] = [Math.cos(f), Math.sin(f)];
  const [dx, dy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
  const [x, y] = [c * dx + s * dy, -s * dx + c * dy];
  const grow = Math.sqrt(Math.max(1, (x / rx) ** 2 + (y / ry) ** 2));
  rx *= grow;
  ry *= grow;
  const below = (rx * y) ** 2 + (ry * x) ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - below) / below));
  const [cx, cy] = [(k * rx * y) / ry, (-k * ry * x) / rx];
  const mid: Point = [c * cx - s * cy + (from[0] + to[0]) / 2, s * cx + c * cy + (from[1] + to[1]) / 2];
  const start = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let sweepBy = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - start;
  if (sweep && sweepBy < 0) sweepBy += 2 * Math.PI;
  if (!sweep && sweepBy > 0) sweepBy -= 2 * Math.PI;
  const n = Math.ceil(Math.abs(sweepBy) / (Math.PI / 2) - 1e-9);
  const step = sweepBy / n;
  const h = (4 / 3) * Math.tan(step / 4);
  const place = (u: number, v: number): Point => [mid[0] + c * rx * u - s * ry * v, mid[1] + s * rx * u + c * ry * v];
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = [start + i * step, start + (i + 1) * step];
    return [
      place(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)),
      place(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)),
      place(Math.cos(b), Math.sin(b)),
    ];
  });
}

const takes: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
function trace(d: string): Seg[] | undefined {
  const out: Seg[] = [];
  let now: Point = [0, 0];
  let home: Point = [0, 0];
  let bend: Point | undefined;
  let was = "";
  const tokens = d.match(/[a-z][^a-z]*(?:e[-+]?\d+[^a-z]*)*/gi) ?? [];
  if (!/^\s*m/i.test(d) || tokens.join("").length !== d.trim().length) return undefined;
  for (const token of tokens) {
    let op = token[0];
    const low = op.toLowerCase();
    const size = takes[low];
    if (size === undefined) return undefined;
    // The two flags of an arc may be written without a gap.
    const rest = low === "a" ? token.slice(1).replace(/((?:[-+.\d]+[\s,]+){3})([01])[\s,]*([01])[\s,]*/g, "$1$2 $3 ") : token.slice(1);
    const n = numbers(rest);
    if (size ? !n.length || n.length % size : n.length) return undefined;
    for (let i = 0; i < Math.max(1, size ? n.length / size : 1); i++) {
      const v = n.slice(i * size, (i + 1) * size);
      const rel = op === low;
      const p = (j: number): Point => (rel ? [now[0] + v[j], now[1] + v[j + 1]] : [v[j], v[j + 1]]);
      const mirror = (kind: string): Point => (bend && kind.includes(was) ? [2 * now[0] - bend[0], 2 * now[1] - bend[1]] : now);
      let next = now;
      let hold: Point | undefined;
      const quad = (q: Point, end: Point) => {
        const two = (a: Point): Point => [a[0] + (2 / 3) * (q[0] - a[0]), a[1] + (2 / 3) * (q[1] - a[1])];
        out.push({ op: "C", p: [two(now), two(end), end] });
        [hold, next] = [q, end];
      };
      if (low === "m") {
        next = home = p(0);
        out.push({ op: "M", p: [next] });
      } else if (low === "z") {
        next = home;
        out.push({ op: "Z", p: [] });
      } else if (low === "l") out.push({ op: "L", p: [(next = p(0))] });
      else if (low === "h") out.push({ op: "L", p: [(next = [rel ? now[0] + v[0] : v[0], now[1]])] });
      else if (low === "v") out.push({ op: "L", p: [(next = [now[0], rel ? now[1] + v[0] : v[0]])] });
      else if (low === "c") {
        out.push({ op: "C", p: [p(0), (hold = p(2)), (next = p(4))] });
      } else if (low === "s") {
        const first = mirror("cs");
        out.push({ op: "C", p: [first, (hold = p(0)), (next = p(2))] });
      } else if (low === "q") quad(p(0), p(2));
      else if (low === "t") quad(mirror("qt"), p(0));
      else {
        next = p(5);
        for (const c of arc(now, v[0], v[1], v[2], !!v[3], !!v[4], next)) out.push({ op: "C", p: c });
      }
      [now, bend, was] = [next, hold, low];
      // More pairs after a move are lines.
      if (low === "m") op = rel ? "l" : "L";
      if (low === "m" && i === 0 && n.length > 2) {
        const more = trace("M" + now.join(" ") + op + n.slice(2).join(" "));
        if (!more) return undefined;
        out.push(...more.slice(1));
        now = more.at(-1)!.p.at(-1)!;
        break;
      }
    }
  }
  return out;
}

function sample(segs: Seg[]): Point[][] {
  const runs: Point[][] = [];
  let out: Point[] = [];
  let now: Point = [0, 0];
  let home: Point = [0, 0];
  const line = (to: Point) => {
    for (let i = 1; i <= 8; i++) out.push([now[0] + ((to[0] - now[0]) * i) / 8, now[1] + ((to[1] - now[1]) * i) / 8]);
  };
  for (const { op, p } of segs) {
    if (op === "M") {
      runs.push((out = [p[0]]));
      now = home = p[0];
    }
    else if (op === "Z") {
      line(home);
      now = home;
    } else if (op === "L") {
      line(p[0]);
      now = p[0];
    } else {
      for (let i = 1; i <= 8; i++) {
        const [t, u] = [i / 8, 1 - i / 8];
        const one = (k: 0 | 1) => u ** 3 * now[k] + 3 * u * u * t * p[0][k] + 3 * u * t * t * p[1][k] + t ** 3 * p[2][k];
        out.push([one(0), one(1)]);
      }
      now = p[2];
    }
  }
  return runs;
}

const inside = (run: Point[], x: number, y: number) =>
  run.reduce((odd, [a, b], i) => {
    const [c, d] = run[(i || run.length) - 1];
    return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !odd : odd;
  }, false);

const written = (segs: Seg[]) => segs.map((s) => s.op + s.p.map((p) => p.map(short).join(" ")).join(" ")).join("");
const sampled = (segs: Seg[]) => sample(segs).map((run) => run.map(([x, y]): Point => [Math.round(x), Math.round(y)]));
const middle = (shape: Shape): Point => {
  const n = numbers(shape.path);
  const half = (axis: 0 | 1) => {
    const all = n.filter((_, i) => i % 2 === axis);
    return (Math.min(...all) + Math.max(...all)) / 2;
  };
  return [half(0), half(1)];
};
// Where the way from the middle of a shape to another point leaves its outline.
function edge(run: Point[], from: Point, to: Point): Point {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  let best = 0;
  run.forEach(([a, b], i) => {
    const [c, d] = run[(i || run.length) - 1];
    const [ex, ey] = [a - c, b - d];
    const turn = dx * ey - dy * ex;
    if (!turn) return;
    const along = ((c - from[0]) * ey - (d - from[1]) * ex) / turn;
    const across = ((c - from[0]) * dy - (d - from[1]) * dx) / turn;
    if (across >= 0 && across <= 1 && along <= 1) best = Math.max(best, along);
  });
  return [from[0] + dx * best, from[1] + dy * best];
}

const look = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "marker-start", "marker-end"];
const type = ["text-anchor", "dominant-baseline", "font-size", "font-weight"];
const own: Record<string, string[]> = {
  g: [],
  line: ["x1", "y1", "x2", "y2", "from", "to"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  polyline: ["points"],
  polygon: ["points"],
  path: ["d"],
  text: ["x", "y", "dx", "dy"],
  image: ["href", "x", "y", "width", "height"],
};
const inks: Record<string, Fill> = { currentcolor: "ink", black: "black", "#000": "black", "#000000": "black", red: "red" };

export function picture(svg: Tag, say: Say): Picture {
  const box = numbers(String(svg.attrs.viewBox ?? ""));
  if (box.length !== 4 || box[2] <= 0 || box[3] <= 0) say(svg.node, 'svg 需要 viewBox，例如 viewBox="0 0 320 180"');
  for (const name of Object.keys(svg.attrs))
    if (!["viewBox", "xmlns", "width", "height", ...look, ...type].includes(name)) say(svg.node, "svg 不支持属性 " + name);
  const out: Picture = { width: box[2] || 1, height: box[3] || 1, shapes: [], labels: [], parts: [] };
  const tips = new Set<string>();
  const links: { shape: Shape; node: unknown }[] = [];
  for (const defs of svg.children.filter((c) => c.name === "defs"))
    for (const marker of defs.children) {
      if (marker.name === "marker" && typeof marker.attrs.id === "string") tips.add(marker.attrs.id);
      else say(marker.node, "defs 里只支持 marker，箭头由应用画成统一样子");
    }

  type Kept = Record<string, unknown>;
  const visit = (tag: Tag, m: Matrix, kept: Kept, part?: string) => {
    if (tag.name === "defs" || tag.name === "title") return;
    const mine = own[tag.name];
    if (!mine) return say(tag.node, "图里不支持 <" + tag.name + ">，可用的有：" + Object.keys(own).join("、"));
    const { attrs } = tag;
    for (const name of Object.keys(attrs))
      if (!["id", "transform", ...mine, ...look, ...type].includes(name)) say(tag.node, "<" + tag.name + "> 不支持属性 " + name);
    if (attrs.transform !== undefined) {
      const by = matrix(String(attrs.transform));
      if (!by) return say(tag.node, "transform 只支持 translate、scale 和 rotate");
      m = times(m, by);
    }
    if (attrs.id !== undefined) {
      const id = String(attrs.id);
      if (part) say(tag.node, "部位 “" + id + "” 不能放在部位 “" + part + "” 里面");
      if (!/^[A-Za-z][\w.-]*$/.test(id)) say(tag.node, "id “" + id + "” 要以字母开头，只含字母、数字、点、横线和下划线");
      if (out.parts.some((p) => p.id === id)) say(tag.node, "图里有两个 id 都叫 “" + id + "”");
      const words = (t: Tag): string => (t.name === "text" ? t.text : t.children.map(words).filter(Boolean).join(" "));
      const name = tag.children.find((c) => c.name === "title")?.text || words(tag);
      if (!name) say(tag.node, "部位 “" + id + "” 没有名字，读屏读不出来。请在里面加 <title>");
      out.parts.push({ id, name });
      part = id;
    }
    const style: Kept = { ...kept };
    for (const name of [...look, ...type]) if (attrs[name] !== undefined) style[name] = attrs[name];
    if (tag.name === "g") return tag.children.forEach((c) => visit(c, m, style, part));

    const num = (name: string, or = 0) => {
      const v = attrs[name];
      if (v === undefined) return or;
      const n = typeof v === "number" ? v : /^\s*[-+]?[\d.]+(px)?\s*$/.test(String(v)) ? parseFloat(String(v)) : NaN;
      if (!Number.isFinite(n)) say(tag.node, name + " 要写数字");
      return Number.isFinite(n) ? n : or;
    };
    if (tag.name === "image") {
      if (attrs.id !== undefined || part) say(tag.node, "<image> 自己不能有 id。要点亮或作答的地方，在图上画 <rect id>");
      if (attrs.width === undefined || attrs.height === undefined) say(tag.node, "<image> 要写 width 和 height");
      if (typeof attrs.href !== "string") return say(tag.node, "<image> 要写 href，填讲义旁边的图片文件名");
      if (m[1] || m[2]) say(tag.node, "图片不能转");
      const [x, y] = at(m, [num("x"), num("y")]);
      (out.photos ??= []).push({ src: attrs.href, x, y, width: num("width") * m[0], height: num("height") * m[3] });
      return;
    }
    const color = (name: string) => {
      const v = style[name];
      if (v === undefined || v === "none") return v as "none" | undefined;
      const low = String(v).toLowerCase();
      if (inks[low] && (name === "fill" || low !== "red")) return inks[low];
      if (low === "white" || low === "#fff" || low === "#ffffff") return undefined;
      say(tag.node, name + " 不能写死颜色 “" + v + "”，深色模式会看不清。请删掉，或写 currentColor。" + (name === "fill" ? "要分红黑两种，写 red 和 black" : ""));
      return undefined;
    };
    if (tag.name === "text") {
      if (!tag.text) return say(tag.node, "<text> 里没有文字");
      const size = parseFloat(String(style["font-size"] ?? 16));
      const shift = attrs.dy === undefined ? 0 : String(attrs.dy).endsWith("em") ? parseFloat(String(attrs.dy)) * size : num("dy");
      const middle = ["middle", "central"].includes(String(style["dominant-baseline"]));
      // Labels are placed by their middle, a baseline sits about a third of the size below it.
      const [x, y] = at(m, [num("x") + num("dx"), num("y") + shift - (middle ? 0 : size * 0.35)]);
      const anchor = String(style["text-anchor"] ?? "start");
      if (!["start", "middle", "end"].includes(anchor)) say(tag.node, "text-anchor 只能是 start、middle 或 end");
      color("fill");
      const weight = String(style["font-weight"] ?? "");
      out.labels.push({ key: tag.key, part, text: tag.text, x, y, anchor: anchor as Label["anchor"], small: size < 15, strong: weight === "bold" || Number(weight) >= 500 });
      return;
    }

    const list = () => {
      const n = numbers(String(attrs.points ?? ""));
      if (n.length < 4 || n.length % 2) say(tag.node, "points 要写成成对的坐标，至少两点");
      return "M" + n.join(" ");
    };
    const round = (cx: number, cy: number, rx: number, ry: number) =>
      `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
    let d = "";
    const ends = tag.name === "line" && (attrs.from !== undefined || attrs.to !== undefined) ? ([String(attrs.from ?? ""), String(attrs.to ?? "")] as [string, string]) : undefined;
    // Where it runs is known once everything is drawn.
    if (ends) d = "M0 0L1 1";
    else if (tag.name === "line") d = `M${num("x1")} ${num("y1")}L${num("x2")} ${num("y2")}`;
    else if (tag.name === "circle") d = round(num("cx"), num("cy"), num("r"), num("r"));
    else if (tag.name === "ellipse") d = round(num("cx"), num("cy"), num("rx"), num("ry"));
    else if (tag.name === "polyline") d = list();
    else if (tag.name === "polygon") d = list() + "Z";
    else if (tag.name === "path") d = String(attrs.d ?? "");
    else {
      const [x, y, w, h] = [num("x"), num("y"), num("width"), num("height")];
      const r = Math.min(num("rx", num("ry")), w / 2, h / 2);
      d = r
        ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
        : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    }
    const raw = trace(d);
    if (!raw || raw.length < 2) return say(tag.node, "<" + tag.name + "> 的形状写得不对，画不出来");
    const segs = raw.map((s) => ({ op: s.op, p: s.p.map((p) => at(m, p)) })) as Seg[];
    const tip = (name: string) => {
      const v = style[name];
      if (v === undefined || v === "none") return false;
      const id = /^url\(['"]?#([^)'"]+)['"]?\)$/.exec(String(v))?.[1];
      if (!id || !tips.has(id)) say(tag.node, name + " 指向的 marker 不存在");
      return true;
    };
    const [end, start] = [tip("marker-end"), tip("marker-start")];
    const shut = segs.at(-1)!.op === "Z";
    const fill = color("fill");
    const stroke = color("stroke");
    const wide = style["stroke-width"] === undefined ? undefined : parseFloat(String(style["stroke-width"]));
    const dash = style["stroke-dasharray"] === undefined || style["stroke-dasharray"] === "none" ? undefined : numbers(String(style["stroke-dasharray"]));
    const shape: Shape = {
      key: tag.key,
      part,
      shut,
      path: written(segs),
      points: sampled(segs),
      ...(fill && { fill }),
      ...(stroke === "none" && { stroke }),
      ...(wide !== undefined && Number.isFinite(wide) && { width: wide }),
      ...(dash?.length && { dash }),
      ...((end || start) && { tip: end && start ? ("both" as const) : end ? ("end" as const) : ("start" as const) }),
      ...(ends && { ends }),
    };
    if (ends) links.push({ shape, node: tag.node });
    else out.shapes.push(shape);
  };
  const move: Matrix = [1, 0, 0, 1, -(box[0] || 0), -(box[1] || 0)];
  const kept: Kept = {};
  for (const name of [...look, ...type]) if (svg.attrs[name] !== undefined) kept[name] = svg.attrs[name];
  for (const child of svg.children) visit(child, move, kept);
  const solid = (id: string) => out.shapes.find((s) => s.part === id && s.shut);
  for (const { shape, node } of links) {
    const held = shape.ends!.map(solid);
    const lost = shape.ends!.find((_, i) => !held[i]);
    if (lost !== undefined || held[0] === held[1]) {
      say(node, lost === undefined ? "线的 from 和 to 不能是同一个" : lost ? "线要连到 “" + lost + "”，可是图里没有这个 id，或者它里面没有封闭的图形" : "线的 from 和 to 要一起写，写两头图形的 id");
      continue;
    }
    const [a, b] = held.map((s) => middle(s!));
    // Under a solid shape a line may reach its middle. An arrow stops at the edge.
    const end = (i: 0 | 1) => {
      const [from, to] = i ? [b, a] : [a, b];
      const pointed = shape.tip === "both" || shape.tip === (i ? "end" : "start");
      return pointed || held[i]!.fill === "none" ? edge(held[i]!.points[0], from, to) : from;
    };
    const segs: Seg[] = [{ op: "M", p: [end(0)] }, { op: "L", p: [end(1)] }];
    shape.path = written(segs);
    shape.points = sampled(segs);
  }
  // What is drawn on a photo frames it and does not hide it.
  const onPhoto = ([x, y]: Point) => out.photos?.some((p) => x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height);
  for (const shape of out.shapes) if (shape.shut && !shape.fill && onPhoto(middle(shape))) shape.fill = "none";
  // Lines between shapes lie under them.
  out.shapes.unshift(...links.map((l) => l.shape).filter((s) => s.path !== "M0 0L1 1"));
  for (const label of out.labels) {
    const under = out.shapes.findLast((s) => s.shut && s.fill !== "none" && s.points.some((run) => inside(run, label.x, label.y)));
    if (under?.fill && under.fill !== "none") label.on = under.fill;
  }
  for (const s of out.shapes) if (!s.part) delete s.part;
  for (const s of out.labels) if (!s.part) delete s.part;
  return out;
}
