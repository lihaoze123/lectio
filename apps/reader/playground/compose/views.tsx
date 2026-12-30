// Kinds of content the app draws itself. Each names its parts. What an author
// makes from boxes and parts goes through the same contract, in lesson.tsx.
import { Canvas, Path2D, Text, View, signal, type JSX } from "nsh";
import { ink, t, tint, tool, scaled } from "../../src/ui/design/theme";
import { Code, codeHeight, type CodeLine } from "../content/code";
import { Table, type Column, type Line } from "../content/table";
import { Captioned } from "../content/prose";
import { Part, pieces, type Link } from "./link";
import { Strip } from "./strip";
import type { Reel } from "./flight";
import type { Clock } from "./timeline";
import { tr } from "../../src/ui/words";

export type Thing = { id: string; kind: string; [field: string]: unknown };
export type Shown<T extends Thing = Thing> = {
  id: string;
  thing: T;
  link: Link;
  // Among the paragraphs, where no board lies under it.
  loose?: boolean;
  /** The course of the steps, where a board has one. */
  clock?: Clock;
  /** In what the steps show: the picture before this one. */
  film?: () => Reel<T> | undefined;
  /** There is room for so many rows only. */
  rows?: () => number | undefined;
  // How long a change waits for its words to be read.
  wait?: () => number;
};
export type Kind<T extends Thing = Thing> = {
  parts: (thing: T) => readonly string[];
  View: (props: Shown<T>) => JSX.Element;
  /** What a tab calls it. */
  name?: `lesson.kind.${"code" | "table" | "sequence" | "picture"}`;
  /** How high it will be, for a kind that can tell, and when it shows only so many rows. */
  high?: (thing: T, width: number, rows?: number) => number;
  /** Low enough to stay when the others take turns. */
  strip?: boolean;
  /** Takes a changed thing in place, to play the change. The others are drawn anew. */
  stays?: boolean;
};
export const kinds: Record<string, Kind<never>> = {};
export function register<T extends Thing>(name: string, kind: Kind<T>) {
  kinds[name] = kind as unknown as Kind<never>;
}
export const kindOf = (thing: Thing) => kinds[thing.kind] as unknown as Kind;

export type CodeThing = Thing & { kind: "code"; language: string; lines: readonly CodeLine[] };
register<CodeThing>("code", {
  parts: (thing) => thing.lines.map((line) => line.id),
  name: "lesson.kind.code",
  high: (thing, width, rows) => codeHeight(thing.lines, width, rows),
  View: (props) => <Code id={props.id} lines={props.thing.lines} link={props.link} rows={props.rows} />,
});

export type TableThing = Thing & { kind: "table"; label: string; use: "lookup" | "compare"; columns: readonly Column[]; rows: readonly Line[] };
register<TableThing>("table", {
  name: "lesson.kind.table",
  parts: (thing) => thing.rows.flatMap((row) => thing.columns.map((column) => row.id + "-" + column.id)),
  View: (props) => <Table {...props.thing} id={props.id} link={props.link} />,
});

export type SequenceThing = Thing & { kind: "sequence"; items: readonly { id: string; text: string }[]; /** The one being read, from 1. Those before it are over. */ reading?: number };
register<SequenceThing>("sequence", {
  name: "lesson.kind.sequence",
  strip: true,
  high: (thing, width, rows) => {
    const [each, tall] = [scaled(t.space[48]) + t.space[4], scaled(t.space[48]) + t.space[4] + scaled(t.type.caption.lineHeight)];
    const lines = rows ? 1 : Math.ceil(thing.items.length / Math.max(1, Math.floor((width + t.space[4]) / each)));
    return lines * (tall + t.space[4]) - t.space[4];
  },
  parts: (thing) => thing.items.map((item) => item.id),
  stays: true,
  View: (props) => {
    const reading = () => props.thing.reading ?? 0;
    const past = (i: number) => i + 1 < reading();
    // Several may be lit at once. Then the middle of them is what to look at.
    const middle = () => {
      const lit = props.thing.items.flatMap((item, i) => (link.look(item.id) === "lit" ? [i] : []));
      return lit.length ? (lit[0] + lit[lit.length - 1]) / 2 : reading() - 1;
    };
    const link: Link = { ...props.link, look: (id) => (props.link.look(id) === "plain" && Number(id) === reading() ? "lit" : props.link.look(id)) };
    return (
    <Each of={[JSON.stringify(props.thing.items)]} key={String}>
    {() => (
    <Strip id={props.id} one={!!props.rows?.()} at={middle()} count={props.thing.items.length}>
      {props.thing.items.map((item, i) => {
        const blank = props.link.blank?.(item.id);
        const all = pieces(item.text, blank);
        const cell = scaled(t.space[48]);
        return (
          <View class="items-center" style={{ gap: t.space[4] }}>
            <If
              when={blank && all.length === 1}
              else={
                <Part
                  id={props.id + "-" + item.id}
                  part={item.id}
                  name={tr("lesson.part.item", { n: i + 1 })}
                  text={item.text}
                  link={link}
                  sign="corner"
                  corner={t.radius.control}
                  rest={past(i) ? undefined : props.loose ? ink("experiment") : tint("tile")}
                  class="flex-row items-center justify-center"
                  style={{ ...(blank ? { minWidth: cell, paddingHorizontal: t.space[8] } : { width: cell }), height: cell }}
                >
                  {all.map((piece) =>
                    typeof piece === "string" ? (
                      <Text style={{ ...tool.prompt, fontVariant: "tabular-nums", color: ink(past(i) ? "secondary" : "title") }}>{piece}</Text>
                    ) : (
                      piece.node()
                    ),
                  )}
                </Part>
              }
            >
              <View testID={props.id + "-" + item.id}>{blank!.node(true)}</View>
            </If>
            <Text accessible={false} style={{ ...t.type.caption, color: ink("secondary") }}>
              {i + 1}
            </Text>
          </View>
        );
      })}
    </Strip>
    )}
    </Each>
    );
  },
});

