import { Text, View, signal, type JSX } from "nsh";
import { Action } from "../src/ui/design/button";
import { Note, Section } from "../src/ui/design/type";
import { ink, stageCorner, stageInset, t, type Shown, scaled } from "../src/ui/design/theme";
import { Stage } from "../src/content/stage";
import { Piece } from "../src/ui/design/piece";
import { Option } from "../src/ui/design/option";

type Cell = { name: string; show?: Shown; disabled?: boolean; on?: boolean; verdict?: "right" | "wrong"; held?: boolean };
const buttons: readonly Cell[] = [
  { name: "静止" },
  { name: "悬停", show: "hover" },
  { name: "按下", show: "active" },
  { name: "焦点", show: "focus" },
  { name: "禁用", disabled: true },
];
const options: readonly Cell[] = [
  { name: "静止" },
  { name: "悬停", show: "hover" },
  { name: "按下", show: "active" },
  { name: "焦点", show: "focus" },
  { name: "选中", on: true },
  { name: "选中且有焦点", on: true, show: "focus" },
  { name: "答对", on: true, verdict: "right" },
  { name: "答错", on: true, verdict: "wrong" },
];
const papers: readonly Cell[] = [
  { name: "静止" },
  { name: "按下", show: "active" },
  { name: "焦点", show: "focus" },
  { name: "拿起", held: true },
  { name: "答对", verdict: "right" },
  { name: "答错", verdict: "wrong" },
];
const nothing = () => {};

// The real controls, each held in one state. A picture to look at: nothing in it
// answers the pointer, takes focus or is read aloud.
export function StateSheet() {
  const width = signal(0);
  const room = () => width() - 2 * stageInset(width());
  const cell = (min: number) => {
    const count = Math.max(1, Math.floor((room() + t.gap.action) / (min + t.gap.action)));
    return Math.floor((room() - (count - 1) * t.gap.action) / count);
  };
  const row = (title: string, cells: readonly Cell[], min: number, draw: (cell: Cell, i: number) => JSX.Element) => (
    <View style={{ gap: t.gap.intro }}>
      <Text style={{ ...t.type.control, color: ink("title") }}>{title}</Text>
      <View class="flex-row flex-wrap" style={{ gap: t.gap.action }}>
        {cells.map((item, i) => (
          <View style={{ width: cell(min), gap: t.gap.inline }}>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>{item.name}</Text>
            {draw(item, i)}
          </View>
        ))}
      </View>
    </View>
  );
  return (
    <Section title="状态">
      <Note>同一控件的各个状态，只供对照，不能操作。</Note>
      <Stage>
        <View
          testID="state-sheet"
          accessibilityElementsHidden
          onLayout={(e) => width.set(e.bounds.size.width)}
          style={{
            pointerEvents: "none",
            gap: t.gap.block,
            padding: stageInset(width()),
            backgroundColor: ink("experiment"),
            borderRadius: stageCorner(width()),
            borderCurve: "continuous",
          }}
        >
          <If when={width() > 0}>
            {(["primary", "danger", "quiet"] as const).map((variant) =>
              row({ primary: "主按钮", danger: "不能恢复的操作", quiet: "普通按钮" }[variant], buttons, 104, (item, i) => (
                <View class="flex-row">
                  <Action
                    id={"state-" + variant + "-" + i}
                    label={variant === "danger" ? "清除记录" : "检查"}
                    icon={variant === "danger" ? undefined : "check"}
                    size="large"
                    variant={variant === "danger" ? "primary" : variant}
                    danger={variant === "danger"}
                    show={item.show}
                    disabled={item.disabled}
                    onPress={nothing}
                  />
                </View>
              )),
            )}
            {row("选项", options, 144, (item, i) => (
              <Option
                id={"state-option-" + i}
                label="换出第 1 页"
                on={!!item.on}
                locked={!!item.verdict}
                verdict={item.verdict}
                show={item.show}
                onChange={nothing}
              />
            ))}
            {row("方块", papers, 96, (item, i) => (
              <View style={{ height: scaled(44) }}>
                <Piece
                  id={"state-paper-" + i}
                  label="页号"
                  place=""
                  box={() => ({ x: 0, y: 0, w: cell(96), h: scaled(44) })}
                  width={width}
                  held={() => !!item.held}
                  locked={() => !!item.verdict}
                  verdict={() => item.verdict}
                  show={item.show}
                  onPress={nothing}
                  onDrag={nothing}
                  onDrop={nothing}
                />
              </View>
            ))}
          </If>
        </View>
      </Stage>
    </Section>
  );
}
