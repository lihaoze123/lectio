// A chart. The compiler laid it out twice, for a page and for a phone.
import { Canvas, Text, View, signal, type AnimatedNode, type CanvasRenderingContext2D, type ViewRef } from "nsh";
import { Button } from "nsh/base";
import { depth, hit, ink, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Captioned } from "../content/prose";
import { scaled } from "../primitives/kit";
import { flight, type Flying } from "./flight";
import { Sign, words, type Look } from "./link";
import { register, type Shown, type Thing } from "./views";

type Tick = { at: number; text: string };
type Dot = { x: number; y: number; text: string; below?: boolean };
type Plot = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  base: number;
  bottom: number;
  ticks: readonly Tick[];
  columns: readonly Tick[];
  dots: readonly (readonly Dot[])[];
  names: readonly { text: string; x: number; y: number; anchor: string; key?: boolean }[];
  bar?: number;
};
type Way = "wide" | "narrow";
export type ChartThing = Thing & {
  kind: "chart";
  label: string;
  caption?: string;
  x: string;
  y?: string;
  series: readonly string[];
  rows: readonly { id: string; cells: readonly string[] }[];
  wide: Plot;
  narrow: Plot;
};

// Told apart without color too.
const lines = [[], [7, 5], [1, 5], [10, 4, 1, 4]];
const color = (s: number) => tint((["series1", "series2", "series3", "series4"] as const)[s]);

type Spot = readonly [number, number];
type Scene = { thing: ChartThing; was?: Record<Way, readonly (readonly Spot[])[]> };
const between = (a: Spot, b: Dot, k: number): Spot => [a[0] + (b.x - a[0]) * k, a[1] + (b.y - a[1]) * k];
const start = (thing: ChartThing, old: Scene, share: number): Scene | undefined => {
  if (thing.rows.length !== old.thing.rows.length || thing.series.length !== old.thing.series.length || !thing.wide.bar !== !old.thing.wide.bar) return undefined;
  const at = (way: Way) => old.thing[way].dots.map((line, s) => line.map((dot, i) => between(old.was?.[way][s][i] ?? [dot.x, dot.y], dot, share)));
  return { thing, was: { wide: at("wide"), narrow: at("narrow") } };
};

register<ChartThing>("chart", {
  stays: true,
  parts: (thing) => thing.rows.flatMap((row) => thing.series.map((name) => (thing.series.length > 1 ? name + "-" + row.id : row.id))),
  View: (props) => (
    <Captioned text={props.thing.caption}>
      <Sheet {...props} />
    </Captioned>
  ),
});

