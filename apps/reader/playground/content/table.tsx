// Up to three columns of words always fit, more only where no cell has to break badly. A wider table is either looked up, one row at
// a time, or compared across, and only the author knows which.
import { Scroll, Text, View, fontScale, signal, type ScrollRef, type TextStyle, type ViewStyle } from "nsh";
import { compact, ink, ring, t, tint, tool, scaled } from "../../src/ui/design/theme";
import { Note } from "../../src/ui/design/type";
import { Part, pieces, slot, type Link } from "../compose/link";
import { joined, many, tr } from "../../src/ui/words";

export type Column = { id: string; name: string; number?: boolean };
export type Line = { id: string; cells: readonly string[] };
type Props = {
  id: string;
  label: string;
  columns: readonly Column[];
  rows: readonly Line[];
  use: "lookup" | "compare";
  link?: Link;
};

// A cell to read is its text. A cell to handle is a part with room around it.
function Cell(props: { of: Props; row: Line; at: number; right?: boolean; id: string; style: ViewStyle & TextStyle; box: ViewStyle }) {
  const link = props.of.link;
  const text = props.row.cells[props.at];
  const column = props.of.columns[props.at];
  const style = () => ({ ...props.style, textAlign: props.right ? ("right" as const) : ("left" as const) });
  if (!link)
    return (
      <Text testID={props.id} style={{ ...style(), ...props.box }}>
        {text}
      </Text>
    );
  const part = props.row.id + "-" + column.id;
  return (
    <View style={props.box}>
      <Part
        id={props.id}
        part={part}
        name={props.row.cells[0] + "，" + column.name}
        text={text}
        link={link}
        sign={props.right ? "left" : "right"}
        class={props.right ? "flex-row items-center justify-end" : "flex-row items-center"}
        style={{ marginHorizontal: -t.space[8], paddingHorizontal: t.space[8], marginVertical: -t.space[8], paddingVertical: t.space[8] }}
      >
        {pieces(text, link.blank?.(part)).map((piece) =>
          typeof piece === "string" ? <Text style={{ ...style(), flexShrink: 1 }}>{piece}</Text> : piece.node(),
        )}
      </Part>
    </View>
  );
}

const head = () => ({ ...t.type.control, color: ink("secondary") });
const cell = (first: boolean) => ({
  ...tool.content,
  fontWeight: first ? t.weight.medium : t.weight.regular,
  fontVariant: "tabular-nums" as const,
  color: ink(first ? "title" : "body"),
});
const rule = () => ({ borderBottomWidth: t.optical.step, borderColor: tint("divider") });
const pad = t.space[12];
const gap = () => (compact() ? t.space[12] : t.space[16]);
// The narrowest a column can be: a short value stays whole, a phrase may fold
// after eight characters, a name of four or more in the head may take two lines.
// A blank is as wide as its answer needs.
const ems = (text: string) =>
  [...text].reduce((sum, c) => sum + (c > "\u2e7f" ? 1 : c === " " ? 0.3 : /[A-Z]/.test(c) ? 0.75 : 0.62), 0);
const least = (props: Props, at: number, whole = false) =>
  Math.ceil(
    Math.max(
      (whole || ems(props.columns[at].name) < 4
        ? Math.ceil(ems(props.columns[at].name))
        : Math.ceil(ems(props.columns[at].name) / 2)) * t.type.control.fontSize,
      ...props.rows.map((r) => {
        const text = r.cells[at];
        const blank = slot.test(text) && (props.link?.blank?.(r.id + "-" + props.columns[at].id)?.width ?? t.space[48] * 2);
        return blank ? blank + ems(text.replace(slot, "")) * tool.content.fontSize : Math.min(8, ems(text)) * tool.content.fontSize;
      }),
    ),
  );

const room = (props: Props, width: number, whole = false) =>
  props.columns.reduce((sum, _, i) => sum + least(props, i, whole), 0) * fontScale() +
    (props.columns.length - 1) * gap() <=
  width;

export function Table(props: Props) {
  const width = signal(0);
  // Words can fold, a blank cannot. None may be out of sight either.
  const blanks = () => props.rows.some((r) => r.cells.some((c) => slot.test(c)));
  const fits = () => (props.columns.length <= 3 && !blanks()) || room(props, width());
  return (
    <View
      testID={props.id}
      role="table"
      accessibilityLabel={props.label}
      onLayout={(e) => width.set(e.bounds.size.width)}
    >
      <If when={width() > 0}>
        <If when={fits()} else={props.use === "lookup" || blanks() ? <Groups {...props} /> : <Pinned {...props} width={width()} />}>
          <Grid {...props} width={width()} />
        </If>
      </If>
    </View>
  );
}

