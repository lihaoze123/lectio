import { Text, View, mount, signal } from "nsh";
import { pressing } from "../../src/ui/design/motion";
// A button that switches itself off when it is pressed, as "next" does at the last step.
const off = signal(false), at = signal("");
function P() {
  const tap = pressing(() => (off() ? 0 : 2));
  const press = () => {
    off.set(true);
    setTimeout(async () => at.set(String(await tap.sink.getValue())), 900);
  };
  return (
    <View>
      <View testID="b" {...tap.on} onPress={press} style={{ width: 60, height: 40 }}>
        <View style={{ width: 9, height: 9, transform: [{ translateY: tap.sink }] }} />
      </View>
      <Text testID="at">{at()}</Text>
    </View>
  );
}
mount(() => <P />);