function Sheet(props: Shown<ChartThing>) {
  const { link } = props;
  const scene = flight<ChartThing, Scene>(() => props.thing, () => props.wait?.() ?? 0, (thing) => ({ thing }), start, () => props.film?.());
  const thing = () => scene().thing;
  let sheet: ViewRef | null = null;
  const room = signal(0);
  // The column the reader points at.
  const over = signal<number | undefined>(undefined);
  const way = (): Way => (room() < scaled(thing().wide.width) * 0.85 ? "narrow" : "wide");
  const plot = () => thing()[way()];
  const k = () => Math.min(scaled(1), room() / plot().width);
  const part = (s: number, i: number) => (thing().series.length > 1 ? thing().series[s] + "-" : "") + thing().rows[i].id;
  const look = (s: number, i: number): Look => {
    const own = link.look(part(s, i));
    return own === "plain" && thing().series.length > 1 && link.look(thing().rows[i].id) === "lit" ? "lit" : own;
  };
  const takes = (s: number, i: number) => !!link.press && (link.takes?.(part(s, i)) ?? true);
  const live = () => !link.locked?.();
  // What is written on the chart already needs no box.
  const told = () => plot().dots.every((line) => line.every((dot) => dot.text));
  const slide = (from: number, to: number): number | AnimatedNode => {
    const { go } = scene();
    return go && from !== to ? go.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) : to;
  };
  const spot = (s: number, i: number): Spot => {
    const dot = plot().dots[s][i];
    return scene().was?.[way()][s][i] ?? [dot.x, dot.y];
  };

  const paint = (c: CanvasRenderingContext2D) => {
    const { left, right, top, base, bottom, ticks, columns, dots, names, bar } = plot();
    c.scale(k(), k());
    c.lineCap = c.lineJoin = "round";
    const rule = (y: number, name: string) => {
      c.beginPath();
      c.moveTo(left, y);
      c.lineTo(right, y);
      c.strokeStyle = name;
      c.lineWidth = 1 / Math.min(1, k());
      c.stroke();
    };
    for (const tick of ticks) rule(tick.at, tint("divider"));
    rule(base, ink("outline"));
    const here = over();
    if (here !== undefined && columns[here]) {
      if (bar) {
        const band = (right - left) / columns.length;
        c.fillStyle = tint("hover");
        c.fillRect(columns[here].at - band / 2, top, band, bottom - top);
      } else {
        c.beginPath();
        c.moveTo(columns[here].at, top);
        c.lineTo(columns[here].at, bottom);
        c.strokeStyle = ink("outline");
        c.lineWidth = 1 / Math.min(1, k());
        c.stroke();
      }
    }
    dots.forEach((line, s) => {
      const at = line.map((dot, i) => {
        const [x, y] = spot(s, i);
        return [slide(x, dot.x), slide(y, dot.y)] as const;
      });
      c.strokeStyle = c.fillStyle = color(s);
      if (bar) {
        line.forEach((dot, i) => {
          const now = look(s, i);
          c.globalAlpha = now === "covered" ? 0.15 : 1;
          const [, from] = spot(s, i);
          const [y, high] = [slide(Math.min(from, base), Math.min(dot.y, base)), slide(Math.abs(from - base), Math.abs(dot.y - base))];
          const up = dot.y <= base;
          c.beginPath();
          c.roundRect(dot.x - bar / 2, y, bar, high, up ? [4, 4, 0, 0] : [0, 0, 4, 4]);
          c.fill();
          c.globalAlpha = 1;
          if (now === "plain" || now === "covered") return;
          c.strokeStyle = edge(now);
          c.lineWidth = t.component.focus.width / Math.min(1, k());
          c.stroke();
        });
        return;
      }
      const run = (from: number, to: number) => {
        c.beginPath();
        for (let i = from; i <= to; i++) (i === from ? c.moveTo(...at[i]) : c.lineTo(...at[i]));
        c.stroke();
      };
      c.lineWidth = 2 / Math.min(1, k());
      c.setLineDash(lines[s]);
      run(0, line.length - 1);
      c.setLineDash([]);
      // A stretch with both its ends lit is what the words are about.
      c.lineWidth = 5 / Math.min(1, k());
      for (let i = 1; i < line.length; i++) if (look(s, i) === "lit" && look(s, i - 1) === "lit") run(i - 1, i);
      line.forEach((_, i) => {
        const now = look(s, i);
        const [x, y] = at[i];
        const disc = (radius: number, fill: string) => {
          c.beginPath();
          c.arc(x, y, radius, 0, 2 * Math.PI);
          c.fillStyle = fill;
          c.fill();
        };
        const big = now !== "plain" || here === i;
        if (now !== "plain") disc(10, now === "marked" ? tint("marker") : now === "right" ? ink("correctSurface") : ink("selected"));
        // A ring of the ground keeps dots apart that lie on each other.
        disc(big ? 7.5 : 6, props.loose ? ink("canvas") : ink("experiment"));
        disc(big ? 5.5 : 4, color(s));
        if (now === "picked" || now === "wrong" || now === "missed" || now === "marked") {
          c.beginPath();
          c.arc(x, y, 10, 0, 2 * Math.PI);
          c.strokeStyle = edge(now);
          c.lineWidth = t.component.focus.width;
          c.stroke();
          c.strokeStyle = color(s);
        }
      });
    });
    names.forEach((name, s) => {
      if (!name.key) return;
      c.fillStyle = c.strokeStyle = color(s);
      c.lineWidth = 2 / Math.min(1, k());
      if (bar) {
        c.beginPath();
        c.roundRect(name.x - 24, name.y - 6, 12, 12, 3);
        return c.fill();
      }
      c.setLineDash(lines[s]);
      c.beginPath();
      c.moveTo(name.x - 26, name.y);
      c.lineTo(name.x - 8, name.y);
      c.stroke();
      c.setLineDash([]);
    });
  };
  const edge = (now: Look) => ink(now === "right" ? "success" : now === "wrong" ? "error" : now === "picked" ? "action" : now === "missed" ? "outline" : "title");

  // The size of words does not shrink with the chart.
  const Word = (own: { text: string; x: number; y: number; anchor?: string; strong?: boolean; dx?: number | AnimatedNode; dy?: number | AnimatedNode }) => {
    const wide = 200;
    const left = () => own.x * k() - (own.anchor === "middle" ? wide / 2 : own.anchor === "end" ? wide : 0);
    return (
      <View
        class={"absolute justify-center " + (own.anchor === "middle" ? "items-center" : own.anchor === "end" ? "items-end" : "items-start")}
        style={{ left: left(), top: own.y * k() - t.space[24], width: wide, height: t.space[48], pointerEvents: "none", transform: [{ translateX: own.dx ?? 0 }, { translateY: own.dy ?? 0 }] }}
      >
        <Text accessible={false} style={{ ...t.type.caption, fontVariant: "tabular-nums", fontWeight: own.strong ? t.weight.medium : t.weight.regular, color: ink(own.strong ? "title" : "secondary") }}>
          {own.text}
        </Text>
      </View>
    );
  };
  // The value of a point that is lit is always written out.
  const Value = (own: { s: number; i: number }) => {
    const dot = () => plot().dots[own.s]?.[own.i] ?? { x: 0, y: 0, text: "" };
    const now = () => look(own.s, own.i);
    const text = () => (now() === "covered" ? "" : now() === "lit" ? thing().rows[own.i].cells[own.s + 1] : dot().text);
    const off = () => {
      const { x, y } = dot();
      const was = scene().was?.[way()][own.s]?.[own.i] ?? [x, y];
      return [slide((was[0] - x) * k(), 0), slide((was[1] - y) * k(), 0)] as const;
    };
    return (
      <If when={!!text()}>
        <Word text={text()} x={dot().x} y={dot().y + ((dot().below ? 1 : -1) * (plot().bar ? 11 : now() === "plain" ? 16 : 20)) / Math.min(1, k())} anchor="middle" strong dx={off()[0]} dy={off()[1]} />
      </If>
    );
  };
  const Spots = (own: { s: number; i: number }) => {
    const box = () => {
      const { x, y } = plot().dots[own.s][own.i];
      const { bar, base } = plot();
      const [w, h] = bar ? [Math.max(t.space[24], bar * k()), Math.max(t.space[24], Math.abs(y - base) * k())] : [hit(t.space[24]), hit(t.space[24])];
      return { left: x * k() - w / 2, top: (bar ? (y + base) / 2 : y) * k() - h / 2, width: w, height: h };
    };
    const now = () => look(own.s, own.i);
    const name = () => (thing().series.length > 1 ? thing().series[own.s] + "，" : "") + thing().x + " " + thing().rows[own.i].id;
    return (
      <>
        <If when={takes(own.s, own.i)}>
          <Button
            testID={props.id + "-" + part(own.s, own.i)}
            accessibilityLabel={name() + (now() === "covered" ? "" : "，" + thing().rows[own.i].cells[own.s + 1]) + words[now()]}
            selected={["marked", "picked", "lit"].includes(now())}
            disabled={!live()}
            onPress={() => link.press!(part(own.s, own.i))}
            class="absolute"
            style={{ ...box(), borderRadius: t.radius.control }}
            hoverStyle={{ backgroundColor: tint("hover") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          />
        </If>
        <If when={["right", "wrong", "missed"].includes(now())}>
          <View
            accessible={false}
            class="absolute items-center justify-center"
            // Across from the value, which it must not cover.
            style={{ left: plot().dots[own.s][own.i].x * k() - t.space[12], top: plot().dots[own.s][own.i].y * k() + (plot().dots[own.s][own.i].below ? -t.space[32] - t.space[4] : t.space[12]), width: t.space[24], height: t.space[24], borderRadius: t.space[12], backgroundColor: tint("tile"), pointerEvents: "none" }}
          >
            <Sign look={now()} at="middle" />
          </View>
        </If>
      </>
    );
  };
  const nearest = (x: number) => {
    let best = 0;
    plot().columns.forEach((c, i) => {
      if (Math.abs(c.at * k() - x) < Math.abs(plot().columns[best].at * k() - x)) best = i;
    });
    return best;
  };
  const asks = () => thing().rows.some((_, i) => thing().series.some((_, s) => takes(s, i)));
  const reads = () => !told() && !asks();
  const cells = () => thing().series.flatMap((_, s) => thing().rows.map((_, i) => ({ s, i })));
  return (
    <View testID={props.id} accessibilityLabel={thing().label} onLayout={(e) => room.set(e.bounds.size.width)} style={{ height: plot().height * (room() ? k() : 1) }}>
      <If when={room() > 0}>
        <View
          testID={props.id + "-sheet"}
          accessible={false}
          focusable={reads()}
          ref={(v) => { sheet = v; }}
          onPress={(e) => {
            if (!reads()) return;
            // The arrow keys go on from here.
            sheet?.focus();
            over.set(nearest(e.position.x));
          }}
          onMouseMove={(e) => {
            if (reads()) over.set(nearest(e.position.x));
          }}
          onMouseLeave={() => over.set(undefined)}
          onBlur={() => over.set(undefined)}
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!by || !reads()) return;
            const at = over();
            over.set(Math.max(0, Math.min(thing().rows.length - 1, at === undefined ? (by > 0 ? 0 : thing().rows.length - 1) : at + by)));
          }}
          class="absolute"
          style={{ left: (room() - plot().width * k()) / 2, top: 0, width: plot().width * k(), height: plot().height * k(), borderRadius: t.radius.control }}
          focusVisibleStyle={{ boxShadow: ring() }}
        >
          <Canvas accessible={false} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, pointerEvents: "none" }} draw={paint} />
          <If when={!!thing().y}>
            <Word text={thing().y!} x={0} y={9} />
          </If>
          {plot().ticks.map((tick) => <Word text={tick.text} x={plot().left - 8} y={tick.at} anchor="end" />)}
          {plot().columns.map((c) => <Word text={c.text} x={c.at} y={plot().bottom + 14} anchor="middle" />)}
          <Word text={thing().x} x={(plot().left + plot().right) / 2} y={plot().bottom + 34} anchor="middle" />
          {plot().names.map((name) => <Word text={name.text} x={name.x} y={name.y} anchor={name.anchor} strong />)}
          <Each of={cells()} key={({ s, i }) => s + "-" + i}>
            {(cell) => <Value {...cell()} />}
          </Each>
          <Each of={cells()} key={({ s, i }) => s + "-" + i}>
            {(cell) => <Spots {...cell()} />}
          </Each>
          <If when={reads() && over() !== undefined}>
            <Reading id={props.id + "-reading"} thing={thing()} at={over() ?? 0} x={(plot().columns[over() ?? 0]?.at ?? 0) * k()} room={plot().width * k()} top={plot().top * k()} />
          </If>
        </View>
      </If>
    </View>
  );
}

