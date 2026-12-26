import { effect, fontScale, inputModality, keymap, signal, Text, View, windowSize, type ViewRef } from "nsh";
import { MaterialButton } from "../ui/design/material";
import { Label } from "../ui/design/library";
import { Body, Note } from "../ui/design/type";
import { ink, t } from "../ui/design/theme";
import type { DisplayObject, Reply } from "./behavior";

// Tab follows source order within a long material, even when the next
// target is off screen. At the two ends leave Tab to the host. Defer
// alignment until native focus scrolling has settled on oversized items.
export function orderedFocus(
  count: () => number,
  start = false,
  mask?: () => number,
  hasDetails?: (at: number) => boolean,
) {
  const nodes: ViewRef[] = [];
  const at = signal(-1);
  function move(i: number) {
    // A fully clipped target may not be eligible for native focus. Reveal
    // before transferring it, then align after the focus scroll settles.
    const target = nodes[i];
    if (!target) return;
    if (start) {
      // Report buttons can be separated by many screens of text. Let
      // the native scroll finish before requesting focus on a new row.
      target.reveal({ vertical: "start", animated: false });
      requestAnimationFrame(() => {
        if (inputModality() !== "keyboard") return;
        target.focus();
        requestAnimationFrame(() => target.reveal({ vertical: "start", animated: false }));
      });
      return;
    }
    target.reveal({ vertical: "nearest", animated: false });
    target.focus();
    requestAnimationFrame(() => {
      if (inputModality() !== "keyboard" || at() === i || at() < 0) return;
      target.focus();
    });
  }
  effect(() => {
    const i = at();
    if (i < 0 || i >= count()) return;
    const bindings: Record<string, () => void> = {};
    if (i > 0 && !hasDetails?.(i - 1)) bindings["shift+tab"] = () => move(i - 1);
    if (i + 1 < count() && !hasDetails?.(i)) bindings.tab = () => move(i + 1);
    if (Object.keys(bindings).length)
      return keymap.bind(bindings, { when: "notEditing", repeat: true, forFocus: true });
  });
  function focus(i: number) {
    at.set(i);
    if (inputModality() !== "keyboard") return;
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        const node = nodes[i];
        if (!node || at() !== i || inputModality() !== "keyboard") return;
        const box = await node.measure();
        if (!box || at() !== i || inputModality() !== "keyboard") return;
        const height = windowSize().height - t.component.toolbar.height - t.hit.touch * 2;
        const cover = mask?.() ?? 0;
        if (cover && box.pagePosition.y < t.component.toolbar.height + cover + t.space[8]) {
          node.reveal({ vertical: "center", animated: false });
          return;
        }
        node.reveal({
          vertical: start || box.bounds.size.height >= height ? "start" : "nearest",
          animated: false,
        });
      }),
    );
  }
  // On backward traversal a target earlier in the native tree can gain
  // focus before the previous button reports losing its own focus.
  function leave(index: number) {
    if (at() === index) at.set(-1);
  }
  return { nodes, focus, leave, blur: () => at.set(-1) };
}

