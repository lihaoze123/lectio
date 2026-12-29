// The checks of crates/lesson-vm/src/tree.rs for a page, where no Rust runs. The
// words come from that file, and both sides run crates/lesson-vm/tests/turns.json.
type Test = (value: unknown) => boolean;
type Field = { test: Test; optional: boolean };
type Shape = Map<string, Field>;
export type Checked = { id: number; type: string; props: Record<string, unknown>; children: Checked[] };

const MAX_NODES = 4000;
const MAX_DEPTH = 48;
const holds = ["Film", "Show", "Board", "Question", "Part", "Box"];
// Content that only illustrates the text needs no board.
const loose = ["Title", "Heading", "Prose", "Show", "Board", "Question", "Code", "Table", "Sequence", "Blocks", "Diagram", "Drawing", "Chart", "Formula", "Pitfall", "Example", "Notes", "Photo"];

const plain = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const camel = (s: string) => s.replace(/^r#/, "").replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
const whole = (most: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;

export function checker(shapeText: string, wordText: string) {
  const shapes = new Map<string, Shape>();
  const words = new Map<string, readonly string[]>();
  const fits = (value: unknown, shape: Shape) => {
    if (!plain(value)) return false;
    for (const key of Object.keys(value)) if (!shape.has(key)) return false;
    for (const [key, field] of shape) if (Object.hasOwn(value, key) ? !field.test(value[key]) : !field.optional) return false;
    return true;
  };
  const known: Record<string, Test> = {
    String: (v) => typeof v === "string",
    bool: (v) => typeof v === "boolean",
    f64: (v) => typeof v === "number",
    u8: whole(255),
    usize: whole(Number.MAX_SAFE_INTEGER),
    "[f64; 2]": (v) => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number"),
    // Looked at one by one, as the rest of the tree is.
    Node: plain,
    Call: (v) => plain(v) && Object.keys(v).length === 1 && typeof v.call === "string",
  };
  const test = (type: string): Test => {
    if (known[type]) return known[type];
    const [, outer, inner] = /^(Vec|Option)<(.*)>$/.exec(type) ?? [];
    if (outer) {
      const one = test(inner);
      return outer === "Vec" ? (v) => Array.isArray(v) && v.every(one) : (v) => v === null || one(v);
    }
    return (v) => {
      const shape = shapes.get(type);
      if (shape) return fits(v, shape);
      const all = words.get(type);
      if (!all) throw Error("tree.rs 里有不认识的类型 " + type);
      return typeof v === "string" && all.includes(v);
    };
  };
  for (const [, name, body] of wordText.matchAll(/(\w+) \{ (.*?) \}/g)) words.set(name, body.split(", ").map((w) => w[0].toLowerCase() + w.slice(1)));
  for (const [, name, body] of shapeText.matchAll(/^ *(\w+) \{ (.*) \}$/gm)) {
    const shape: Shape = new Map();
    for (const [, given, field, type] of body.matchAll(/(\??)([\w#]+): (\[[^\]]*\]|\w+(?:<.*?>+)?)(?:, |$)/g))
      shape.set(camel(field), { test: test(type), optional: !!given || type.startsWith("Option<") });
    shapes.set(name, shape);
  }

  const finite = (value: unknown): string | undefined => {
    if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= 1e6 ? undefined : "数字太大";
    if (typeof value === "string") return value.length > 64 * 1024 ? "文字太长" : undefined;
    if (typeof value !== "object" || value === null) return;
    for (const v of Object.values(value)) {
      const wrong = finite(v);
      if (wrong) return wrong;
    }
  };
  const more: Record<string, (p: any) => string | undefined> = {
    Choose: (p) => (p.value < p.labels.length ? undefined : "value 越界"),
    Steps: (p) => {
      const fits = (all?: (number | null)[] | null) => !all || (all.length === p.texts.length && all.every((n) => n === null || (n >= 0 && n <= 20)));
      return p.now >= p.texts.length ? "now 越界" : fits(p.times) && fits(p.waits) ? undefined : "秒数不对";
    },
    Film: (p) => (p.beats.length && p.beats.every((b: { frames: number[] }) => b.frames.every((i) => i < p.frames.length)) ? undefined : "步骤和画面对不上"),
    Blocks: (p) => {
      const rows: unknown[][] = p.steps ?? [];
      return p.slots >= 1 && p.slots <= 12 && [...rows, p.items].every((row) => row.length <= p.slots) && (!rows.length || (p.now ?? 0) < rows.length) && (!p.notes || p.notes.length === rows.length) ? undefined : "格数和方块对不上";
    },
    Table: (p) => (p.rows.every((r: { cells: unknown[] }) => r.cells.length === p.columns.length) ? undefined : "每行的格数要和表头一样"),
    Chart: (p) => {
      const fits = (plot: { columns: unknown[]; dots: unknown[][] }) => plot.columns.length === p.rows.length && plot.dots.length === p.series.length && plot.dots.every((line) => line.length === p.rows.length);
      const [rows, series] = [p.rows.length, p.series.length];
      return rows > 1 && series >= 1 && series <= 4 && p.rows.every((r: { cells: unknown[] }) => r.cells.length === series + 1) && [p.wide, p.narrow].every(fits) ? undefined : "图和数对不上";
    },
    Drawing: (p) => (p.shapes.every((s: { path: string }) => /^[MLCZ \-.0-9]*$/.test(s.path)) ? undefined : "路径不对"),
    Slider: (p) => (p.min < p.max && p.step > 0 && p.value >= p.min && p.value <= p.max ? undefined : "value 要在 min 和 max 之间，step 要大于 0"),
  };

  /** Throws unless this is something a lesson may draw. */
  return (text: string): Checked[] => {
    const turn: unknown = JSON.parse(text);
    if (!plain(turn) || Object.keys(turn).sort().join() !== "problems,tree" || !Array.isArray(turn.tree) || !Array.isArray(turn.problems)) throw Error("讲义画的内容格式不对");
    let ids = new Set<number>();
    let film = false;
    const names = new Set<string>();
    const visit = (node: unknown, depth: number, home: boolean) => {
      if (depth > MAX_DEPTH || ids.size >= MAX_NODES) throw Error("讲义画的内容太多");
      if (!plain(node) || Object.keys(node).sort().join() !== "children,id,props,type" || !whole(2 ** 32 - 1)(node.id) || typeof node.type !== "string" || !Array.isArray(node.children)) throw Error("讲义画的内容格式不对");
      const { id, type: kind, props, children } = node as Checked;
      if (ids.has(id)) throw Error("讲义画的内容编号重复");
      ids.add(id);
      if (film && (kind === "Film" || kind === "Steps")) throw Error("<Steps> 不能放在另一个步骤的 show 里");
      const shape = [...loose, "Choose", "Film", "Steps", "Part", "Box", "Text", "Button", "Slider"].includes(kind) && shapes.get(kind);
      if (!shape) throw Error("讲义用了不认识的组件 " + kind.slice(0, 40));
      const wrong = fits(props, shape) ? (more[kind]?.(props) ?? finite(props)) : "有多出、缺少或不对的属性";
      if (wrong) throw Error("<" + kind + "> 的属性不对：" + wrong);
      if (!holds.includes(kind) && children.length) throw Error("<" + kind + "> 里不能放东西");
      const boxed = kind === "Board" || kind === "Question";
      if (boxed) {
        if (home) throw Error("<" + kind + "> 不能放在另一块题板里");
        if (names.has(props.name as string)) throw Error("名字用了两次");
        names.add(props.name as string);
      }
      if (!home && !loose.includes(kind)) throw Error("<" + kind + "> 要放在 <Board> 或题目里");
      if (home && ["Pitfall", "Example", "Notes"].includes(kind)) throw Error("<" + kind + "> 直接写在正文里，不能放进题板或题目");
      if (kind === "Film") {
        // Each is a picture of its own, and the same thing has the same number in all.
        const mine = ids;
        film = true;
        for (const frame of props.frames as unknown[][]) {
          ids = new Set();
          for (const one of frame) visit(one, depth + 1, true);
        }
        film = false;
        ids = mine;
      }
      for (const child of children) visit(child, depth + 1, home || boxed);
    };
    for (const node of turn.tree) visit(node, 0, false);
    return turn.tree as Checked[];
  };
}