// Every value over one name, on the side of the pointer that has room.
function Reading(props: { id: string; thing: ChartThing; at: number; x: number; room: number; top: number }) {
  const row = () => props.thing.rows[props.at];
  const bar = () => props.thing.wide.bar;
  return (
    <View
      testID={props.id}
      accessibilityLiveRegion="polite"
      class="absolute"
      style={{
        top: props.top,
        ...(props.x > props.room / 2 ? { right: props.room - props.x + t.space[12] } : { left: props.x + t.space[12] }),
        paddingVertical: t.space[8],
        paddingHorizontal: t.space[12],
        gap: t.space[4],
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        backgroundColor: ink("floating"),
        boxShadow: depth("float"),
        pointerEvents: "none",
      }}
    >
      <Text style={{ ...t.type.caption, color: ink("secondary") }}>{props.thing.x + " " + row().id}</Text>
      {props.thing.series.map((name, s) => (
        <View class="flex-row items-center" style={{ gap: t.space[8] }}>
          <View accessible={false} style={{ width: bar() ? t.space[8] : t.space[12], height: bar() ? t.space[8] : 2, borderRadius: 2, backgroundColor: color(s) }} />
          <Text style={{ ...tool.content, fontVariant: "tabular-nums", fontWeight: t.weight.medium, color: ink("title") }}>{row().cells[s + 1]}</Text>
          <Text style={{ ...t.type.caption, color: ink("secondary") }}>{props.thing.series.length > 1 ? name : (props.thing.y ?? "")}</Text>
        </View>
      ))}
    </View>
  );
}
