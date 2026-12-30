// Code to read. A long line folds two letters inside its own indent, and only its first row
// carries the number, so nothing ever has to be scrolled sideways. A comment that does not
// fit goes below its code whole.
import { Text, View, createAnimatedValue, effect, signal, untracked, type JSX, type ViewRef } from "nsh";
import { Action } from "../../src/ui/design/button";
import { ink, reduced, t, scaled } from "../../src/ui/design/theme";
import { glide, respond } from "../../src/ui/design/motion";
import { Part, pieces, type Link } from "../compose/link";
import { Plate } from "./plate";
import { Fade } from "./fade";
import { tr } from "../../src/ui/words";

// A line is a part of the block: text elsewhere can point at it by its id.
export type CodeLine = { id: string; text: string };

const tall = () => scaled(t.type.code.lineHeight);
const letterWide = () => scaled(t.type.code.fontSize) * 0.6;
const bodyOf = (line: CodeLine) => /^(.*?)(\s*\/\/.*)?$/.exec(line.text.trimStart())![1];
/** Near enough to choose by, before anything is drawn. */
export function codeHeight(lines: readonly CodeLine[], width: number, few?: number) {
  const all = lines.reduce((sum, line) => {
    const room = width - letterWide() * (String(lines.length).length + line.text.length - line.text.trimStart().length) - t.space[16];
    return sum + Math.max(1, Math.ceil((letterWide() * (bodyOf(line).length + 2)) / Math.max(1, room) - 0.05));
  }, 0);
  return few && all > few + 2 ? few * tall() + t.space[4] + t.hit.touch : all * tall();
}

