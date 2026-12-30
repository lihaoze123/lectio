// The printed version of a lesson, worked out once while it is built. Whoever
// prints it later runs no program: every picture is already set.
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { contents, madeParts, partsOf, walk, type Node } from "../sdk/parts.ts";
import type { Problem } from "../sdk/tree.ts";
import type { Plan } from "./formula.ts";
import type { Question } from "./lesson.ts";
import { Trial } from "./trial.ts";

export type Run = { text: string; bold?: true; italic?: true; code?: true; gone?: true; math?: Plan; note?: string; url?: string };
export type Block = { runs: Run[] } | { items: Block[][]; from?: number };
export type Paper = { type: string; props: Record<string, unknown>; children: Paper[] };
/** One picture of a board. `steps` are printed as a list under it. */
export type Figure = { caption: string; step?: number; steps: string[]; children: Paper[] };

type Md = { type: string; value?: string; children?: Md[]; url?: string; ordered?: boolean; start?: number };
const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
type Plans = { own: Record<string, Plan>; inline: Record<string, Plan> };
// Markdown into runs of one look each. Formulas come from the ones set before.
const writer = (inline: Plans["inline"]) => {
  function runs(nodes: Md[], look: Omit<Run, "text"> = {}): Run[] {
    return nodes.flatMap((n): Run[] => {
      if (n.type === "text") return [{ text: n.value!, ...look }];
      if (n.type === "inlineCode") return [{ text: n.value!, ...look, code: true }];
      if (n.type === "break") return [{ text: "\n", ...look }];
      if (n.type === "inlineMath") return [{ text: "", math: inline[n.value!] }];
      if (n.type === "link" && n.url!.startsWith("#note=")) return [{ text: "", note: n.url!.slice(6) }];
      if (n.type === "link" && /^https?:/.test(n.url!)) return runs(n.children ?? [], { ...look, url: n.url! });
      return runs(n.children ?? [], { ...look, ...(n.type === "strong" && { bold: true as const }), ...(n.type === "emphasis" && { italic: true as const }), ...(n.type === "delete" && { gone: true as const }) });
    });
  }
  const prose = (nodes: Md[]): Block[] =>
    nodes.map((n) => (n.type === "list" ? { items: n.children!.map((li) => prose(li.children!)), ...(n.ordered && { from: n.start ?? 1 }) } : { runs: runs(n.children ?? []) }));

  return (text: unknown) => prose((markdown.parse(text as string) as Md).children!);
};

type Call = { call: string };
type Steps = { last: boolean; onNext: Call; texts: string[]; now: number; prints?: Call[] };
const controls = ["Steps", "Choose", "Slider", "Button"];
const all = (nodes: Node[], type: string) => {
  const out: Node[] = [];
  walk(nodes, (n) => n.type === type && out.push(n));
  return out;
};
const props = <T>(n: Node) => n.props as unknown as T;
const find = (tree: Node[], id: number) => {
  let hit: Node | undefined;
  walk(tree, (n) => n.id === id && (hit = n));
  return hit!;
};

type Path = NonNullable<Question["path"]>;
/** Every step, each time the first of the right ones. */
function firstWay(path: Path) {
  const out: Path = [];
  for (let at = path[0]; at.right.length; at = path[at.to[0]]) out.push(at);
  return out;
}

class Stop extends Error {}

/** The few words of the printed version that are not the author's, in the language of the book. */
type Say = (chinese: string, english: string) => string;

/** The answer of a question that is answered by moving things. */
const inWords = ({ use, pieces = [], places = [], answer = [] }: Question, say: Say) =>
  use === "order" ? answer.map((x, i) => i + 1 + ". " + pieces[Number(x)])
  : use === "assemble" ? [answer.map((x) => pieces[Number(x)]).join(" ")]
  : use === "sort" ? places.map((name, i) => name + say("：", ": ") + pieces.filter((_, n) => answer[n] === String(i)).join(say("、", ", ")))
  : pieces.map((name, i) => name + " → " + (places[Number(answer[i] || NaN)] ?? say("没有", "none")));

