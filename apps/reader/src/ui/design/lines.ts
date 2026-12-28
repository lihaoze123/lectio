// Where a line of Chinese may not end. Lines are filled before they break, as
// the W3C Requirements for Chinese Text Layout ask. What the platform's own
// line breaking leaves out is said with ties: `Paragraph` draws one as an empty
// view between word joiners, which the engine leaves out of copies and of what
// screen readers read. Joiners written into the text would stay in both.
import type { TextViewBlock, TextViewInline } from "nsh/base";

export const tie = "tie";
export const knot: TextViewInline = { type: "custom", name: tie };
const han = /\p{Script=Han}/u;
const point = /[\p{P}\s]/u;
// A number stays with its unit: 4 页, 第 3 页, 12 位.
const unit = /(?<=第 )(?=\d)|(?<=\d )(?=\p{Script=Han})/u;

/** The parts of a sentence that stands alone. A line may not end between two of them. */
export function parts(text: string): string[] {
  return ending(tied(text)).flatMap((node) => (node.type === "text" ? [node.text] : []));
}

/** A paragraph does not end in a line of one character. */
export function lines(blocks: readonly TextViewBlock[]): TextViewBlock[] {
  return blocks.map((block): TextViewBlock => {
    if (block.type === "paragraph") return { ...block, content: ending(block.content.flatMap(joined)) };
    if (block.type === "list") return { ...block, items: block.items.map((item) => ({ ...item, children: lines(item.children) })) };
    return block;
  });
}

function tied(text: string): TextViewInline[] {
  return text.split(unit).flatMap((part, i): TextViewInline[] => (i ? [knot, { type: "text", text: part }] : [{ type: "text", text: part }]));
}
function joined(node: TextViewInline): TextViewInline[] {
  if (node.type === "text") return tied(node.text);
  return ["content" in node && node.content ? ({ ...node, content: node.content.flatMap(joined) } as TextViewInline) : node];
}
// From the end, past the marks and the number of a note, to the last character.
function ending(content: TextViewInline[]): TextViewInline[] {
  for (let i = content.length - 1; i >= 0; i--) {
    const node = content[i];
    if (node.type === "custom") continue;
    if ("content" in node && node.content) return content.with(i, { ...node, content: ending(node.content) } as TextViewInline);
    if (node.type !== "text") return content;
    const all = Array.from(node.text);
    const last = all.findLastIndex((c) => !point.test(c));
    if (last < 0) continue;
    if (last === 0 || !han.test(all[last]) || !han.test(all[last - 1])) return content;
    const cut = (from: number, to?: number): TextViewInline => ({ type: "text", text: all.slice(from, to).join("") });
    return content.toSpliced(i, 1, cut(0, last), knot, cut(last));
  }
  return content;
}
