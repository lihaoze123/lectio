// A bounded reading order for accessibility and plain-text export. Drawing is
// separate: RaTeX supplies the same geometry for Chinese and Latin labels.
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

type Atom =
  | string
  | { kind: "literal"; value: string }
  | { kind: "fraction" | "binomial"; top: Row; bottom: Row }
  | { kind: "root"; index?: Row; body: Row }
  | { kind: "accent"; name: string; body: Row }
  | { kind: "fence"; left: string; right: string; body: Row }
  | { kind: "script"; base: Atom; upper?: Row; lower?: Row };
type Row = Atom[];

const symbols: Record<string, string> = {
  dots: "…",
  ldots: "…",
  cdots: "⋯",
  vdots: "⋮",
  ddots: "⋱",
  propto: "∝",
  partial: "∂",
  nabla: "∇",
  ast: "∗",
  bullet: "∙",
  star: "⋆",
  oplus: "⊕",
  otimes: "⊗",
  coprod: "∐",
  iint: "∬",
  oint: "∮",
  ni: "∋",
  subset: "⊂",
  subseteq: "⊆",
  supset: "⊃",
  supseteq: "⊇",
  emptyset: "∅",
  forall: "∀",
  exists: "∃",
  neg: "¬",
  land: "∧",
  lor: "∨",
  wedge: "∧",
  vee: "∨",
  equiv: "≡",
  sim: "∼",
  simeq: "≃",
  ll: "≪",
  gg: "≫",
  perp: "⊥",
  parallel: "∥",
  mapsto: "↦",
  gets: "←",
  leftarrow: "←",
  leftrightarrow: "↔",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  implies: "⇒",
  iff: "⇔",
  times: "×",
  div: "÷",
  cdot: "·",
  pm: "±",
  mp: "∓",
  circ: "∘",
  cap: "∩",
  cup: "∪",
  in: "∈",
  notin: "∉",
  mid: "∣",
  le: "≤",
  ge: "≥",
  leq: "≤",
  geq: "≥",
  approx: "≈",
  ne: "≠",
  neq: "≠",
  to: "→",
  rightarrow: "→",
  infty: "∞",
  sum: "∑",
  prod: "∏",
  int: "∫",
  log: "log",
  ln: "ln",
  lg: "lg",
  lim: "lim",
  max: "max",
  min: "min",
  gcd: "gcd",
  sup: "sup",
  inf: "inf",
  exp: "exp",
  cot: "cot",
  sec: "sec",
  csc: "csc",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  vartheta: "ϑ",
  iota: "ι",
  kappa: "κ",
  nu: "ν",
  xi: "ξ",
  varpi: "ϖ",
  tau: "τ",
  upsilon: "υ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  Gamma: "Γ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ϵ",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  phi: "ϕ",
  omega: "ω",
  Delta: "Δ",
  Omega: "Ω",
  "!": "",
  "%": "%",
  _: "_",
  "&": "&",
  "#": "#",
  ",": "\u00a0",
  ";": "\u00a0",
  ":": "\u00a0",
  " ": "\u00a0",
  space: "\u00a0",
  quad: "\u2003",
  qquad: "\u2003\u2003",
};
const accents: Record<string, string> = {
  vec: "向量",
  bar: "上横线",
  overline: "上横线",
  underline: "下划线",
  hat: "帽号",
  widehat: "帽号",
  dot: "上点",
  ddot: "上双点",
  tilde: "波浪号",
};
const closing: Record<string, string> = {
  "(": ")",
  "[": "]",
  "\\{": "\\}",
  "\\lvert": "\\rvert",
  "\\langle": "\\rangle",
  "\\lfloor": "\\rfloor",
  "\\lceil": "\\rceil",
};
const fences: Record<string, string> = {
  "\\{": "{",
  "\\}": "}",
  "\\langle": "⟨",
  "\\rangle": "⟩",
  "\\lfloor": "⌊",
  "\\rfloor": "⌋",
  "\\lceil": "⌈",
  "\\rceil": "⌉",
  "\\lvert": "|",
  "\\rvert": "|",
  "\\Vert": "‖",
  "\\vert": "|",
  "\\|": "‖",
};
const binary = /^[+\-−=<>×÷·±∓∩∪∈∉∣≤≥≈≠→∝∗∙⋆⊕⊗∋⊂⊆⊃⊇∧∨≡∼≃≪≫⊥∥↦←↔⇒⇐⇔]$/;
const unsupported = Symbol();

