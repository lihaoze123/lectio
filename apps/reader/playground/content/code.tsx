// Code to read. A long line folds two letters inside its own indent, and only its first row
// carries the number, so nothing ever has to be scrolled sideways. A comment that does not
// fit goes below its code whole.
import { Text, View, effect, signal, type JSX, type ViewRef } from "nsh";
import { ink, reduced, t } from "../../src/ui/design/theme";
import { respond } from "../../src/ui/design/motion";
import { scaled } from "../primitives/kit";
import { Part, pieces, type Link } from "../compose/link";
import { Plate } from "./plate";

// A line is a part of the block: text elsewhere can point at it by its id.
export type CodeLine = { id: string; text: string };

export function Code(props: { id: string; title?: string; lines: readonly CodeLine[]; pointed?: string; link?: Link }) {
  // Geist Mono sets every Latin letter 0.6 em wide.
  const letter = () => scaled(t.type.code.fontSize) * 0.6;
  const digits = String(props.lines.length).length;
  const width = signal(0);
  const nodes: Record<string, ViewRef> = {};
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
      <View selectable={!props.link} onLayout={(e) => width.set(e.bounds.size.width)}>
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
            <Line
              link={props.link}
              line={line}
              name={"第 " + (i + 1) + " 行"}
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
          );
        })}
      </View>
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
