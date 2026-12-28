// Lays a chart out from a table. Done twice, for a page and for a phone, so that
// the screen, the web and paper all draw the same thing and none has to measure.
type Tick = { at: number; text: string };
/** One value. `text` is empty where the axis or the reader's pointer has to tell it. */
type Dot = { x: number; y: number; text: string; below?: boolean };
type Name = { text: string; x: number; y: number; anchor: "start" | "middle"; key?: boolean };
export type Plot = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  /** Where the values are zero, or the lowest that is shown. */
  base: number;
  bottom: number;
  ticks: Tick[];
  columns: Tick[];
  dots: Dot[][];
  names: Name[];
  /** How wide a bar is. */
  bar?: number;
};
export type Data = { bar: boolean; x: string; y?: string; series: string[]; rows: { id: string; cells: string[] }[]; values: number[][] };
/** The values one chart has shown so far, for as long as it stands. */
export type Kept = { least?: number; most?: number };

const small = 13;
const long = (text: string) => [...text].reduce((sum, c) => sum + (c < "\u2e80" ? 0.6 : 1), 0) * small;
const round = (n: number) => Math.round(n * 100) / 100;

// Round numbers that the values lie between, four or five of them.
function scale(low: number, high: number) {
  const rough = (high - low || 1) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * ten).find((n) => n >= rough * 0.999)!;
  const [from, to] = [Math.floor(low / step + 1e-9), Math.ceil(high / step - 1e-9)];
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
}

export function plot({ bar, y: title, series, rows, values }: Data, width: number, kept: Kept = {}): Plot {
  const all = values.flat();
  const [least, most] = [Math.min(...all, kept.least ?? Infinity), Math.max(...all, kept.most ?? -Infinity)];
  [kept.least, kept.most] = [least, most];
  // A bar is as long as its value, so it starts at zero. Lines do too, unless all the change would be lost.
  const steps = scale(bar || least < 0 || least <= most / 2 || least === most ? Math.min(0, least) : least, Math.max(most, bar ? 0 : most));
  const [low, high] = [steps[0], steps[steps.length - 1]];
  const unit = rows.every((r) => r.cells.slice(1).every((c) => c.endsWith("%"))) ? "%" : "";
  const tick = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, n >= 10_000 && Number.isInteger(n) ? "," : "") + unit;

  // Few enough values are written where they are, and need no axis beside them.
  const widest = Math.max(...rows.flatMap((r) => r.cells.slice(1).map(long)));
  const told = bar ? rows.length * series.length * (widest + 6) <= width - 24 : series.length === 1 && rows.length * (widest + 16) <= width;
  const left = told ? 8 : Math.max(...steps.map((n) => long(tick(n)))) + 10;
  const height = Math.round(Math.min(200, Math.max(150, width * 0.4)));
  const ends = values[0].map((_, s) => values[values.length - 1][s]);
  const span = high - low || 1;
  const px = (n: number) => (n / span) * height;
  const apart = (row: number[]) => Math.min(...row.flatMap((a, i) => row.slice(i + 1).map((b) => Math.abs(px(a - b)))));
  // Names stand at the ends of the lines. Where the ends meet, two lines are named where they are furthest apart.
  const many = series.length > 1;
  const atEnds = many && !bar && apart(ends) >= 18;
  const inner = values.slice(1, -1).map(apart);
  const between = many && !bar && !atEnds && series.length === 2 && Math.max(0, ...inner) >= 18 ? inner.indexOf(Math.max(...inner)) + 1 : -1;
  const listed = many && !atEnds && between < 0;

  const names: Name[] = [];
  let y = title ? 26 : 4;
  if (listed) {
    let x = 0;
    for (const text of series) {
      const room = 26 + long(text) + 18;
      if (x && x + room - 18 > width) [x, y] = [0, y + 22];
      names.push({ text, x: round(x + 26), y: y + 10, anchor: "start", key: true });
      x += room;
    }
    y += 26;
  }
  const top = y + (told || between >= 0 ? 22 : 10);
  const right = width - (atEnds ? Math.max(...series.map(long)) + 14 : 10);
  const bottom = top + height;
  const down = (n: number) => round(bottom - px(n - low));
  const band = (right - left) / rows.length;
  const pad = bar ? band / 2 : Math.min(28, band / 2);
  const across = (i: number) => round(left + pad + ((right - left - 2 * pad) * i) / (rows.length - 1));
  const thick = bar ? round(Math.min(24, (band * 0.72) / series.length - 2)) : undefined;
  const dots = series.map((_, s) =>
    rows.map((row, i): Dot => {
      const v = values[i][s];
      const [before, after] = [values[i - 1]?.[s], values[i + 1]?.[s]];
      const below = bar ? v < 0 : before > v && after > v;
      const x = bar ? across(i) + (s - (series.length - 1) / 2) * (thick! + 2) : across(i);
      return { x: round(x), y: down(v), text: told ? row.cells[s + 1] : "", ...(below && { below }) };
    }),
  );
  if (atEnds) series.forEach((text, s) => names.push({ text, x: right + 4, y: down(ends[s]), anchor: "start" }));
  if (between >= 0) {
    const [a, b] = values[between];
    series.forEach((text, s) => names.push({ text, x: across(between), y: down(values[between][s]) + ((s ? b > a : a > b) ? -18 : 18), anchor: "middle" }));
  }
  const every = Math.ceil((Math.max(...rows.map((r) => long(r.id))) + 10) / ((right - left - 2 * pad) / (rows.length - 1)));
  return {
    width,
    height: bottom + 44,
    left: round(left),
    right: round(right),
    top,
    base: down(Math.min(Math.max(0, low), high)),
    bottom,
    ticks: told ? [] : steps.map((n) => ({ at: down(n), text: tick(n) })),
    columns: rows.map((r, i) => ({ at: across(i), text: i % every ? "" : r.id })),
    dots,
    names,
    ...(thick && { bar: thick }),
  };
}
