// A long row of cells. With room it folds, with little it stays one row that is swiped,
// and brings the cell being read to the middle by itself.
import { Scroll, View, effect, signal, untracked, type JSX, type ScrollRef } from "nsh";
import { reduced, ring, scaled, t } from "../../src/ui/design/theme";

export function Strip(props: { id: string; one: boolean; at: number; count: number; children: JSX.Element }) {
  const width = signal(0);
  const each = () => scaled(t.space[48]) + t.space[4];
  const whole = () => props.count * each() - t.space[4];
  let x = 0;
  let scroll: ScrollRef | undefined;
  let was: number | undefined;
  const end = () => Math.max(0, whole() - width());
  const go = (to: number, animated: boolean) => scroll?.scrollTo({ x: Math.max(0, Math.min(end(), to)), animated: animated && !reduced() });
  effect(() => {
    const [at, room, one] = [props.at, width(), props.one];
    untracked(() => {
      if (!one || !room) return (was = undefined);
      const to = Math.max(0, at) * each() + (each() - t.space[4] - room) / 2;
      const first = was === undefined;
      was = at;
      // It opens there. Only a step travels.
      if (first) requestAnimationFrame(() => go(to, false));
      else go(to, true);
    });
  });
  return (
    <View onLayout={(e) => width.set(e.bounds.size.width)}>
      <If when={props.one} else={<View testID={props.id} class="flex-row flex-wrap" style={{ gap: t.space[4] }}>{props.children}</View>}>
        <Scroll
          horizontal
          scrollbar={false}
          fadingEdgeLength={t.space[24]}
          testID={props.id + "-strip"}
          focusable
          focusVisibleStyle={{ boxShadow: ring() }}
          captureKeys={["left", "right"]}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") go(x + (e.key === "ArrowRight" ? 1 : -1) * each(), false);
          }}
          ref={(node) => { scroll = node; }}
          onScroll={(e) => { x = e.offset.x; }}
        >
          <View testID={props.id} class="flex-row" style={{ gap: t.space[4] }}>{props.children}</View>
        </Scroll>
      </If>
    </View>
  );
}
