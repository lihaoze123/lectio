// A formula of a textbook. RaTeX supplies the geometry for Chinese and Latin
// labels alike. How it is read aloud and drawn is in notation.ts.
import {
  Canvas,
  OffscreenCanvas,
  Text,
  View,
  Path2D,
  Scroll,
  platform,
  type ScrollRef,
  computed,
  signal,
  fontScale,
  type CanvasRenderingContext2D,
} from "nsh";
import { Tooltip } from "nsh/base";
import { Notation, type MathTerm } from "reader-native";
import { Action } from "../ui/design/button";
import { Note } from "../ui/design/type";
import { ink, ring, t, type } from "../ui/design/theme";
import { drawTerm, layoutSource, quantity } from "./notation";

export { layoutSource, quantity } from "./notation";

// Measure only distinct non-ASCII characters that may need a proportional
// fallback. Han ideographs already use the reading face's full em. Measuring
// at the body size keeps the plan stable across resizes and font zoom.
function labelWidths(tex: string) {
  if (tex.length > 512 || !tex.includes("\\text")) return;
  const widths: Record<string, number> = {};
  let context: CanvasRenderingContext2D | undefined;
  const em = t.type.regular.body.fontSize;
  for (const ch of tex) {
    if (/[\x00-\x7f\u3400-\u9fff]/u.test(ch) || Object.hasOwn(widths, ch)) continue;
    if (!context) {
      context = new OffscreenCanvas(1, 1).getContext("2d");
      context.font = em + "px " + t.font.sans;
    }
    widths[ch] = context.measureText(ch).width / em;
  }
  return context ? widths : undefined;
}

type Plan = NonNullable<ReturnType<typeof prepare>>;

// Materialize native paths once per expression and style, independent of scale,
// layout and scrolling. Path data originates only in compiled math fonts.
function prepare(raw: string, inline: boolean) {
  const tex = layoutSource(raw);
  const plan = Notation.layout(tex, inline, labelWidths(tex));
  if (plan)
    return {
      terms: plan.terms,
      paths: plan.paths.map((path) => new Path2D(path)),
      speech: quantity(tex)?.speech ?? tex,
    };
}

function layout(plan: Plan, limit: number) {
  const em = type().body.fontSize * fontScale();
  const gap = t.gap.inline * fontScale();
  const pad = t.optical.limit;
  const usable = (limit - 2 * pad) / em;
  // Never break an accent, fraction or radical. If one term cannot fit,
  // horizontal viewing keeps the entire equation on one mathematical axis.
  const scroll = plan.terms.some((term) => term.width > usable);
  const row = () => ({ width: 0, height: 0, depth: 0, terms: [] as MathTerm[] });
  let line = row();
  const lines = [line];
  for (const term of plan.terms) {
    if (!scroll && line.width + term.width > usable) {
      line = row();
      lines.push(line);
    }
    line.width += term.width;
    line.height = Math.max(line.height, term.height);
    line.depth = Math.max(line.depth, term.depth);
    line.terms.push(term);
  }
  const width = Math.max(...lines.map((l) => l.width));
  const height = lines.reduce((sum, l) => sum + (l.height + l.depth) * em + gap, -gap);
  // Inline views align their middle to the x-height. TeX's axis is 0.25 em above baseline.
  const balanced = lines.length === 1 ? 2 * Math.max(line.height - 0.25, line.depth + 0.25) * em : height;
  return {
    width: Math.ceil(width * em) + 2 * pad,
    height: Math.ceil(balanced) + 2 * pad,
    scroll,
    paint(c: CanvasRenderingContext2D, h: number) {
      c.fillStyle = c.strokeStyle = ink("title");
      let y = lines.length === 1 ? h / 2 - (line.height - 0.25) * em : (h - height) / 2;
      for (const l of lines) {
        let x = pad + ((width - l.width) * em) / 2;
        for (const term of l.terms) {
          const top = y + (l.height - term.height) * em;
          drawTerm(c, plan.paths, term, x, top, em);
          x += term.width * em;
        }
        y += (l.height + l.depth) * em + gap;
      }
    },
  };
}

const horizontalHint =
  platform.name === "ios" || platform.name === "android"
    ? "左右滑动查看完整公式"
    : "按住 Shift 滚动或用左右键横移";

export function Quantity(props: { tex: string; id: string; inlineWidth?: number }) {
  const inline = props.inlineWidth !== undefined;
  const available = signal<number>(t.reader.measure);
  const limit = () =>
    inline ? Math.max(1, props.inlineWidth! - type().body.fontSize * fontScale()) : available();
  const plan = computed(() => prepare(props.tex, inline));
  const box = computed(() => plan() && layout(plan()!, limit()));
  const source = signal(false);
  let scroller: ScrollRef,
    offset = 0;
  function drawing() {
    return (
      <View
        role="text"
        accessible
        accessibilityLabel={plan()!.speech}
        tooltip={
          <Tooltip disabled={box()?.scroll} class="bg-foreground rounded-lg px-3 py-2">
            <Text style={{ ...t.type.caption, color: ink("canvas") }}>{props.tex}</Text>
          </Tooltip>
        }
        copyText={inline ? "$" + props.tex + "$" : props.tex}
        style={{ verticalAlign: "middle" }}
      >
        <Canvas
          testID={props.id + "-ink"}
          accessible={false}
          style={{ width: box()!.width, height: box()!.height }}
          draw={(c, size) => box()!.paint(c, size.height)}
        />
      </View>
    );
  }
  const selected = () => (
    <View selectable>
      <Text style={{ ...type().body, textAlign: "center" }}>{drawing()}</Text>
    </View>
  );
  const content = () => (
    <If
      when={box()}
      else={
        inline ? (
          <Text style={{ ...type().body, color: ink("body") }}>{"$" + props.tex + "$"}</Text>
        ) : (
          <View selectable style={{ gap: t.gap.inline }}>
            <Note>公式原文</Note>
            <Text style={{ ...type().body, color: ink("title") }}>{props.tex}</Text>
          </View>
        )
      }
    >
      <If when={box()?.scroll} else={inline ? drawing() : selected()}>
        <View
          style={{ width: limit(), gap: t.gap.inline }}
          copyText={inline ? "$" + props.tex + "$" : props.tex}
        >
          <Scroll
            horizontal
            focusable
            testID={props.id + "-scroll"}
            accessibilityLabel={"公式，" + horizontalHint}
            focusVisibleStyle={{ boxShadow: ring() }}
            captureKeys={["left", "right"]}
            ref={(node) => {
              scroller = node;
              offset = 0;
            }}
            onScroll={(e) => {
              offset = e.offset.x;
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              const jump = Math.max(t.space[48], Math.round(limit() * 0.75));
              offset = Math.max(
                0,
                Math.min(box()!.width - limit(), offset + (e.key === "ArrowRight" ? jump : -jump)),
              );
              scroller.scrollTo({ x: offset, animated: false });
            }}
          >
            {selected()}
          </Scroll>
          <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
            <View class="flex-1">
              <Note>{horizontalHint}</Note>
            </View>
            <Action
              id={props.id + "-source"}
              label={source() ? "收起原式" : "查看原式"}
              expanded={source()}
              onPress={() => source.set(!source())}
            />
          </View>
          <If when={source()}>
            <View selectable>
              <Text style={{ ...t.type.code, color: ink("body") }}>{props.tex}</Text>
            </View>
          </If>
        </View>
      </If>
    </If>
  );
  if (inline) return content();
  return <View onLayout={(e) => available.set(e.bounds.size.width)}>{content()}</View>;
}
