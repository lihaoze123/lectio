// The parts a piece of content offers, read from what it draws.
export type Node = { id: number; type: string; props: Record<string, never>; children: Node[] };
type Row = { id: string; cells: string[] };
type Named = { id: string; text: string };

export const contents = ["Code", "Table", "Sequence", "Diagram", "Drawing"];
export function partsOf(node: Node): { id: string; text: string }[] {
  const p = node.props as Record<string, never> & { lines: Named[]; items: Named[]; rows: Row[]; parts: { id: string }[]; labels: { part?: string; text: string }[]; wide: { nodes: Named[] } };
  if (node.type === "Code") return p.lines;
  if (node.type === "Sequence") return p.items;
  if (node.type === "Table") return p.rows.flatMap((r) => r.cells.map((text, i) => ({ id: r.id + "-" + (i + 1), text })));
  if (node.type === "Diagram") return p.wide.nodes;
  if (node.type === "Drawing") return p.parts.map(({ id }) => ({ id, text: p.labels.filter((l) => l.part === id).map((l) => l.text).join(" ") }));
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
// Arrows can be lit, but only boxes can be answered with.
export const arrowsOf = (node: Node) => (node.type === "Diagram" ? (node.props as unknown as { wide: { edges: Named[] } }).wide.edges.map((e) => e.id) : []);