function parse(source: string) {
  // Tokenize one control word, escape or character at a time. In particular
  // ^12 takes only the 1, and a command prefix can never match a longer name.
  const tokens = source.match(/\\(?:[A-Za-z]+|.)|./gs) ?? [];
  let at = 0,
    count = 0;
  function take() {
    while (at < tokens.length && /^\s$/.test(tokens[at])) at++;
    return tokens[at++] ?? "";
  }
  function argument(depth: number, single = false): Row {
    const token = take();
    if (token === "{") return row(depth, "}");
    // Without braces TeX consumes one token, never a whole parenthesized expression.
    if (!single || Object.hasOwn(closing, token) || token === "\\left") throw unsupported;
    return [atom(token, depth)];
  }
  function atom(token: string, depth: number): Atom {
    if (depth > 6 || ++count > 256) throw unsupported;
    const stretch = token === "\\left";
    if (stretch) token = take();
    if (stretch || Object.hasOwn(closing, token)) {
      const end = closing[token] ?? (["|", "\\vert", "\\Vert", "\\|"].includes(token) ? token : "");
      if (!end) throw unsupported;
      const interval = token === "(" || token === "[";
      const body = row(depth + 1, stretch ? "\\right" : end, interval);
      const closed = stretch ? take() : tokens[at - 1];
      if (closed !== end && !(interval && [")", "]"].includes(closed) && body.includes(",")))
        throw unsupported;
      return { kind: "fence", left: fences[token] ?? token, right: fences[closed] ?? closed, body };
    }
    if (token === "\\frac" || token === "\\tfrac" || token === "\\dfrac" || token === "\\binom") {
      return {
        kind: token === "\\binom" ? "binomial" : "fraction",
        top: argument(depth + 1),
        bottom: argument(depth + 1),
      };
    }
    if (token === "\\sqrt") {
      const start = at;
      const index = take() === "[" ? row(depth + 1, "]") : undefined;
      if (!index) at = start;
      return { kind: "root", index, body: argument(depth + 1) };
    }
    if (token.startsWith("\\") && Object.hasOwn(accents, token.slice(1)))
      return { kind: "accent", name: accents[token.slice(1)], body: argument(depth + 1, true) };
    if (token === "~") return "\u00a0";
    if (/^\\(?:mathbf|mathit|mathsf|mathtt|mathbb|mathcal)$/.test(token))
      return { kind: "fence", left: "", right: "", body: argument(depth + 1, true) };
    if (token === "\\text" || token === "\\mathrm" || token === "\\operatorname") {
      if (take() !== "{") throw unsupported;
      let value = "";
      while (at < tokens.length && tokens[at] !== "}") {
        const piece = tokens[at++];
        if (/^\\[%_#&{} ]$/.test(piece)) {
          value += piece.slice(1);
          continue;
        }
        if (/[\\{}^_#$%&\r\n]/.test(piece)) throw unsupported;
        value += piece;
      }
      if (!value.trim() || tokens[at++] !== "}") throw unsupported;
      return { kind: "literal", value };
    }
    if (token.startsWith("\\") && Object.hasOwn(symbols, token.slice(1))) return symbols[token.slice(1)];
    if (token === "-") return "−";
    if (binary.test(token) || /^[\u3400-\u9fffA-Za-z0-9.,:!|/π°α-ωΑ-Ω]$/.test(token)) return token;
    throw unsupported;
  }
  function row(depth: number, end: string, interval = false): Row {
    if (depth > 6) throw unsupported;
    const nodes: Row = [];
    while (true) {
      const token = take();
      if (
        token === end ||
        (interval && end !== "\\right" && [")", "]"].includes(token) && nodes.includes(","))
      ) {
        if (!nodes.some((node) => typeof node !== "string" || node.trim())) throw unsupported;
        return nodes;
      }
      if (token === "^" || token === "_") {
        const base = nodes.pop();
        if (!base || (typeof base === "string" && (!base.trim() || binary.test(base)))) throw unsupported;
        const node: Extract<Atom, { kind: "script" }> =
          typeof base !== "string" && base.kind === "script" ? base : { kind: "script", base };
        const field = token === "^" ? "upper" : "lower";
        if (node[field]) throw unsupported;
        node[field] = argument(depth + 1, true);
        nodes.push(node);
      } else nodes.push(atom(token, depth));
    }
  }
  return row(0, "");
}

function operator(node?: Atom) {
  return typeof node === "string" && binary.test(node);
}
function grouped(row: Row) {
  const text = linear(row);
  return /^(?:[0-9]+(?:\.[0-9]+)?|[\u3400-\u9fff]+|[A-Za-zπ])$/.test(text) ? text : "(" + text + ")";
}
const digit = "0123456789−+in";
function script(row: Row, upper: boolean) {
  const text = linear(row);
  const glyphs = upper ? "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁱⁿ" : "₀₁₂₃₄₅₆₇₈₉₋₊ᵢₙ";
  const plain = text.replace(/ /g, "");
  return /^[0-9−+in]+$/.test(plain)
    ? [...plain].map((ch) => glyphs[digit.indexOf(ch)]).join("")
    : (upper ? "^(" : "_(") + text + ")";
}

// A reading order separate from the drawing preserves the scope of limits,
// nontrivial denominators and scripts. Never evaluate author input.
const readings: Record<string, string> = {
  "=": "等于",
  "+": "加",
  "−": "减",
  "×": "乘",
  "÷": "除以",
  "±": "正负",
  "%": "百分号",
  "∑": "求和",
  "∏": "连乘",
  "∫": "积分",
  "∩": "交",
  "∪": "并",
  "∣": "给定",
  π: "派",
  "≈": "约等于",
  "∝": "成正比于",
  "→": "趋于",
  "⋯": "省略号",
  "…": "省略号",
  lim: "极限",
  max: "最大值",
  min: "最小值",
  sin: "正弦",
  cos: "余弦",
  tan: "正切",
  "≤": "小于等于",
  "≥": "大于等于",
};
function linear(row: Row, aloud = false): string {
  const read = (arg: Row) => linear(arg, aloud);
  return row
    .map((node, i) => {
      if (typeof node === "string") {
        if (aloud && node === "−" && (!i || operator(row[i - 1]))) return "负";
        if (aloud && Object.hasOwn(readings, node)) return " " + readings[node] + " ";
        if (!binary.test(node)) return node;
        if ((node === "−" || node === "+") && (!i || operator(row[i - 1]))) return node;
        return " " + node + " ";
      }
      switch (node.kind) {
        case "literal":
          return node.value;
        case "fence":
          if (aloud && node.left === "|" && node.right === "|")
            return "绝对值，" + read(node.body) + "，绝对值结束";
          return node.left + read(node.body) + node.right;
        case "accent": {
          const bar = node.name === "上横线";
          if (aloud) return node.name + "，" + read(node.body) + "，" + (bar ? "横线" : node.name) + "结束";
          return (bar ? "上划线" : node.name) + "(" + read(node.body) + ")";
        }
        case "root": {
          const index = node.index ? read(node.index) : "";
          if (aloud) return (index ? index + " 次根号" : "根号") + "，" + read(node.body) + "，根号结束";
          const prefix = index === "3" ? "∛" : index === "4" ? "∜" : index ? index + " 次根号" : "√";
          return prefix + "(" + read(node.body) + ")";
        }
        case "binomial":
          return "组合(" + read(node.top) + ", " + read(node.bottom) + ")";
        case "fraction": {
          if (aloud) return "分子，" + read(node.top) + "，分母，" + read(node.bottom) + "，分数结束";
          const ratio = grouped(node.top) + " ÷ " + grouped(node.bottom);
          const clear = (node?: Atom) => !node || (typeof node === "string" && /^[=+−]$/.test(node));
          return clear(row[i - 1]) && clear(row[i + 1]) ? ratio : "(" + ratio + ")";
        }
        case "script": {
          const label = (arg: Row | undefined, upper: boolean) =>
            !arg ? "" : aloud ? (upper ? "，上标 " : "，下标 ") + read(arg) + "，" : script(arg, upper);
          const base =
            !aloud && typeof node.base !== "string" && node.base.kind === "fraction"
              ? grouped([node.base])
              : read([node.base]);
          return base + label(node.lower, false) + label(node.upper, true);
        }
      }
    })
    .join("")
    .trim();
}

export function quantity(source: string) {
  if (source.length > 512 || source.includes("^^") || (source.match(/\\/g)?.length ?? 0) > 32) return;
  try {
    const nodes = parse(source);
    return {
      source,
      nodes,
      text: linear(nodes),
      speech: linear(nodes, true)
        .replace(/ +，/g, "，")
        .replace(/，+/g, "，")
        .replace(/，$/, "")
        .replace(/ +/g, " "),
    };
  } catch (error) {
    if (error !== unsupported) throw error;
  }
}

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
// Expand two single-digit TeX arguments for the strict layout and speech
// parsers only. Source display and clipboard always retain the original.
// Never trim the input or relax limits on the expanded expression.
export function layoutSource(tex: string) {
  if (tex.length > 512) return tex;
  return tex.replace(/\\([dt]?frac|binom) *([0-9]) *([0-9])/g, "\\$1{$2}{$3}");
}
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
      c.textBaseline = "alphabetic";
      let y = lines.length === 1 ? h / 2 - (line.height - 0.25) * em : (h - height) / 2;
      for (const l of lines) {
        let x = pad + ((width - l.width) * em) / 2;
        for (const term of l.terms) {
          const top = y + (l.height - term.height) * em;
          for (const g of term.shapes) {
            c.save();
            c.translate(x + em * g.x, top + em * g.y);
            c.scale(em * Math.abs(g.scale), em * g.scale);
            if (g.stroke) {
              c.lineWidth = t.optical.step / em;
              c.stroke(plan.paths[g.path]);
            } else c.fill(plan.paths[g.path]);
            c.restore();
          }
          for (const r of term.rules) {
            const thick = Math.max(t.optical.step, em * r.thickness);
            c.fillRect(x + em * r.x, top + em * r.y - thick / 2, r.width * em, thick);
          }
          for (const g of term.labels) {
            c.font = em * g.scale + "px " + t.font.sans;
            c.fillText(g.text, x + g.x * em, top + g.y * em);
          }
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
