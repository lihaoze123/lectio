import { View, context, signal, type JSX } from "nsh";
import { Ground, stageOutset } from "../src/ui/design/theme";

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
