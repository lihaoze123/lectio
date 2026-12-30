// Text with what stands in it: links into the lesson, formulas, and the small
// numbers that say where something comes from.
import { Canvas, Path2D, Scroll, Text, View, computed, fontScale, signal, windowSize } from "nsh";
import { TextView, type TextViewInline } from "nsh/base";
import { Bubble } from "../../src/ui/design/floating";
import { Tap } from "../../src/ui/design/tap";
import { drawTerm, layoutSource, quantity } from "../../src/learning/notation";
import { knot } from "../../src/ui/design/lines";
import { Paragraph } from "../../src/ui/design/type";
import { depth, hit, ink, ring, t, type, type Ink } from "../../src/ui/design/theme";
import type { Plan } from "./manifest";
import { tr } from "../../src/ui/words";

const mark = /^#note=(\d+)$/;
/** `note` gives the words behind a number. */
export function Prose(props: { markdown: string; follow: (link: string) => void; note: (n: number) => string | undefined }) {
  const document = computed(() => {
    if (!props.markdown.includes("](#note=")) return undefined;
    const { blocks } = TextView.parse(props.markdown, { html: false, math: true });
    const seek = (all: TextViewInline[]): TextViewInline[] =>
      all.flatMap((x): TextViewInline | TextViewInline[] => {
        // The number never starts a line.
        if (x.type === "link" && mark.test(x.url)) return [knot, { type: "custom", name: "note", text: mark.exec(x.url)![1] }];
        return "content" in x && x.content ? ({ ...x, content: seek(x.content) } as TextViewInline) : x;
      });
    return { blocks: blocks.map((b) => (b.type === "paragraph" ? { ...b, content: seek(b.content) } : b)) };
  });
  return (
    <Paragraph
      prose
      markdown={document() ? undefined : props.markdown}
      document={document()}
      custom={(node) => <Cite n={Number(node.text)} note={props.note(Number(node.text))} />}
      follow={props.follow}
    />
  );
}

// The number stands above the line and takes a press well beyond its own size.
function Cite(props: { n: number; note?: string }) {
  const open = signal(false);
  const size = t.type.caption.fontSize;
  return (
    <View style={{ verticalAlign: type().body.fontSize * 0.36 }}>
    <Bubble
      open={open()}
      change={(to) => open.set(to)}
      margin={t.reader.compactInset}
      width={Math.min(t.window.short, windowSize().width - 2 * t.reader.compactInset)}
      padding={t.space[16]}
      trigger={
        <Tap
          id={"cite-" + props.n}
          popup
          label={tr("lesson.part.source", { n: props.n })}
          reach={(hit(t.space[24]) - size) / 2}
          corner={t.radius.small}
          style={{ paddingHorizontal: t.optical.limit }}
        >
          <Text style={{ ...t.type.caption, lineHeight: size, fontVariant: "tabular-nums", color: ink("onSelected") }}>{props.n}</Text>
        </Tap>
      }
    >
      <View testID="cite-note">
        <Paragraph prose outside narrow markdown={props.note ?? tr("lesson.part.noSource")} />
      </View>
    </Bubble>
    </View>
  );
}

/** One in running text. It stands on the line of the words and is as large as they are. */
export function InText(props: { tex: string; plan?: Plan; color: Ink }) {
  const { plan } = props;
  if (!plan) return <Text>{props.tex}</Text>;
  const paths = plan.paths.map((path) => new Path2D(path));
  const em = () => type().body.fontSize * fontScale();
  // Slanted letters reach past their own width.
  const pad = t.optical.limit;
  // A line may end between two terms, as on paper. The first speaks for all.
  return (
    <Text>
      {plan.terms.map((term, i) => (
        <View
          copyText={i ? undefined : "$" + props.tex + "$"}
          role={i ? undefined : "text"}
          accessible={!i}
          accessibilityLabel={i ? undefined : (quantity(layoutSource(props.tex))?.speech ?? props.tex)}
          style={{ width: term.width * em(), height: (term.height + term.depth) * em(), verticalAlign: -term.depth * em() }}
        >
          <Canvas
            accessible={false}
            style={{ position: "absolute", left: -pad, top: -pad, right: -pad, bottom: -pad, pointerEvents: "none" }}
            draw={(c) => {
              c.fillStyle = c.strokeStyle = ink(props.color);
              drawTerm(c, paths, term, pad, pad, em());
            }}
          />
        </View>
      ))}
    </Text>
  );
}

// A formula folds before = and +, never inside a term and never by shrinking.
// Lines after the first start behind the left side, sign under sign.
const relations = "=≈≤≥≠∝";
function lines(plan: Plan, room: number) {
  const { terms } = plan;
  const first = terms.findIndex((term) => term.sign && relations.includes(term.sign));
  const left = first === 1 ? terms[0].width : 0;
  const loose = terms.every((term, i) => (i && first === 1 ? left : 0) + term.width <= room);
  const out = [{ x: 0, width: 0, height: 0, depth: 0, terms: [] as Plan["terms"][number][] }];
  terms.forEach((term, i) => {
    let line = out[out.length - 1];
    if (loose && i > first * Number(first === 1) && line.terms.length && line.x + line.width + term.width > room) out.push((line = { x: left, width: 0, height: 0, depth: 0, terms: [] }));
    line.width += term.width;
    line.height = Math.max(line.height, term.height);
    line.depth = Math.max(line.depth, term.depth);
    line.terms.push(term);
  });
  return { all: out, width: Math.max(...out.map((l) => l.x + l.width)) };
}
export function Formula(props: { id: string; tex: string; plan?: Plan }) {
  const available = signal<number>(t.reader.measure);
  const { plan } = props;
  if (!plan) return <Text style={{ ...type().body, color: ink("body") }}>{props.tex}</Text>;
  const paths = plan.paths.map((path) => new Path2D(path));
  const pad = t.optical.limit;
  const box = computed(() => {
    const em = type().body.fontSize * fontScale();
    const gap = t.gap.inline * fontScale();
    const { all, width } = lines(plan, (available() - 2 * pad) / em);
    const height = all.reduce((sum, l) => sum + (l.height + l.depth) * em + gap, -gap);
    return { em, gap, all, width: Math.ceil(width * em) + 2 * pad, height: Math.ceil(height) + 2 * pad };
  });
  const drawn = () => (
    <View selectable copyText={props.tex} role="text" accessible accessibilityLabel={quantity(layoutSource(props.tex))?.speech ?? props.tex}>
      <Canvas
        testID={props.id}
        accessible={false}
        style={{ width: box().width, height: box().height }}
        draw={(c) => {
          c.fillStyle = c.strokeStyle = ink("title");
          const { em, gap, all } = box();
          let y = pad;
          for (const line of all) {
            let x = pad + line.x * em;
            for (const term of line.terms) {
              drawTerm(c, paths, term, x, y + (line.height - term.height) * em, em);
              x += term.width * em;
            }
            y += (line.height + line.depth) * em + gap;
          }
        }}
      />
    </View>
  );
  return (
    <View onLayout={(e) => available.set(e.bounds.size.width)}>
      <If when={box().width > available()} else={<View class="items-center">{drawn()}</View>}>
        <Scroll horizontal focusable testID={props.id + "-scroll"} accessibilityLabel={tr("lesson.part.formula")} focusVisibleStyle={{ boxShadow: ring() }}>
          {drawn()}
        </Scroll>
      </If>
    </View>
  );
}
