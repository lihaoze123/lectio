import { Text, View, computed, context, fontScale, windowSize, openUrl, type JSX } from "nsh";
import { TextView, type TextViewCustomNode, type TextViewDocument } from "nsh/base";
import { lines, parts, space, stiff, tie } from "./lines";
import { type Ink, ink, pilot, t, type } from "./theme";

// A short heading can offer phrase boundaries. Keep a single accessible
// heading and let the native layout decide how many phrases fit per line.
type Title = string | readonly string[];

function TitleLine(props: { title: Title; id?: string; level: "title" | "heading" }) {
  const style = () => ({ ...type()[props.level], color: ink("title") });
  if (typeof props.title === "string") {
    return (
      <Text role="header" testID={props.id} style={style()}>
        {props.title}
      </Text>
    );
  }
  const parts = props.title;
  return (
    <View
      class="flex-row flex-wrap"
      role="header"
      accessible
      accessibilityLabel={parts.join("")}
      testID={props.id}
    >
      {parts.map((part) => (
        <Text accessible={false} style={{ ...style(), maxWidth: "100%" }}>
          {part}
        </Text>
      ))}
    </View>
  );
}

export function Heading(props: { title: Title; label?: string; id?: string }) {
  return (
    <View style={{ gap: t.gap.inline }}>
      <If when={props.label}>
        <Text style={{ ...t.type.control, color: ink("secondary") }}>{props.label}</Text>
      </If>
      <TitleLine title={props.title} id={props.id} level="title" />
    </View>
  );
}
export function Section(props: { title: Title; children: JSX.Element; id?: string }) {
  return (
    <View testID={props.id} style={{ gap: t.gap.intro }}>
      <TitleLine title={props.title} level="heading" />
      {props.children}
    </View>
  );
}

