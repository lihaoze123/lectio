// A sequence the reader may change. Pick a place, then what stands there. The
// lesson only hears the new sequence and works everything else out again.
import { Text, View, signal, type ViewRef } from "nsh";
import { Action } from "../../src/ui/design/button";
import { respond } from "../../src/ui/design/motion";
import { hit, ink, ring, t, tint, tool } from "../../src/ui/design/theme";
import { scaled } from "../primitives/kit";

const most = 16;

export function EditSequence(props: { id: string; items: readonly string[]; choices: readonly string[]; first: readonly string[]; lit: (part: string) => boolean; change: (items: string[]) => void }) {
  let row: ViewRef | null = null;
  const picked = signal<number | undefined>(undefined);
  const at = () => {
    const i = picked();
    return i === undefined ? undefined : Math.min(i, props.items.length - 1);
  };
  const cell = () => scaled(t.space[48]);
  const pick = (i: number) => {
    picked.set(i);
    row?.focus();
  };
  const put = (text: string) => {
    const i = at();
    if (i !== undefined && props.items[i] !== text) props.change(props.items.map((old, n) => (n === i ? text : old)));
  };
  const add = () => {
    props.change([...props.items, props.choices[0]]);
    pick(props.items.length);
  };
  const drop = () => {
    const i = at();
    if (i === undefined || props.items.length < 2) return;
    props.change(props.items.filter((_, n) => n !== i));
    picked.set(Math.min(i, props.items.length - 2));
  };
  const changed = () => props.items.join("\n") !== props.first.join("\n");
  const keys: Record<string, () => void> = {
    ArrowLeft: () => picked.set(Math.max(0, (at() ?? props.items.length) - 1)),
    ArrowRight: () => picked.set(Math.min(props.items.length - 1, (at() ?? -1) + 1)),
    ArrowUp: () => turn(1),
    ArrowDown: () => turn(-1),
    Backspace: drop,
    Delete: drop,
    Escape: () => picked.set(undefined),
  };
  const turn = (by: number) => {
    const i = at();
    if (i === undefined) return;
    const { choices } = props;
    put(choices[(Math.max(0, choices.indexOf(props.items[i])) + by + choices.length) % choices.length]);
  };
  const tile = (on: boolean) => ({
    width: cell(),
    height: cell(),
    borderRadius: t.radius.control,
    borderCurve: "continuous" as const,
    transitionProperty: "background-color, box-shadow",
    transitionDuration: respond(),
    boxShadow: on ? "inset 0 0 0 " + t.component.focus.width + "px " + ink("action") : "none",
  });
  return (
    <View testID={props.id} style={{ gap: t.gap.paragraph }}>
      <View
        testID={props.id + "-cells"}
        ref={(v) => { row = v; }}
        focusable
        role="radiogroup"
        accessibilityLabel="可以改的一串，左右键选一格，按数字或上下键换"
        onKeyDown={(e) => {
          if (props.choices.includes(e.key)) put(e.key);
          else keys[e.key]?.();
        }}
        class="flex-row flex-wrap self-start"
        style={{ gap: t.space[4], borderRadius: t.radius.control }}
        focusVisibleStyle={{ boxShadow: ring() }}
      >
        <Each of={props.items.map((text, i) => ({ text, i }))} key={({ i }) => String(i)}>
          {(item) => {
            const lit = () => props.lit(String(item().i + 1));
            return (
              <View class="items-center" style={{ gap: t.space[4] }}>
                <View
                  testID={props.id + "-" + (item().i + 1)}
                  role="radio"
                  focusable={false}
                  accessibilityLabel={"第 " + (item().i + 1) + " 次，" + item().text}
                  accessibilityState={{ checked: at() === item().i }}
                  onPress={() => pick(item().i)}
                  class="items-center justify-center"
                  style={{ ...tile(at() === item().i), backgroundColor: lit() ? ink("selected") : tint("tile") }}
                  hoverStyle={{ backgroundColor: ink("hover") }}
                  activeStyle={{ backgroundColor: ink("pressed") }}
                >
                  <Text style={{ ...tool.prompt, fontVariant: "tabular-nums", color: ink("title") }}>{item().text}</Text>
                </View>
                <Text accessible={false} style={{ ...t.type.caption, color: ink("secondary") }}>{item().i + 1}</Text>
              </View>
            );
          }}
        </Each>
      </View>
      {/* Always there, so that nothing under it moves when a place is picked. */}
      <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
        <Text testID={props.id + "-hint"} accessibilityLiveRegion="polite" style={{ ...tool.content, fontVariant: "tabular-nums", color: ink("secondary"), minWidth: scaled(tool.content.fontSize) * 6 }}>
          {at() === undefined ? "点一格来改" : "第 " + (at()! + 1) + " 次换成"}
        </Text>
        <View class="flex-row flex-wrap" style={{ gap: t.space[4] }}>
          {props.choices.map((text) => {
            const off = () => at() === undefined;
            const now = () => !off() && props.items[at()!] === text;
            return (
              <View
                testID={props.id + "-to-" + text}
                role="button"
                focusable={!off()}
                accessibilityLabel={"换成 " + text}
                accessibilityState={{ disabled: off(), selected: now() }}
                onPress={() => put(text)}
                class="items-center justify-center"
                style={{
                  minWidth: hit(t.component.primary.height),
                  height: hit(t.component.primary.height),
                  paddingHorizontal: t.space[8],
                  borderRadius: t.radius.control,
                  borderCurve: "continuous",
                  opacity: off() ? t.state.disabledOpacity : 1,
                  backgroundColor: now() ? ink("selected") : tint("well"),
                }}
                hoverStyle={off() ? {} : { backgroundColor: ink("hover") }}
                activeStyle={off() ? {} : { backgroundColor: ink("pressed") }}
                focusVisibleStyle={{ boxShadow: ring() }}
              >
                <Text style={{ ...t.type.control, fontVariant: "tabular-nums", color: ink(now() ? "onSelected" : "title") }}>{text}</Text>
              </View>
            );
          })}
        </View>
        <Action id={props.id + "-drop"} label="去掉" size="large" accessibilityLabel="去掉这一格" disabled={at() === undefined || props.items.length < 2} onPress={drop} />
        <Action id={props.id + "-add"} label="加一格" size="large" accessibilityLabel="在最后加一格" disabled={props.items.length >= Math.max(most, props.first.length)} onPress={add} />
        <View class="ml-auto">
          <Action
            id={props.id + "-reset"}
            label="恢复原样"
            icon="reset"
            size="large"
            disabled={!changed()}
            onPress={() => {
              picked.set(undefined);
              props.change([...props.first]);
            }}
          />
        </View>
      </View>
    </View>
  );
}
