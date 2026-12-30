import { Text } from "nsh";
import { Menu } from "../../src/ui/design/floating";
import { tempo } from "../../src/ui/design/motion";
import { Tap } from "../../src/ui/design/tap";
import { hit, ink, t } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";

const tempos = [0.5, 1, 1.5, 2];

// One for the whole app: who wants it slower wants it slower everywhere.
export function Tempo(props: { id: string }) {
  return (
    <Menu
      groups={[tempos.map((n) => ({ id: props.id + "-" + n, title: n + "×", label: tr("lesson.play.times", { n }), on: tempo() === n, run: () => tempo.set(n) }))]}
      trigger={
        <Tap
          id={props.id}
          popup
          label={tr("lesson.play.speed", { n: tempo() })}
          class="items-center justify-center"
          style={{ height: hit(t.component.primary.height), minWidth: t.hit.touch, paddingHorizontal: t.space[8] }}
        >
          <Text style={{ ...t.type.control, fontVariant: "tabular-nums", color: ink("body") }}>{tempo() + "×"}</Text>
        </Tap>
      }
    />
  );
}