// The compiler laid it out twice: the way it was written, and top to bottom for a phone.
type Plan = {
  width: number;
  height: number;
  nodes: readonly { id: string; x: number; y: number; text: string; note?: string }[];
  edges: readonly { id: string; points: readonly (readonly [number, number])[]; label?: string; labelAt?: readonly [number, number]; dashed?: boolean; plain?: boolean }[];
};
export type DiagramThing = Thing & { kind: "diagram"; label: string; caption?: string; wide: Plan; tall: Plan };
const box = { w: 96, h: 56 };
register<DiagramThing>("diagram", {
  name: "lesson.kind.picture",
  high: (thing, width) => scaled((width < scaled(thing.wide.width) * 0.75 ? thing.tall : thing.wide).height),
  parts: (thing) => thing.wide.nodes.map((node) => node.id),
  View: (props) => {
    const { thing } = props;
    const width = signal(0);
    // Words need a box of about three quarters. Narrower than that, it stands up.
    const upright = () => width() < scaled(thing.wide.width) * 0.75;
    const plan = () => (upright() ? thing.tall : thing.wide);
    const kx = () => Math.min(scaled(1), width() / plan().width);
    const x = (n: number) => n * kx();
    const y = (n: number) => scaled(n);
    const lit = (id: string) => props.link.look(id) === "lit";
    const tight = () => x(box.w) < scaled(tool.content.fontSize) * 4 + t.space[8];
    const arrow = (edge: Plan["edges"][number]) => {
      const points = edge.points.map(([a, b]) => [x(a), y(b)] as const);
      const [from, to] = points.slice(-2);
      const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const line = new Path2D();
      points.forEach(([a, b], i) => (i ? line.lineTo(a, b) : line.moveTo(a, b)));
      const tip = new Path2D();
      if (!edge.plain)
        for (const turn of [-1, 1]) {
          tip.moveTo(to[0], to[1]);
          tip.lineTo(to[0] - 8 * Math.cos(angle + turn * 0.75), to[1] - 8 * Math.sin(angle + turn * 0.75));
        }
      return { line, tip };
    };
    const reach = scaled(t.space[48]) * 2;
    const labelAt = ([a, b]: readonly [number, number]) => ({ left: x(a) - reach / 2, width: reach, top: y(b - 10), textAlign: "center" as const });
    return (
      <Captioned text={thing.caption}>
      <View
        testID={props.id}
        accessibilityLabel={thing.label}
        onLayout={(e) => width.set(e.bounds.size.width)}
        style={{ height: y(plan().height) }}
      >
        <If when={width() > 0}>
          <Each of={[upright()]} key={String}>
            {() => (
              <View style={{ position: "absolute", left: (width() - x(plan().width)) / 2, top: 0, width: x(plan().width), height: y(plan().height) }}>
                <Canvas
                  accessible={false}
                  style={{ position: "absolute", left: 0, top: 0, width: x(plan().width) + t.space[4], height: y(plan().height) + t.space[4] }}
                  draw={(c) => {
                    c.lineCap = c.lineJoin = "round";
                    // The lit ones last, so that no plain line crosses over them.
                    for (const edge of [...plan().edges].sort((a, b) => Number(lit(a.id)) - Number(lit(b.id)))) {
                      const { line, tip } = arrow(edge);
                      c.strokeStyle = ink(lit(edge.id) ? "action" : "outline");
                      c.lineWidth = lit(edge.id) ? t.component.focus.width : 1.5;
                      c.setLineDash(edge.dashed ? [6, 5] : []);
                      c.stroke(line);
                      c.setLineDash([]);
                      c.stroke(tip);
                    }
                  }}
                />
                {plan().edges.map((edge) => (
                  <If when={!!edge.label}>
                    <Text
                      testID={props.id + "-" + edge.id}
                      style={{ ...t.type.caption, position: "absolute", ...(edge.labelAt ? labelAt(edge.labelAt) : {}), color: ink(lit(edge.id) ? "onSelected" : "secondary") }}
                    >
                      {edge.label}
                    </Text>
                  </If>
                ))}
                {plan().nodes.map((node) => (
                  <View style={{ position: "absolute", left: x(node.x), top: y(node.y), width: x(box.w) }}>
                    <Part
                      id={props.id + "-" + node.id}
                      part={node.id}
                      name={node.text}
                      text={node.note ?? ""}
                      link={props.link}
                      sign="corner"
                      corner={t.radius.control}
                      rest={props.loose ? ink("experiment") : tint("tile")}
                      class="items-center justify-center"
                      style={{ height: y(box.h) }}
                    >
                      <Text
                        style={{
                          ...(tight() ? t.type.caption : tool.content),
                          fontWeight: t.weight.medium,
                          color: ink(lit(node.id) ? "onSelected" : "title"),
                        }}
                      >
                        {node.text}
                      </Text>
                      <If when={!!node.note}>
                        <Text style={{ ...t.type.caption, color: ink(lit(node.id) ? "onSelected" : "secondary") }}>{node.note}</Text>
                      </If>
                    </Part>
                  </View>
                ))}
              </View>
            )}
          </Each>
        </If>
      </View>
      </Captioned>
    );
  },
});
