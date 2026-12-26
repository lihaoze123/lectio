import { View, Text, signal, windowSize, type ViewRef } from "nsh";
import { TextView, Tooltip, Button, type TextViewInline } from "nsh/base";
import { ink, ring, t, type } from "../ui/design/theme";
import { Quantity } from "./quantity";
import { Paragraph } from "../ui/design/type";

// Keep ordinary arithmetic as shaped, selectable type. It can wrap at
// operators, and scales with text instead of zooming a rasterised equation.
export function arithmetic(tex: string): string | undefined {
  const plain = tex
    .replace(/\\times(?![a-zA-Z])/g, "×")
    .replace(/\\div(?![a-zA-Z])/g, "÷")
    .replace(/\\cdot(?![a-zA-Z])/g, "·");
  if (!/^[0-9+\-×·÷=().,<>/\s]+$/.test(plain)) return;
  return plain
    .replace(/-/g, "−")
    .replace(/\s*([+×·÷=<>])\s*/g, " $1\u00a0")
    .trim();
}

// The TeX atlas in NSH 0.11 has no CJK glyphs. Never let a missing
// glyph turn a quantity into a plausible but different equation.
function needsSystemFont(tex: string) {
  return /[^\x00-\x7f\u0370-\u03ff\u2000-\u22ff×÷±°]/u.test(tex);
}
export function linearMath(tex: string) {
  const plain = arithmetic(tex);
  if (plain || !needsSystemFont(tex)) return plain;
  const literal = tex
    .replace(/\\(?:text|mathrm|operatorname)\{([^{}\\]*)\}/g, "$1")
    .replace(/\\(?:quad(?![A-Za-z])|[,; ])/g, "\u00a0")
    .replace(/\\times(?![A-Za-z])/g, "×")
    .replace(/\\div(?![A-Za-z])/g, "÷")
    .replace(/\\cdot(?![A-Za-z])/g, "·");
  // A simple literal ratio also has a lossless, spoken form.
  const ratio = /^([\u3400-\u9fff]+)\s*=\s*\\frac\{([\u3400-\u9fff]+)\}\{([\u3400-\u9fff]+)\}$/.exec(literal);
  if (ratio) return ratio[1] + " = " + ratio[2] + " ÷ " + ratio[3];
  if (!/[\\{}^_]/.test(literal)) return literal;
  // A ratio with literal Chinese terms inside the fraction cannot be
  // broken into top-level TeX runs. Make grouping explicit on both sides.
  const words =
    /^([\u3400-\u9fff0-9]+\s*=\s*)?\\frac\{([\u3400-\u9fff0-9]+(?:\s*[+×−-]\s*[\u3400-\u9fff0-9]+)*)\}\{([\u3400-\u9fff0-9]+(?:\s*[+×−-]\s*[\u3400-\u9fff0-9]+)*)\}$/.exec(
      literal,
    );
  if (words && /[\u3400-\u9fff]/.test(words[2] + words[3])) {
    const group = (x: string) => (!/^(?:[\u3400-\u9fff]+|\d+)$/.test(x) ? "(" + x + ")" : x);
    return (words[1] ?? "") + group(words[2]) + " ÷ " + group(words[3]);
  }
}

// NSH uses a dedicated glyph atlas for TeX. Only split *top-level* literal
// labels from complete math runs. Groups, scripts and command arguments must
// never migrate across a boundary when the text wraps.
export function mixedFormula(tex: string): TextViewInline[] | undefined {
  if (!needsSystemFont(tex)) return;
  const result: TextViewInline[] = [];
  let cursor = 0;
  function math(end: number, final = false) {
    const run = tex.slice(cursor, end).trim();
    if (!run) return true;
    if (needsSystemFont(run) || /\\(?:left|right|begin|end)\b/.test(run)) return false;
    let depth = 0;
    for (const c of run) {
      if (c === "{") depth++;
      if (c === "}" && --depth < 0) return false;
    }
    if (depth || /[\^_\\]$/.test(run) || (cursor > 0 && /^[\^_]/.test(run))) return false;
    if (
      !final &&
      /\\(?:sqrt|frac|overline|hat|vec|bar|mathbf|mathrm|sum|prod|int)\b(?:\{[^{}]*\})?$/.test(run)
    )
      return false;
    result.push({ type: "math", tex: run });
    return true;
  }
  const token = /\\(?:text|mathrm|operatorname)\{([^{}\\]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(tex))) {
    if (!needsSystemFont(match[1])) continue;
    if (!math(match.index)) return;
    result.push({ type: "text", text: match[1] });
    cursor = token.lastIndex;
  }
  if (!cursor || !math(tex.length, true)) return;
  return result;
}