export function Code(props: { id: string; title?: string; lines: readonly CodeLine[]; pointed?: string; link?: Link; /** With little room it shows this many rows, and moves to the lines that are lit. */ rows?: () => number | undefined }) {
  // Geist Mono sets every Latin letter 0.6 em wide.
  const letter = () => scaled(t.type.code.fontSize) * 0.6;
  const digits = String(props.lines.length).length;
  const width = signal(0);
  const nodes: Record<string, ViewRef> = {};
  const opened = signal(false);
  const spots = signal<Record<string, { y: number; h: number }>>({});
  const whole = () => Math.max(0, ...Object.values(spots()).map((s) => s.y + s.h));
  const few = () => props.rows?.() ?? props.lines.length;
  const long = () => !!props.rows?.() && whole() > (few() + 2) * tall();
  const shut = () => long() && !opened();
  // The middle of what is lit comes to the middle, by whole rows and never past an end.
  const start = () => {
    const lit = props.lines.filter((line) => props.link?.look(line.id) === "lit").map((line) => spots()[line.id]).filter(Boolean);
    if (!lit.length) return 0;
    const middle = (Math.min(...lit.map((s) => s.y)) + Math.max(...lit.map((s) => s.y + s.h))) / 2;
    const top = Math.round((middle - (few() * tall()) / 2) / tall()) * tall();
    return Math.max(0, Math.min(whole() - few() * tall(), top));
  };
  // Where the lines lie is told to the layout, so that a reader of the screen finds them
  // there. What moves is only what is left of the way.
  const from = signal(0);
  const slide = createAnimatedValue(0);
  let was = false;
  let moving = 0;
  const travel = (to: number, left: number) => {
    slide.set(left + to - untracked(from));
    from.set(to);
    const mine = ++moving;
    void glide(slide, 0, "medium").then(({ finished }) => {
      if (finished && mine === moving) moving = 0;
    });
  };
  effect(() => {
    const [to, on] = [shut() ? start() : 0, shut()];
    untracked(() => {
      if (to !== from()) {
        // Folded or opened it is there at once. Only a step travels.
        if (!on || !was) {
          moving = 0;
          from.set(to);
          slide.set(0);
        } else if (moving) {
          const mine = ++moving;
          void slide.stop().then(({ value }) => {
            if (mine === moving) travel(to, value);
          });
        } else travel(to, 0);
      }
      was = on;
    });
  });
  effect(() => {
    const id = props.pointed;
    if (id) nodes[id]?.reveal({ vertical: "nearest", animated: !reduced() });
  });
  // Handled code already lies on a board, so it brings no ground of its own.
  const Ground = props.link ? Bare : Plate;
  return (
    <Ground id={props.id}>
      <If when={!!props.title}>
        <Text style={{ ...t.type.caption, color: ink("secondary"), marginBottom: t.gap.caption }}>{props.title}</Text>
      </If>
      <View style={shut() ? { height: few() * tall(), overflow: "hidden", marginHorizontal: -t.space[12], paddingHorizontal: t.space[12] } : {}}>
      <View selectable={!props.link} onLayout={(e) => width.set(e.bounds.size.width)} style={{ marginTop: -from(), transform: [{ translateY: slide }] }}>
        {props.lines.map((line, i) => {
          const indent = line.text.length - line.text.trimStart().length;
          const [, body, note] = /^(.*?)(\s*\/\/.*)?$/.exec(line.text.trimStart())!;
          const start = () => t.space[16] + Math.round(letter() * indent);
          const folds = () =>
            width() > 0 && letter() * body.length > width() - Math.ceil(letter() * digits) - start();
          const step = () => Math.round(letter() * 2);
          const on = () => props.pointed === line.id;
          const blank = props.link?.blank?.(line.id);
          // A blank makes its row taller, and it may stand in any row.
          const first = signal(0);
          return (
            <View
              onLayout={(e) => {
                const { origin, size } = e.bounds;
                const old = untracked(spots)[line.id];
                if (old?.y !== origin.y || old.h !== size.height) spots.update((all) => ({ ...all, [line.id]: { y: origin.y, h: size.height } }));
              }}
            >
            <Line
              link={props.link}
              line={line}
              name={tr("lesson.part.line", { n: i + 1 })}
              testID={props.id + "-" + line.id}
              on={on()}
              keep={(node) => {
                nodes[line.id] = node;
              }}
            >
              <Text
                accessible={false}
                class="select-none"
                style={{
                  ...t.type.code,
                  width: Math.ceil(letter() * digits),
                  textAlign: "right",
                  // A folded line keeps its number on the first row.
                  alignSelf: folds() || blank ? "flex-start" : undefined,
                  ...(blank && first() ? { lineHeight: first() } : {}),
                  color: ink("secondary"),
                }}
              >
                {i + 1}
              </Text>
              <View
                class="flex-row flex-wrap flex-1"
                style={{ marginLeft: start(), columnGap: folds() || blank ? 0 : step() }}
              >
                <If
                  when={folds() || !!blank}
                  else={<Text style={{ ...t.type.code, maxWidth: "100%", color: ink("title") }}>{body}</Text>}
                >
                  {/* No platform draws a hanging indent, so a folding line is laid out word by word. */}
                  <View class="flex-row flex-wrap w-full" style={{ paddingLeft: step() }}>
                    {body.split(/(?<=\s)(?=\S)/).map((word, at) => (
                      <View
                        class="flex-row items-center"
                        onLayout={blank && !at ? (e) => first.set(e.bounds.size.height) : undefined}
                        style={{ maxWidth: "100%", marginLeft: at ? 0 : -step() }}
                      >
                        {pieces(word, blank).map((piece) =>
                          typeof piece === "string" ? (
                            <Text style={{ ...t.type.code, flexShrink: 1, color: ink("title") }}>
                              {piece.replace(/ /g, "\u00a0")}
                            </Text>
                          ) : (
                            piece.node()
                          ),
                        )}
                      </View>
                    ))}
                  </View>
                </If>
                <If when={!!note}>
                  <Text style={{ ...t.type.code, maxWidth: "100%", color: ink("secondary") }}>{note?.trim()}</Text>
                </If>
              </View>
            </Line>
            </View>
          );
        })}
      </View>
      <If when={shut() && from() > 0}><Fade side="top" /></If>
      <If when={shut() && from() < whole() - few() * tall()}><Fade side="bottom" /></If>
      </View>
      <If when={long()}>
        <View class="self-start" style={{ marginTop: t.space[4], marginLeft: -t.space[8] }}>
          <Action id={props.id + "-whole"} snug expanded={opened()} label={opened() ? tr("lesson.code.fold") : tr("lesson.code.whole", { n: props.lines.length })} onPress={() => opened.set(!opened())} />
        </View>
      </If>
    </Ground>
  );
}

const row = () => ({ marginHorizontal: -t.space[8], paddingHorizontal: t.space[8] });
function Line(props: {
  testID: string;
  line: CodeLine;
  name: string;
  link?: Link;
  on: boolean;
  keep: (node: ViewRef) => void;
  children: JSX.Element;
}) {
  if (props.link)
    return (
      <Part
        id={props.testID}
        part={props.line.id}
        name={props.name}
        text={props.line.text.trim()}
        link={props.link}
        class="flex-row items-center"
        style={{ marginHorizontal: -t.space[12], paddingHorizontal: t.space[12] }}
      >
        {props.children}
      </Part>
    );
  return (
    <View
      testID={props.testID}
      accessibilityState={{ selected: props.on }}
      copyText={props.line.text}
      ref={props.keep}
      class="flex-row"
      style={{
        ...row(),
        borderRadius: t.radius.small,
        borderCurve: "continuous",
        backgroundColor: props.on ? ink("selected") : "transparent",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
    >
      {props.children}
    </View>
  );
}
function Bare(props: { id: string; children: JSX.Element }) {
  return <View testID={props.id}>{props.children}</View>;
}
