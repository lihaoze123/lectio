// The parts a piece of content offers, read from what it draws.
export type Node = { id: number; type: string; props: Record<string, never>; children: Node[] };
type Row = { id: string; cells: string[] };
type Named = { id: string; text: string };

export const contents = ["Code", "Table", "Sequence", "Blocks", "Diagram", "Drawing", "Chart"];
export function partsOf(node: Node): { id: string; text: string }[] {
  const p = node.props as Record<string, never> & { lines: Named[]; items: Named[]; rows: Row[]; parts: { id: string }[]; labels: { part?: string; text: string }[]; wide: { nodes: Named[] } };
  if (node.type === "Code") return p.lines;
  if (node.type === "Sequence") return p.items;
  // Those that come and go are for looking at.
  if (node.type === "Blocks") return (p as { slotted?: boolean }).slotted ? [] : p.items;
  if (node.type === "Table") return p.rows.flatMap((r) => r.cells.map((text, i) => ({ id: r.id + "-" + (i + 1), text })));
  if (node.type === "Diagram") return p.wide.nodes;
  if (node.type === "Drawing") return p.parts.map(({ id }) => ({ id, text: p.labels.filter((l) => l.part === id).map((l) => l.text).join(" ") }));
  if (node.type === "Chart") {
    const { rows, series } = p as unknown as { rows: Row[]; series: string[] };
    return rows.flatMap((r) => series.map((name, i) => ({ id: series.length > 1 ? name + "-" + r.id : r.id, text: (series.length > 1 ? name + "，" : "") + r.id + "，" + r.cells[i + 1] })));
  }
  return [];
}
export function walk(nodes: readonly Node[], see: (node: Node) => void) {
  for (const node of nodes) {
    see(node);
    walk(node.children, see);
  }
}
// Parts an author made stand anywhere inside the board, all in one row of names.
export function madeParts(node: Node) {
  const out: { id: string; text: string }[] = [];
  walk(node.children, (n) => n.type === "Part" && out.push({ id: n.props.part, text: n.props.name }));
  return out;
}
// Arrows can be lit, but only boxes can be answered with. In a chart of many lines so can all that stands over one name.
export const arrowsOf = (node: Node): string[] => (node.type === "Chart" && (node.props as unknown as { series: string[] }).series.length > 1 ? (node.props as unknown as { rows: Row[] }).rows.map((r) => r.id) : node.type === "Diagram" ? (node.props as unknown as { wide: { edges: Named[] } }).wide.edges.map((e) => e.id) : []);
