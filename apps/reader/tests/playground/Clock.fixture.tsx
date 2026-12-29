// Steps on a clock, where nothing moves in the second. It writes down every place the clock has been.
import { Text, View, effect, mount, signal, untracked } from "nsh";
import { Button } from "nsh/base";
import { Window } from "nsh/desktop";
import { clock } from "../../playground/compose/timeline";

function Clock() {
  const been = signal<number[]>([]);
  const it = clock({ id: "it", count: () => 4, from: 0, words: () => "", tell: () => {}, playing: signal<string | undefined>(undefined), seen: async () => true });
  it.join("picture", () => [{ lasts: 0 }, { lasts: 200 }, { lasts: 0 }, { lasts: 200 }]);
  effect(() => {
    const at = it.here();
    untracked(() => been.update((all) => [...all, at]));
  });
  return (
    <View>
      <Button testID="next" onPress={it.next}><Text>next</Text></Button>
      <Text testID="been">{been().join(" ")}</Text>
    </View>
  );
}
mount(() => <Window id="main">{Clock}</Window>);
