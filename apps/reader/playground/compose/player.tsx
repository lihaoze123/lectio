// Lets the steps of a board go on by themselves. It presses "next" for the
// reader, so a lesson needs no clock. Whatever the reader does stops it.
import { Text, View, cleanup, effect, untracked, windowSize, type Signal, type ViewRef } from "nsh";
import { Menu, MenuItem } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { dwell, menuMotion, menuSurface, tempo } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, depth, hit, ink, ring, t } from "../../src/ui/design/theme";

const tempos = [0.5, 1, 1.5, 2];

export function Player(props: {
  id: string;
  /** Which player of the lesson is going on. */
  playing: Signal<string | undefined>;
  /** The step it stands at, and its words. */
  now: number;
  text: string;
  last: boolean;
  first: () => void;
  next: () => void;
}) {
  let node: ViewRef | null = null;
  // Starting over: the lesson has not answered yet, so it still stands at the end.
  let over = false;
  const on = () => props.playing() === props.id;
  const stop = () => {
    if (untracked(on)) props.playing.set(undefined);
  };
  cleanup(stop);
  // Out of sight it would go on for nobody.
  const seen = async () => {
    const at = await node?.measure();
    return !!at && at.pagePosition.y >= 0 && at.pagePosition.y + at.bounds.size.height <= windowSize().height;
  };
  effect(() => {
    if (!on()) return;
    if (props.last) return over ? undefined : void untracked(stop);
    over = false;
    void props.now;
    const timer = setTimeout(async () => {
      const here = await seen();
      if (gone || !untracked(on)) return;
      if (!here) return stop();
      props.next();
    }, dwell(props.text));
    let gone = false;
    cleanup(() => {
      gone = true;
      clearTimeout(timer);
    });
  });
  const press = () => {
    if (on()) return stop();
    const again = props.last;
    over = again;
    // Set first: the picture asks whether it has to wait.
    props.playing.set(props.id);
    // The step in view has been read. What was asked for is the next one.
    (again ? props.first : props.next)();
  };
  return (
    <View ref={(v) => { node = v; }} class="flex-row items-center" style={{ gap: t.space[4] }}>
      <Action
        id={props.id + "-play"}
        icon={on() ? "pause" : props.last ? "reset" : "play"}
        label={on() ? "暂停" : props.last ? "重播" : "播放"}
        iconOnly={compact()}
        size="large"
        swapLabel
        onPress={press}
      />
      <Tempo id={props.id + "-tempo"} />
    </View>
  );
}

// One for the whole app: who wants it slower wants it slower everywhere.
export function Tempo(props: { id: string }) {
  const height = () => hit(t.component.primary.height);
  return (
    <Menu
      align="start"
      margin={t.space[12]}
      offset={t.space[4]}
      popupStyle={{
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        padding: t.space[4],
        backgroundColor: ink("floating"),
        boxShadow: depth("float"),
        ...menuSurface("top left"),
      }}
      {...menuMotion()}
      trigger={
        <View
          testID={props.id}
          role="button"
          accessibilityLabel={"速度，" + tempo() + " 倍"}
          class="items-center justify-center"
          style={{ height: height(), minWidth: t.hit.touch, paddingHorizontal: t.space[8], borderRadius: t.radius.control, borderCurve: "continuous" }}
          hoverStyle={{ backgroundColor: ink("hover") }}
          activeStyle={{ backgroundColor: ink("pressed") }}
          focusVisibleStyle={{ boxShadow: ring() }}
        >
          <Text style={{ ...t.type.control, fontVariant: "tabular-nums", color: ink("body") }}>{tempo() + "×"}</Text>
        </View>
      }
    >
      {tempos.map((n) => (
        <MenuItem
          testID={props.id + "-" + n}
          role="menuitemradio"
          checked={tempo() === n}
          accessibilityLabel={n + " 倍"}
          onSelect={() => tempo.set(n)}
          class="flex-row items-center"
          style={{ minHeight: hit(t.component.button.height), paddingHorizontal: t.space[12], gap: t.gap.intro, borderRadius: t.radius.control, borderCurve: "continuous" }}
          focusStyle={{ backgroundColor: ink("hover") }}
          activeStyle={{ backgroundColor: ink("pressed") }}
        >
          <Text style={{ ...t.type.control, fontVariant: "tabular-nums", flexGrow: 1, color: ink(tempo() === n ? "title" : "body") }}>{n + "×"}</Text>
          <View class="items-center justify-center" style={{ width: t.component.icon.size }}>
            <If when={tempo() === n}>
              <SymbolIcon name="check" active size={t.component.icon.inline} />
            </If>
          </View>
        </MenuItem>
      ))}
    </Menu>
  );
}
