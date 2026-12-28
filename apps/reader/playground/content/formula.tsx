// A formula folds before = and +, never inside a term and never by shrinking.
// The author names the terms, so the lines line up behind the left side.
import { View, signal } from "nsh";
import { Quantity } from "../../src/learning/quantity";
import { t, type } from "../../src/ui/design/theme";
import { scaled } from "../primitives/kit";

export type Term = { id: string; tex: string };

export function Formula(props: { id: string; left: string; terms: readonly Term[] }) {
  const width = signal<number>(t.reader.measure);
  const left = signal(0);
  const line = signal(0);
  // Quantity keeps one em free for the text around an inline formula.
  const room = () => Math.max(1, width() - left() - t.space[4] + scaled(type().body.fontSize));
  return (
    <View testID={props.id} class="flex-row items-start" style={{ gap: t.space[4] }} onLayout={(e) => width.set(e.bounds.size.width)}>
      {/* Each box is centered on the math axis, so a shorter one lies in the middle of the first line. */}
      <View class="justify-center" style={{ minHeight: line() }} onLayout={(e) => left.set(e.bounds.size.width)}>
        <Quantity id={props.id + "-left"} tex={props.left} inlineWidth={t.reader.measure} />
      </View>
      <View class="flex-row flex-wrap flex-1" style={{ columnGap: t.space[4], rowGap: t.gap.inline }}>
        {props.terms.map((term, i) => (
          <View testID={props.id + "-" + term.id} onLayout={i ? undefined : (e) => line.set(e.bounds.size.height)}>
            <Quantity id={props.id + "-" + term.id + "-term"} tex={term.tex} inlineWidth={room()} />
          </View>
        ))}
      </View>
    </View>
  );
}
