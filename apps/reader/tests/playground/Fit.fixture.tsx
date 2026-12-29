// Two long rows on a small screen, one of which its author wants to see whole.
import { Text, View, mount } from "nsh";
import { Window } from "nsh/desktop";
import { fit } from "../../playground/compose/fit";
import "../../playground/compose/views";

const items = Array.from({ length: 60 }, (_, i) => ({ id: String(i + 1), text: String(i) }));
const pictures = () => ["one", "two"].map((id) => ({ id, now: "", thing: { kind: "sequence", id, items } as never }));
function Rows(props: { keep?: string; name: string }) {
  const it = fit({ width: () => 300, inset: () => 16, foot: 96, keep: () => props.keep, pictures });
  return <Text testID={props.name}>{["one", "two"].map((id) => it.rows(id) ?? "整个").join() + " " + it.held()}</Text>;
}
mount(() => <Window id="main">{() => <View><Rows name="all" /><Rows name="kept" keep="two" /></View>}</Window>);