export async function print(sdk: string, program: string, questions: Question[], set: Plans, language = "zh-CN") {
  const say: Say = (chinese, english) => (/^zh\b/.test(language) ? chinese : english);
  const told = writer(set.inline);
  const problems: Problem[] = [];
  const notices: string[] = [];
  /** A fresh copy of the lesson, after these events. */
  const open = async (events: object[], then: (tree: Node[], send: (event: object) => Promise<Node[]>) => Promise<Node[]>) => {
    const trial = new Trial();
    const send = async (event: object) => {
      const turn = await trial.send(event);
      if ("error" in turn) throw new Stop(turn.error);
      problems.push(...turn.problems);
      return turn.tree;
    };
    try {
      await send({ sdk, program });
      let tree = await send({ print: true });
      for (const e of events) tree = await send(e);
      return await then(tree, send);
    } finally {
      trial.close();
    }
  };
  // Goes to the end of every walk, or of the walks in one board.
  const finish = async (tree: Node[], send: (event: object) => Promise<Node[]>, board?: number) => {
    for (const { id } of all(board === undefined ? tree : [find(tree, board)], "Steps"))
      for (let i = 0; i < 200; i++) {
        const step = find(tree, id);
        if (!step || props<Steps>(step).last) break;
        tree = await send(props<Steps>(step).onNext);
      }
    return tree;
  };

  const strip = (nodes: Node[]): Paper[] =>
    nodes
      .filter((n) => !controls.includes(n.type))
      .map(({ type, props: given, children }) => {
        if (type === "Prose" || type === "Pitfall") return { type, props: { blocks: told(given.markdown) }, children: [] };
        if (type === "Formula") return { type, props: { tex: given.tex, plan: set.own[given.tex] }, children: [] };
        if (type === "Example") return { type, props: { question: told(given.question), steps: (given.steps as string[]).map(told), result: told(given.result) }, children: [] };
        if (type === "Notes") return { type, props: { items: (given.items as string[]).map(told) }, children: [] };
        // Paper shows the row as it stands.
        if (type === "Blocks") given = Object.fromEntries(Object.entries(given).filter(([name]) => !["steps", "about", "notes"].includes(name))) as typeof given;
        const { spots, onPress: _, ...rest } = given as { spots?: { lit: string[] }; onPress?: unknown };
        return { type, props: { ...rest, ...(spots && { lit: spots.lit }) }, children: strip(children) };
      });
  const figure = (board: Node, step?: number): Figure => {
    const said: string[] = [];
    walk(board.children, (n) => {
      if (n.type === "Choose") said.push(props<{ labels: string[]; value: number }>(n).labels[props<{ value: number }>(n).value]);
      if (n.type === "Slider") said.push(props<{ label: string }>(n).label + "：" + (props<{ text?: string }>(n).text ?? String(props<{ value: number }>(n).value)));
    });
    return { caption: said.join("，"), ...(step !== undefined && { step }), steps: all([board], "Steps").flatMap((s) => props<Steps>(s).texts), children: strip(board.children) };
  };
  const board = async (node: Node, before: object[]): Promise<Paper> => {
    const ways = props<{ prints?: Call[] }>(node).prints;
    const figures: Figure[] = [];
    for (const way of ways ?? [undefined]) {
      const events = way ? [...before, way] : before;
      const first = await open(events, async (tree) => tree);
      const steps = all([find(first, node.id)], "Steps").find((s) => props<Steps>(s).prints);
      if (!steps) {
        const tree = await open(events, (t, send) => finish(t, send, node.id));
        figures.push(figure(find(tree, node.id)));
        continue;
      }
      for (const go of props<Steps>(steps).prints!) {
        const tree = await open([...events, go], async (t) => t);
        figures.push(figure(find(tree, node.id), props<Steps>(find(tree, steps.id)).now + 1));
      }
    }
    // Under one picture the list says it all; the same list is not printed twice.
    const same = figures.every((f) => JSON.stringify(f.steps) === JSON.stringify(figures[0].steps));
    const { name, label } = props<{ name: string; label?: string }>(node);
    const own = all([node], "Steps").length ? [] : all([node], "Part").filter((n) => props<{ onPress?: Call }>(n).onPress);
    if ([...own, ...["Choose", "Slider", "Button"].flatMap((type) => all([node], type))].length && !ways) notices.push("<Board name=\"" + name + "\"> 能操作，但没有写 handout，打印版只有开始时的样子");
    return { type: "Board", props: { label, steps: same ? figures[0].steps : [], figures: same ? figures.map((f) => ({ ...f, steps: [] })) : figures }, children: [] };
  };

  let number = 0;
  const later = new Map<string, Paper[]>();
  const draw = async (nodes: Node[], before: object[]): Promise<Paper[]> => {
    const out: Paper[] = [];
    for (const n of nodes) {
      if (n.type === "Show") {
        if (props<{ open: boolean }>(n).open) out.push(...(await draw(n.children, before)));
      } else if (n.type === "Board") out.push(await board(n, before));
      else if (n.type === "Question") out.push(ask(n, questions.find((q) => q.name === props<{ name: string }>(n).name)!, ++number));
      else out.push(...strip([n]));
    }
    return out;
  };

  try {
    const base = await open([], (tree, send) => finish(tree, send));
    const shut = new Set(all(base, "Show").filter((n) => !props<{ open: boolean }>(n).open).map((n) => n.id));
    const nodes = await draw(base, []);
    // What only an answer opens is printed with the answers. A question that
    // stands there is left out: on paper nobody can be made to wait for it.
    const seen = new Set<number>();
    for (const names of [...questions.map((q) => [q.name]), questions.map((q) => q.name)]) {
      if (!shut.size || seen.size === shut.size) break;
      const solved = [{ results: Object.fromEntries(names.map((n) => [n, true])) }];
      const tree = await open(solved, (t, send) => finish(t, send));
      const told: Paper[] = [];
      const seek = async (list: Node[]) => {
        for (const n of list)
          if (n.type === "Show" && shut.has(n.id) && !seen.has(n.id) && props<{ open: boolean }>(n).open) {
            walk([n], (x) => x.type === "Show" && seen.add(x.id));
            told.push(...(await draw(n.children, solved)));
          } else if (n.type === "Show") await seek(n.children);
      };
      await seek(tree);
      const at = names.at(-1)!;
      later.set(at, [...(later.get(at) ?? []), ...told]);
    }
    for (const n of [...nodes, ...[...later.values()].flat()]) if (n.type === "Question") n.props.after = later.get(n.props.name as string) ?? [];
    // A walk is printed as it begins, and gone to its end with the answers.
    for (const { name, path } of questions)
      if (path)
        await open([{ moves: { [name]: firstWay(path).map((s) => s.right[0]) } }], async (tree) => {
          const gone = all(tree, "Question").find((n) => props<{ name: string }>(n).name === name);
          const asked = nodes.find((n) => n.type === "Question" && n.props.name === name);
          if (gone && asked) (asked.props.after as Paper[]).unshift(...strip(gone.children));
          return tree;
        });
    if (shut.size > seen.size) notices.push("有 " + (shut.size - seen.size) + " 段 <Show> 在打印版里不会出现，需要的话写进 <Handout>");
    return { nodes, problems, notices };
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return { nodes: [], problems, notices, error: error.message };
  }

  function ask(node: Node, q: Question, n: number): Paper {
    const content = node.children.find((c) => contents.includes(c.type));
    const p = (content?.props ?? {}) as unknown as { lines: { id: string; text: string }[]; items: { id: string; text: string }[]; columns: { id: string; name: string }[]; rows: { id: string; cells: string[] }[]; wide: { nodes: { id: string; text: string }[] }; parts: { id: string; name: string }[] };
    const called = (id: string) => {
      if (q.options) return q.options.find((o) => o.id === id)!.text;
      if (content?.type === "Code") return say("第 ", "Line ") + (p.lines.findIndex((l) => l.id === id) + 1) + say(" 行 ", ": ") + p.lines.find((l) => l.id === id)!.text.trim();
      if (content?.type === "Sequence") return say("第 " + id + " 次的 ", "Item " + id + ": ") + p.items.find((i) => i.id === id)!.text;
      if (content?.type === "Blocks") return (p.items.find((i) => i.id === id) as unknown as { name: string }).name;
      if (content?.type === "Table") {
        const [row, column] = id.split("-");
        const cells = p.rows.find((r) => r.id === row)!.cells;
        return cells[0] + " · " + p.columns.find((c) => c.id === column)!.name + say("，", ", ") + cells[Number(column) - 1];
      }
      if (content?.type === "Diagram") return p.wide.nodes.find((x) => x.id === id)!.text;
      if (content?.type === "Drawing") return p.parts.find((x) => x.id === id)!.name;
      if (content?.type === "Chart") return partsOf(content).find((x) => x.id === id)!.text;
      return madeParts(node).find((x) => x.id === id)?.text ?? id;
    };
    const { name, use, label, among, answer, blanks, right, notes, options, path, pieces, places, heads, one, lead } = q;
    return {
      type: "Question",
      props: {
        name,
        n,
        use,
        label,
        among: among ?? [],
        options: (options ?? []).map((o) => o.text),
        ...(pieces && { pieces, places: places ?? [], heads: heads ?? [], one: !!one, lead: lead ?? "", taken: answer!.filter(Boolean).length }),
        answers: path ? firstWay(path).map((s, i) => i + 1 + ". " + s.name) : pieces ? inWords(q, say) : use === "write" ? [say("参考说法", "Sample answer")] : blanks ? blanks.map((b) => b.answer) : (use === "reveal" ? (among ?? []) : (answer ?? [])).map(called),
        right: right ?? "",
        notes: Object.entries(notes ?? {}).map(([part, text]) => ({ part: use === "fill" ? part : called(part), text })),
        after: [],
      },
      children: strip(node.children),
    };
  }
}