// Short paired clauses share one baseline when there is room. Each clause
// can still wrap internally under text scaling.
export function Phrases(props: { parts: readonly string[]; id?: string; follow?: (link: string) => void }) {
  return (
    <View testID={props.id} class="flex-row flex-wrap" selectable>
      {props.parts.map((part) => (
        <View style={{ maxWidth: "100%" }}>
          <Paragraph markdown={part} follow={props.follow} />
        </View>
      ))}
    </View>
  );
}
export function Note(props: { children: JSX.Element }) {
  return <Text style={{ ...t.type.nav, color: ink("secondary") }}>{props.children}</Text>;
}
const Tie = () => <Text>{"\u2060"}<View style={{ width: 0, height: 0 }} />{"\u2060"}</Text>;
const Space = (props: { tied: boolean }) => (
  <Text>{"\u2060"}<View copyText=" " style={{ width: (type().body.fontSize * fontScale()) / 4, height: 0 }} />{props.tied ? "\u2060" : ""}</Text>
);
// In a short line a word that did not fit leaves too much to share out.
/** The language what one reads is written in. Without hyphens a line of long words is left uneven. */
export const Written = context("zh-CN");
const square = (language: string) => /^(zh|ja)\b/.test(language);
const roomy = () => Math.min(t.reader.measure, windowSize().width) / (type().body.fontSize * fontScale()) >= 30;
/** A sentence that stands alone, such as a question, broken into lines like a paragraph. For use in a `Text`. */
export const sentence = (text: string) => parts(text).map((part, i) => (i ? <Text><Tie />{part}</Text> : <Text>{part}</Text>));
/** Draws a formula in running text at the size of the words around it. */
export const Formulas = context<((tex: string, color: Ink) => JSX.Element) | undefined>(undefined);
export function Paragraph(props: {
  prose?: boolean;
  markdown?: string;
  document?: TextViewDocument;
  custom?: (node: TextViewCustomNode) => JSX.Element;
  follow?: (link: string) => void;
  /** Links to the web open in the browser. Left out, they do nothing. */
  outside?: boolean;
  /** Stands in a narrow place, where only the left edge is even. */
  narrow?: boolean;
  /** Words that stand out as a whole. */
  color?: Ink;
  medium?: boolean;
  id?: string;
}) {
  const formula = Formulas();
  const blocks = computed(() =>
    props.prose && pilot() ? (props.document ?? TextView.parse(props.markdown ?? "", { html: false, math: true })).blocks : undefined,
  );
  const language = Written();
  const even = () => square(language) && !props.narrow && roomy() && !!blocks() && !stiff(blocks()!);
  const document = computed(() => (blocks() ? { blocks: lines(blocks()!, even()) } : props.document));
  return (
    <TextView
      testID={props.id}
      selectable
      classes={{ paragraph: props.prose && !pilot() ? "text-pretty" : undefined }}
      markdown={document() ? undefined : props.markdown}
      document={document()}
      renderCustom={(node) => (node.name === tie ? <Tie /> : node.name === space ? <Space tied={"tied" in (node.attributes ?? {})} /> : props.custom?.(node))}
      renderMath={formula && ((math) => formula(math.tex, props.color ?? "body"))}
      options={{ html: false, math: true }}
      onLinkPress={(e) => {
        if (e.url.startsWith("#")) props.follow?.(e.url);
        else if (props.outside && /^https?:\/\//.test(e.url)) void openUrl(e.url);
      }}
      styles={{
        paragraph: { ...type().body, ...(even() ? { textAlign: "justify" as const } : {}), ...(props.medium ? { fontWeight: t.weight.medium } : {}), color: ink(props.color ?? "body") },
        // Left alone, it is 13 points whatever stands around it.
        code: { fontSize: type().body.fontSize * 0.92 },
        strong: { color: ink("title"), fontWeight: pilot() ? t.pilot.weight.heading : t.weight.strong },
        ...(pilot() ? { listMarker: { ...type().body, fontVariant: "tabular-nums" as const, color: ink("secondary") } } : {}),
        link: {
          color: ink("onSelected"),
          fontWeight: pilot() ? t.weight.regular : t.weight.medium,
          textDecorationLine: "underline",
          textUnderlineOffset: t.space[4],
        },
      }}
    />
  );
}

// A single native glyph surface taller than the compositor's texture
// limit can leave stale pixels under a different hit target on page jumps.
// Keep one semantic control and split only its text, preserving code points.
export function textRuns(text: string): string[] {
  if (text.length < 256) return [text];
  const chars = Array.from(text);
  const runs: string[] = [];
  let first = 0;
  let boundary = 0;
  let lines = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === "\n") lines++;
    if (/[\s。？！.，；：、）】！？”]/.test(ch)) boundary = i + 1;
    if (i + 1 - first < 384 && lines < 48) continue;
    let end = boundary - first >= 288 || lines >= 48 ? boundary : i + 1;
    // Do not break a surrogate pair, a combining mark or a joined emoji.
    while (
      end < chars.length &&
      (chars[end - 1] === "\u200d" ||
        /[\u0300-\u036f\u200d\ufe00-\ufe0f]/.test(chars[end]) ||
        ((chars[end].codePointAt(0) ?? 0) >= 0x1f3fb && (chars[end].codePointAt(0) ?? 0) <= 0x1f3ff))
    )
      end++;
    runs.push(chars.slice(first, end).join(""));
    first = end;
    i = end - 1;
    lines = 0;
    boundary = first;
  }
  if (first < chars.length) runs.push(chars.slice(first).join(""));
  return runs;
}

export function FlowText(props: { text: string; color: Ink; compact?: boolean; medium?: boolean }) {
  return (
    <View style={{ flexShrink: 1 }}>
      <Each of={textRuns(props.text)}>
        {(piece, index) => (
          <Text
            style={{
              ...(props.compact ? t.type.compact.body : type().body),
              color: ink(props.color),
              fontWeight: props.medium ? t.weight.medium : t.weight.regular,
            }}
          >
            {index() ? piece().replace(/^\n/, "") : piece()}
          </Text>
        )}
      </Each>
    </View>
  );
}

// Metadata and explanations are plain text even when they resemble Markdown.
export function Body(props: { children: JSX.Element }) {
  return (
    <View selectable>
      <If
        when={typeof props.children === "string" && props.children.length >= 256}
        else={<Text style={{ ...type().body, color: ink("body") }}>{props.children}</Text>}
      >
        <FlowText text={props.children as string} color="body" />
      </If>
    </View>
  );
}
