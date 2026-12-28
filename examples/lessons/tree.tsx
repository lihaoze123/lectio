import { Drawing } from "lectio";

// link 是从上面连到这个节点的那根线的名字。
export type Tree = { value: number; link: number; red?: boolean; left?: Tree; right?: Tree };
export const red = (value: number, left?: Tree, right?: Tree): Tree => ({ value, link: value, red: true, left, right });
export const black = (value: number, left?: Tree, right?: Tree): Tree => ({ value, link: value, left, right });

// 找到这个节点，换成改过的样子。
function change(tree: Tree, value: number, to: (at: Tree) => Tree): Tree {
  if (tree.value === value) return to(tree);
  const side = value < tree.value ? "left" : "right";
  return { ...tree, [side]: change(tree[side]!, value, to) };
}
export const add = (tree: Tree, value: number): Tree => {
  const side = value < tree.value ? "left" : "right";
  return { ...tree, [side]: tree[side] ? add(tree[side]!, value) : red(value) };
};
export const flip = (tree: Tree, ...values: number[]) => values.reduce((t, v) => change(t, v, (at) => ({ ...at, red: !at.red })), tree);
// 上来的节点接过原来通到上面的线，两个节点之间的线还是那一根。这样动起来，线头总搭在别的线上。
export const turnLeft = (tree: Tree, value: number) =>
  change(tree, value, (x) => ({ ...x.right!, link: x.link, left: { ...x, link: x.right!.link, right: x.right!.left } }));
export const turnRight = (tree: Tree, value: number) =>
  change(tree, value, (x) => ({ ...x.left!, link: x.link, right: { ...x, link: x.left!.link, left: x.left!.right } }));

const gap = 38;
const level = 68;
const radius = 20;

// 从小到大横着排，深一层就低一行。旋转不改变大小次序，所以节点只上下移动。
function place(tree: Tree | undefined, depth = 0, parent?: number): { value: number; link: number; red: boolean; depth: number; parent?: number }[] {
  if (!tree) return [];
  const { value, link, left, right } = tree;
  return [...place(left, depth + 1, value), { value, link, red: !!tree.red, depth, parent }, ...place(right, depth + 1, value)];
}

export function Picture({ id = "tree", tree, alt, rows, plain }: { id?: string; tree: Tree; alt: string; rows: number; plain?: boolean }) {
  const nodes = place(tree);
  const at = new Map(nodes.map((n, i) => [n.value, { x: 28 + i * gap, y: 28 + n.depth * level }]));
  const width = 8 * gap + 56;
  const shift = (width - (nodes.length - 1) * gap - 56) / 2;
  return (
    <Drawing id={id} alt={alt}>
      <svg viewBox={`0 0 ${width} ${56 + (rows - 1) * level}`}>
        <g transform={`translate(${shift} 0)`}>
          {nodes.filter((n) => n.parent !== undefined).map((n) => {
            const [from, to] = [at.get(n.parent!)!, at.get(n.value)!];
            return <line key={"line-" + n.link} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />;
          })}
          {nodes.map((n) => {
            const { x, y } = at.get(n.value)!;
            return (
              <g key={n.value} id={"n" + n.value}>
                <title>{plain ? `${n.value}` : `${n.red ? "红" : "黑"} ${n.value}`}</title>
                <circle cx={x} cy={y} r={radius} fill={plain ? undefined : n.red ? "red" : "black"} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central">{n.value}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </Drawing>
  );
}