function Grid(props: Props & { width: number }) {
  const box = (i: number) => ({
    flexGrow: 1,
    flexBasis: scaled(least(props, i, room(props, props.width, true))),
    minWidth: 0,
  });
  const row = (cells: readonly string[], id: string, title: boolean) => (
    <View testID={props.id + "-" + id} class={title ? "flex-row items-end" : props.link ? "flex-row items-center" : "flex-row"} style={{ gap: gap(), paddingVertical: title ? t.space[8] : pad, ...rule() }}>
      {props.columns.map((column, i) =>
        title ? (
          <Text style={{ ...head(), ...box(i), textAlign: column.number ? "right" : "left" }}>{cells[i]}</Text>
        ) : (
          <Cell
            of={props}
            row={{ id, cells }}
            at={i}
            right={column.number}
            id={props.id + "-" + id + "-" + column.id}
            style={cell(i === 0 && !slot.test(cells[i]))}
            box={box(i)}
          />
        ),
      )}
    </View>
  );
  return (
    <View selectable={!props.link}>
      {row(props.columns.map((c) => c.name), "head", true)}
      {props.rows.map((r) => row(r.cells, r.id, false))}
    </View>
  );
}

// Looked up on a phone: each row tells its own story under its own name. A single
// row has no name, its first cell is a value like the others.
function Groups(props: Props) {
  return (
    <View selectable={!props.link}>
      {props.rows.map((r, at) => (
        <View
          testID={props.id + "-" + r.id}
          style={{ gap: props.link ? t.gap.label : t.space[4], paddingVertical: pad, ...(at < props.rows.length - 1 ? rule() : {}) }}
        >
          <If when={props.rows.length > 1}>
            <Cell of={props} row={r} at={0} id={props.id + "-" + r.id + "-" + props.columns[0].id} style={cell(true)} box={{}} />
          </If>
          {props.columns.slice(props.rows.length > 1 ? 1 : 0).map((column) => (
            <View class={props.link ? "flex-row items-center" : "flex-row"} style={{ gap: t.space[16] }}>
              <Text style={{ ...head(), lineHeight: tool.content.lineHeight, width: scaled(t.space[48] + t.space[16]) }}>
                {column.name}
              </Text>
              <Cell
                of={props}
                row={r}
                at={props.columns.indexOf(column)}
                id={props.id + "-" + r.id + "-" + column.id}
                style={cell(false)}
                box={{ flex: 1 }}
              />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// Compared on a phone: the names stay, the columns pass beside them. The last
// column in sight is always cut, which says that there is more. Numbers start
// at the left here, or the cut column would look empty.
function Pinned(props: Props & { width: number }) {
  const heights = signal<Record<string, number>>({});
  const measured = (id: string, h: number) => {
    if ((heights()[id] ?? 0) < h) heights.set({ ...heights(), [id]: h });
  };
  const names = () => scaled(t.space[48] + t.space[32]);
  const widest = Math.max(...props.columns.slice(1).map((_, i) => least(props, i + 1)));
  const each = () => Math.max(Math.round((props.width - names()) / 2.4), scaled(widest) + t.space[12]);
  const moved = signal(false);
  let scroll!: ScrollRef;
  let offset = 0;
  const box = (line: Line | undefined, at: number) => {
    const row = line?.id ?? "head";
    const column = props.columns[at];
    const first = at === 0;
    return (
    <View
      testID={line && !props.link ? props.id + "-" + row + "-" + column.id : undefined}
      style={{
        width: first ? names() : each(),
        minHeight: heights()[row] ?? 0,
        paddingRight: first ? t.space[8] : 0,
        paddingLeft: first ? 0 : t.space[12],
        ...rule(),
      }}
    >
      <View
        onLayout={(e) => measured(row, Math.ceil(e.bounds.size.height) + t.optical.step)}
        style={{ paddingVertical: row === "head" ? t.space[8] : pad }}
      >
        {line ? (
          <Cell
            of={props}
            row={line}
            at={at}
            id={props.id + "-" + row + "-" + column.id + (props.link ? "" : "-text")}
            style={cell(first)}
            box={{}}
          />
        ) : (
          <Text style={head()}>{column.name}</Text>
        )}
      </View>
    </View>
  );
  };
  const column = (at: number) => (
    <View>
      {box(undefined, at)}
      {props.rows.map((r) => box(r, at))}
    </View>
  );
  const hidden = () => props.columns.length - 1 - Math.floor((props.width - names()) / each());
  return (
    <View style={{ gap: t.gap.caption }}>
    <Note>{many("lesson.table.more", hidden())}</Note>
      <View class="flex-row">
      {column(0)}
      <Scroll
        horizontal
        class="flex-1"
        testID={props.id + "-scroll"}
        focusable
        accessibilityLabel={joined(props.label, tr("lesson.table.scroll"))}
        focusVisibleStyle={{ boxShadow: ring() }}
        captureKeys={["left", "right"]}
        ref={(node) => {
          scroll = node;
        }}
        onScroll={(e) => {
          offset = e.offset.x;
          moved.set(offset > 0);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          const end = each() * (props.columns.length - 1) - (props.width - names());
          offset = Math.max(0, Math.min(end, offset + (e.key === "ArrowRight" ? each() : -each())));
          scroll.scrollTo({ x: offset, animated: false });
        }}
      >
        <View class="flex-row">{props.columns.slice(1).map((_, i) => column(i + 1))}</View>
      </Scroll>
      <View
        accessible={false}
        style={{
          position: "absolute",
          left: names(),
          top: 0,
          bottom: 0,
          width: t.optical.step,
          pointerEvents: "none",
          backgroundColor: moved() ? tint("outline") : "transparent",
        }}
      />
    </View>
    </View>
  );
}
