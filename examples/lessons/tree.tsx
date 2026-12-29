import { Drawing } from "lectio";

export type Node = { value: number; red?: boolean; left?: Node; right?: Node };
export const black = (value: number, left?: Node, right?: Node): Node => ({ value, left, right });
export const red = (value: number, left?: Node, right?: Node): Node => ({ value, red: true, left, right });

// 找到这个节点，换成改过的样子。
function change(tree: Node, value: number, to: (it: Node) => Node): Node {
  if (tree.value === value) return to(tree);
  const side = value < tree.value ? "left" : "right";
  return { ...tree, [side]: change(tree[side]!, value, to) };
}
export function add(tree: Node | undefined, value: number): Node {
  if (!tree) return red(value);
  const side = value < tree.value ? "left" : "right";
  return { ...tree, [side]: add(tree[side], value) };
}
export const flip = (tree: Node, ...values: number[]) =>
  values.reduce((t, value) => change(t, value, (it) => ({ ...it, red: !it.red })), tree);
export const turnLeft = (tree: Node, value: number) =>
  change(tree, value, (x) => ({ ...x.right!, left: { ...x, right: x.right!.left } }));
export const turnRight = (tree: Node, value: number) =>
  change(tree, value, (x) => ({ ...x.left!, right: { ...x, left: x.left!.right } }));

// 从小到大横着排，深一层就低一行。旋转不改变大小次序，所以节点只上下移动。
type Placed = Node & { depth: number; parent?: number };
const place = (tree?: Node, depth = 0, parent?: number): Placed[] =>
  tree ? [...place(tree.left, depth + 1, tree.value), { ...tree, depth, parent }, ...place(tree.right, depth + 1, tree.value)] : [];

const gap = 38;
const level = 68;
const [width, height] = [360, 5 * level - 12];

// plain 的树不分红黑。moved 已经改挂到 to 下面，树还没转。
export function Tree({ id = "tree", of, plain, moved, to }: { id?: string; of: Node; plain?: boolean; moved?: number; to?: number }) {
  const nodes = place(of);
  const left = (width - (nodes.length - 1) * gap) / 2;
  const rows = plain ? 3 : 5;
  return (
    <Drawing id={id} alt={`一棵二叉搜索树，根是 ${of.value}，从小到大是 ${nodes.map((n) => n.value).join("、")}`}>
      <svg viewBox={`0 0 ${width} ${height - (5 - rows) * level}`}>
        {nodes.map((n, i) => (
          <g key={n.value} id={`n${n.value}`} transform={`translate(${left + i * gap} ${28 + n.depth * level})`}>
            <title>{plain ? n.value : `${n.red ? "红" : "黑"} ${n.value}`}</title>
            <circle r={20} fill={plain ? undefined : n.red ? "red" : "black"} />
            <text textAnchor="middle" dominantBaseline="central">{n.value}</text>
          </g>
        ))}
        {nodes.map((n) => n.parent && <line key={n.value} from={`n${n.value === moved ? to : n.parent}`} to={`n${n.value}`} />)}
      </svg>
    </Drawing>
  );
}
