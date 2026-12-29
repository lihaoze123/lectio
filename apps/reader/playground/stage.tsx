import { View, context, signal, type JSX } from "nsh";
import { Ground, ink, stageCorner, stageInset, stageOutset, t } from "../src/ui/design/theme";

// A context hands over a snapshot, so it carries the reader, not the number.
export const Room = context<() => number>(() => 0);

// The panel reaches past the text by exactly its own inset, so what is inside
// starts on the same line as the paragraphs. Without room it keeps their width.
export function Stage(props: { children: JSX.Element }) {
  const room = Room();
  const column = signal(0);
  return (
    <View onLayout={(e) => column.set(e.bounds.size.width)}>
      <View style={{ marginHorizontal: -stageOutset(column(), room()) }}>
        <Ground.Provider value="experiment">{props.children}</Ground.Provider>
      </View>
    </View>
  );
}

// A gray panel that hands its room to what stands in it.
export function Panel(props: { id: string; children: (width: () => number) => JSX.Element }) {
  const width = signal(0);
  const inset = () => stageInset(width());
  return (
    <Stage>
      <View
        testID={props.id}
        selectable={false}
        onLayout={(e) => width.set(e.bounds.size.width)}
        style={{
          backgroundColor: ink("experiment"),
          borderRadius: stageCorner(width()),
          borderCurve: "continuous",
          gap: t.gap.action,
          padding: inset(),
        }}
      >
        <If when={width() > 0}>{props.children(() => Math.max(0, width() - 2 * inset()))}</If>
      </View>
    </Stage>
  );
}