// Preserve tab stops visually. Copy uses the original source bytes.
export function codeLines(source: string) {
  if (!source.includes("\t")) return source;
  return source
    .split("\n")
    .map((line) => {
      let column = 0,
        result = "";
      for (const ch of line) {
        if (ch === "\t") {
          const count = 4 - (column % 4);
          result += " ".repeat(count);
          column += count;
        } else {
          result += ch;
          column += /[\u3000-\u9fff\uff01-\uff60]/u.test(ch) ? 2 : 1;
        }
      }
      return result;
    })
    .join("\n");
}

export function DisplayMath(props: { tex: string; id: string }) {
  const plain = arithmetic(props.tex);
  if (plain)
    return (
      <View selectable>
        <Text
          style={{ ...type().body, fontVariant: "tabular-nums", color: ink("title"), textAlign: "center" }}
        >
          {plain}
        </Text>
      </View>
    );
  return <Quantity tex={props.tex} id={props.id} />;
}

type Link = Extract<TextViewInline, { type: "link" }>;
function formulaInline(tex: string, id: string): TextViewInline {
  const plain = arithmetic(tex);
  return plain
    ? { type: "text", text: plain }
    : { type: "custom", name: "quantity", data: tex, attributes: { id } };
}

function InlineLink(props: {
  link: Link;
  id: string;
  follow: (id: string, origin?: string) => void;
  active?: (link: string) => boolean;
  ready?: (id: string, node: ViewRef) => void;
}) {
  let anchor: ViewRef | undefined;
  const link = props.link;
  const name = link.content.map((c) => (c.type === "text" ? c.text : "")).join("");
  const source = link.url.startsWith("#cite:");
  const hint = source ? "查看出处" : link.url.indexOf(":") > 0 ? "在推演中查看" : "查阅知识点";
  return (
    <View
      copyText={name}
      style={{ maxWidth: Math.min(t.reader.measure, windowSize().width - 2 * t.reader.compactInset) }}
    >
      <Button
        testID={props.id}
        ref={(node) => {
          anchor = node;
          props.ready?.(props.id, node);
        }}
        role="link"
        style={{ backgroundColor: props.active?.(link.url) ? ink("selected") : undefined }}
        accessibilityLabel={(props.active?.(link.url) ? "当前推演" : hint) + "，" + name}
        tooltip={
          <Tooltip class="bg-foreground rounded-lg px-3 py-2">
            <Text style={{ ...t.type.caption, color: ink("canvas") }}>{hint}</Text>
          </Tooltip>
        }
        focusVisibleStyle={{ boxShadow: ring() }}
        hoverStyle={{ backgroundColor: ink("hover") }}
        onPress={() => {
          // A pointer click may otherwise leave the keyboard cursor on an
          // older, offscreen link. The sheet restores the opener on dismiss.
          anchor?.focus();
          props.follow(link.url, props.id);
        }}
      >
        {/* The inline attachment already contributes its copyText once. */}
        <Text
          class="select-none"
          style={{
            ...type().body,
            color: ink("onSelected"),
            fontWeight: t.weight.medium,
            textDecorationLine: "underline",
            textDecorationStyle: source ? "dotted" : "solid",
            textUnderlineOffset: t.space[4],
          }}
        >
          {name}
        </Text>
      </Button>
    </View>
  );
}
export function Prose(props: {
  id: string;
  markdown: string;
  follow: (link: string, origin?: string) => void;
  active?: (link: string) => boolean;
  ready?: (id: string, node: ViewRef) => void;
}) {
  const data = TextView.parse(props.markdown, { html: false, math: true });
  const first = data.blocks[0];
  if (first?.type !== "paragraph" || data.blocks.length !== 1)
    return <Paragraph prose id={props.id} markdown={props.markdown} follow={props.follow} />;
  const available = signal<number>(t.reader.measure);
  const measure = first.content.some((c) => c.type === "math");
  const input = first.content.map((v, i): TextViewInline =>
    v.type === "math"
      ? formulaInline(v.tex, props.id + "-math-" + i)
      : v.type === "link" && v.url.startsWith("#")
        ? {
            type: "custom",
            name: "term",
            content: v.content,
            data: v,
            attributes: { id: props.id + "-link-" + i },
          }
        : v,
  );
  return (
    <View
      testID={props.id}
      onLayout={measure ? (e) => available.set(e.bounds.size.width) : undefined}
      style={{ gap: t.gap.inline }}
    >
      <Paragraph
        prose
        document={{ blocks: [{ type: "paragraph", content: input }] }}
        custom={(node) =>
          node.name === "quantity" ? (
            <Quantity tex={node.data as string} id={node.attributes!.id} inlineWidth={available()} />
          ) : (
            <InlineLink
              active={props.active}
              ready={props.ready}
              id={node.attributes!.id}
              link={node.data as Link}
              follow={props.follow}
            />
          )
        }
        follow={props.follow}
      />
    </View>
  );
}