// A frozen display supplies positions and text. Only the owning response
// editor may change the reply, including for repeated uses of the same object.
export function MaterialInput(props: {
  id: string;
  material: DisplayObject;
  task: string;
  labels: string[];
  first?: (node: ViewRef) => void;
  active: (index: number) => boolean;
  choose: (index: number) => void;
  immediate?: boolean;
  blocked?: number;
  limit?: number;
  order?: number[];
  repeat?: boolean;
  editing?: number;
  clearance?: () => number;
}) {
  const material = props.material;
  const chain = orderedFocus(() => material.entries.length, false, props.clearance);
  const buttons = chain.nodes;
  const width = signal(0);
  const count = material.entries.length;
  const columns = material.kind === "grid" ? material.columns.length : 1;
  // Do not replace the controls on resize. Change only the arrangement.
  const horizontal = () => columns > 1 && width() >= columns * (t.hit.touch * 3 * fontScale() + t.gap.inline);
  let at = 0;
  const focused = signal(false);
  function move(next: number) {
    at = (next + count) % count;
    buttons[at]?.focus();
    buttons[at]?.reveal({ vertical: "nearest", animated: false });
  }
  // Keep shortcuts local to this copy of the object. Releasing focus returns
  // Home and End to the lecture and leaves other editors' arrow keys alone.
  effect(() => {
    if (!focused()) return;
    return keymap.bind(
      {
        home: () => move(0),
        end: () => move(count - 1),
        down: () => move(at + (horizontal() ? columns : 1)),
        up: () => move(at - (horizontal() ? columns : 1)),
        left: () => move(at - 1),
        right: () => move(at + 1),
      },
      { when: "notEditing", repeat: true, forFocus: true },
    );
  });
  function choose(index: number) {
    if (!props.immediate || inputModality() !== "keyboard") return props.choose(index);
    // An off-screen immediate choice must first be brought back into view.
    const button = buttons[index];
    void button?.measure().then((box) => {
      if (!box || button !== buttons[index] || at !== index) return;
      const y = box.pagePosition.y;
      if (y + box.bounds.size.height <= t.component.toolbar.height || y >= windowSize().height)
        button.reveal({ vertical: "nearest", animated: false });
      else props.choose(index);
    });
  }
  function location(i: number) {
    if (material.kind === "grid") {
      const col = material.columns[i % columns];
      return horizontal() ? col : "行　" + material.rows[Math.floor(i / columns)] + "\n列　" + col;
    }
    return material.kind === "code" ? String(i + 1).padStart(2, "0") : "第 " + (i + 1) + " 步";
  }
  function usage(i: number) {
    if (!props.order) return;
    if (props.repeat) return props.order.filter((n) => n === i).length + " 次";
    return "第 " + (props.order.indexOf(i) + 1) + " 位";
  }
  function name(i: number) {
    return (
      props.labels[i] +
      (props.order && props.active(i) ? (props.repeat ? "，已使用 " : "，已选为") + usage(i) : "") +
      (props.editing === i ? "，正在修改" : "") +
      (props.immediate ? "，确认后立即核对" : "")
    );
  }
  function item(i: number) {
    return (
      <View class={horizontal() ? "flex-1" : ""} style={{ gap: t.gap.label }}>
        <MaterialButton
          id={props.id + "-entry-" + material.entries[i].id}
          label={name(i)}
          task={props.task}
          position={location(i)}
          usage={usage(i)}
          text={material.entries[i].text}
          active={props.active(i)}
          editing={props.editing === i}
          code={material.kind === "code"}
          cell={material.kind === "grid"}
          first={(node) => {
            buttons[i] = node;
            if (!i) props.first?.(node);
          }}
          focused={() => {
            at = i;
            chain.focus(i);
          }}
          press={() => choose(i)}
        />
        <If when={props.blocked === i}>
          <View
            accessibilityLiveRegion="polite"
            ref={(node) => requestAnimationFrame(() => node.reveal({ vertical: "nearest", animated: false }))}
          >
            <Note>{"已选满 " + props.limit + " 项，先取消一项再选"}</Note>
          </View>
        </If>
      </View>
    );
  }
  return (
    <View
      testID={props.id + "-material"}
      style={{ gap: t.gap.inline }}
      onLayout={(e) => width.set(e.bounds.size.width)}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => {
        focused.set(false);
        chain.blur();
      }}
    >
      <Label>{material.title}</Label>
      {material.kind === "grid"
        ? material.rows.map((row, r) => (
            <View style={{ gap: t.gap.label }}>
              <If when={horizontal()}>
                <Label>{row}</Label>
              </If>
              <View class={horizontal() ? "flex-row" : ""} style={{ gap: t.gap.inline }}>
                {Array.from({ length: columns }, (_, c) => item(r * columns + c))}
              </View>
            </View>
          ))
        : material.entries.map((_, i) => item(i))}
    </View>
  );
}

// A set is compared at each source position. An ordered reply is compared
// at each output slot, since assembly may use one location several times.
export function MaterialReview(props: {
  labels: string[];
  title: string;
  expected: number[];
  value?: Reply;
  ordered: boolean;
  correct?: boolean;
}) {
  const mine = () => (Array.isArray(props.value) ? props.value : []);
  const expected = props.expected;
  const count = props.ordered ? Math.max(expected.length, mine().length) : props.labels.length;
  const preview = props.value === undefined;
  function line(i: number) {
    if (props.ordered) {
      const reference = expected[i];
      const actual = () => mine()[i];
      const ok = () => reference === actual();
      return (
        <View style={{ gap: t.gap.label }}>
          <Text style={{ ...t.type.navSelected, color: ink(preview || ok() ? "title" : "error") }}>
            {"第 " +
              (i + 1) +
              " 位　" +
              (preview
                ? props.labels[reference]
                : reference === undefined
                  ? "多出　" + props.labels[actual()]
                  : actual() === undefined
                    ? "缺少这一项"
                    : (ok() ? "正确　" : "你选了　") + props.labels[actual()])}
          </Text>
          <If when={!preview && !ok() && reference !== undefined}>
            <Note>{"应为　" + props.labels[reference]}</Note>
          </If>
        </View>
      );
    }
    const needed = expected.includes(i);
    const selected = () => mine().includes(i);
    const state = () =>
      preview
        ? needed
          ? "应选"
          : "不选"
        : needed
          ? selected()
            ? "选对"
            : "漏选"
          : selected()
            ? "多选"
            : "未选";
    const tone = () => (preview || selected() === needed ? (needed ? "success" : "secondary") : "error");
    return <Text style={{ ...t.type.control, color: ink(tone()) }}>{state() + "　" + props.labels[i]}</Text>;
  }
  return (
    <View selectable style={{ gap: t.gap.inline }}>
      <Body>{(preview ? "参考答案" : props.correct ? "正确" : "需要修正") + "　" + props.title}</Body>
      {Array.from({ length: count }, (_, i) => line(i))}
    </View>
  );
}
