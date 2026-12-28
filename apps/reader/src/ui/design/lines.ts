// Where a line of Chinese may not end. Lines are filled before they break, as
// the W3C Requirements for Chinese Text Layout ask. What the platform's own
// line breaking leaves out is said with ties: `Paragraph` draws one as an empty
// view between word joiners, which the engine leaves out of copies and of what
// screen readers read. Joiners written into the text would stay in both.
//
// With both edges even, Pango widens only the spaces of a line that has any, and
// every gap alike in a line without. So the spaces beside Chinese are drawn as
// views of a quarter of a character. A copy gives them back as spaces.
import type { TextViewBlock, TextViewInline } from "nsh/base";

export const tie = "tie";
export const space = "space";
export const knot: TextViewInline = { type: "custom", name: tie };
const han = /\p{Script=Han}/u;
const point = /[\p{P}\s]/u;
const western = /[\p{Script=Latin}\d.,:;!?()'"/%+=<>-]/u;

/** The parts of a sentence that stands alone. A line may not end between two of them. */
export function parts(text: string): string[] {
  return ending(tied(text, false)).flatMap((node) => (node.type === "text" ? [node.text] : []));
}

/** A paragraph does not end in a line of one character. `even` says that both edges are. */
export function lines(blocks: readonly TextViewBlock[], even = false): TextViewBlock[] {
  return blocks.map((block): TextViewBlock => {
    if (block.type === "paragraph") return { ...block, content: ending(joined(block.content, even)) };
    if (block.type === "list") return { ...block, items: block.items.map((item) => ({ ...item, children: lines(item.children, even) })) };
    return block;
  });
}

/** A formula folds only before = and +. One with a long piece leaves too much to share out in the line before it. */
export function stiff(blocks: readonly TextViewBlock[]): boolean {
  const long = (node: TextViewInline): boolean =>
    node.type === "math"
      ? node.tex.replace(/\\[a-z]+/gi, "x").split(/[=+-]/).some((piece) => piece.replace(/[\s{}\\]/g, "").length > 6)
      : "content" in node && !!node.content && node.content.some(long);
  return blocks.some((block) =>
    block.type === "paragraph" ? block.content.some(long) : block.type === "list" && block.items.some((item) => stiff(item.children)),
  );
}

// A number stays with its unit: 4 页, 第 3 页, 12 位.
function tied(text: string, even: boolean, counted = false): TextViewInline[] {
  const out: TextViewInline[] = [];
  let from = 0;
  const upTo = (to: number) => to > from && out.push({ type: "text", text: text.slice(from, to) });
  for (const { index } of text.matchAll(/ /g)) {
    const [before, after] = [text[index - 1] ?? "", text[index + 1] ?? ""];
    const count = (/\d/.test(before) || (counted && !index)) && /\p{L}/u.test(after);
    const unit = count || (before === "第" && /\d/.test(after));
    // Between two western words it stays a space.
    if (even && (count || !western.test(before) || !western.test(after))) {
      upTo(index);
      out.push({ type: "custom", name: space, attributes: unit ? { tied: "" } : {} });
      from = index + 1;
    } else if (unit) {
      upTo(index + 1);
      out.push(knot);
      from = index + 1;
    }
  }
  upTo(text.length);
  return out.length ? out : [{ type: "text", text }];
}
function joined(content: TextViewInline[], even: boolean): TextViewInline[] {
  return content.flatMap((node, i): TextViewInline[] => {
    if (node.type === "text") return tied(node.text, even, content[i - 1]?.type === "math");
    return ["content" in node && node.content ? ({ ...node, content: joined(node.content, even) } as TextViewInline) : node];
  });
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
