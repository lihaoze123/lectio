import { orderedFocus } from "./composition";
import { pressBoundary } from "./press-boundary";
import check from "../ui/icons/check.svg";
import {
  type ViewRef,
  Image,
  Text,
  View,
  signal,
  inputModality,
  windowSize,
  keyboardFrame,
  safeAreaInsets,
  fontScale,
} from "nsh";
import { Button } from "nsh/base";
import { Action } from "../ui/design/button";
import { Label, motion } from "../ui/design/library";
import { FlowText, textRuns, Note } from "../ui/design/type";
import { ink, ring, t, type } from "../ui/design/theme";
import { edgeName, nodeName, sameEdge, type Connections, type Part, type Reply } from "./behavior";

type Spatial = Extract<Part, { kind: "place" | "classify" | "mark" | "connect" }>;
type Task = { first?: (node: ViewRef) => void; id: string; value: Reply; set: (value: Reply) => void };

// Pinned context should never replace the controls it describes. Keep long
// targets in the same scroll as the choices. A keyboard's native focus scroll
// can hide content under a sticky sibling. Only pin when the active group
// also keeps the focused choice clear of the header.
export function taskPrompt(tracksFocus = false) {
  const height = signal(0);
  const safe = safeAreaInsets();
  function position() {
    const usable =
      windowSize().height - safe().top - Math.max(safe().bottom, keyboardFrame().height) - 3 * t.hit.touch;
    return height() > 0 && height() <= usable / 3 && (tracksFocus || inputModality() !== "keyboard")
      ? ("sticky" as const)
      : ("relative" as const);
  }
  return {
    position,
    clearance: () => (position() === "sticky" ? height() : 0),
    measure: (size: number) => height.set(size),
  };
}
function lengthy(name: string) {
  return name.length > 24 || name.includes("\n");
}

function edited(v: Reply): number[] {
  return Array.isArray(v) ? v : [];
}
// An assignment belongs to its object (or slot). Never infer identity from
// display text. Removing one assignment must not shift its neighbours.
function Assignment(
  props: Task & { p: Extract<Spatial, { kind: "place" | "classify" }> | Extract<Part, { kind: "match" }> },
) {
  const p = props.p;
  const prompt = taskPrompt(true);
  const guard = pressBoundary();
  const matching = p.kind === "match";
  const placing = p.kind === "place";
  const names = matching ? p.left : placing ? p.slots : p.items,
    options = matching ? p.right : placing ? p.items : p.categories;
  // Fit a full row of buttons, including the owner of each right-hand
  // choice. Reserve that space before selection so the next tap stays put.
  const available = signal(0);
  const phrases = matching && options.some((item) => Array.from(item).length > 6 || item.includes("\n"));
  function pairWidth() {
    if (!matching || !available()) return;
    const minimum = (phrases ? 8 * t.hit.touch : 5 * t.space[32]) * fontScale();
    const gap = t.space[8];
    const cols = Math.max(1, Math.min(options.length, Math.floor((available() + gap) / (minimum + gap))));
    return Math.floor((available() + gap) / cols) - gap;
  }
  const values = () => edited(props.value);
  const initial = names.findIndex((_, i) => (values()[i] ?? -1) < 0);
  const current = signal(initial < 0 ? 0 : initial);
  const filled = () => values().filter((v) => v >= 0).length;
  const selected = () => values()[current()] ?? -1;
  let anchor: ViewRef | undefined;
  let header: ViewRef | undefined;
  // Native focus scrolling aligns a previous choice to the very top on
  // Shift+Tab. Re-centre only if it actually passes under the pinned prompt.
  const safe = safeAreaInsets();
  let focused: ViewRef | undefined;
  function follow(node: ViewRef) {
    focused = node;
    // The native scroll-to-focus runs after the focus event. A sticky
    // header's measured layout frame does not include its pinned offset.
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        if (!header || node !== focused || inputModality() !== "keyboard" || prompt.position() !== "sticky")
          return;
        const [target, pin] = await Promise.all([node.measure(), header.measure()]);
        if (!target || !pin || focused !== node || inputModality() !== "keyboard") return;
        const top = Math.max(safe().top + t.component.toolbar.height, pin.pagePosition.y);
        if (target.pagePosition.y < top + pin.bounds.size.height + t.space[4])
          node.reveal({ vertical: "center", animated: false });
      }),
    );
  }
  let lastPick = -1;
  let changed = 0;
  function revisit(i: number, explicit: boolean) {
    const wasLong = lengthy(names[current()]);
    current.set(i);
    const key = inputModality() === "keyboard";
    requestAnimationFrame(() => {
      if (key) header?.focus();
      if (key || wasLong || lengthy(names[i])) anchor?.reveal({ vertical: "start", animated: false });
      else if (explicit) anchor?.reveal({ vertical: "nearest", animated: false });
    });
  }
  const undo: { at: number; values: number[] }[] = [];
  function save(next: number[]) {
    undo.push({ at: current(), values: names.map((_, i) => values()[i] ?? -1) });
    if (undo.length > 64) undo.shift();
    props.set(next.every((v) => v < 0) ? null : next);
  }
  function pick(i: number) {
    if (guard.blocked()) return;
    const idx = current();
    // A repeated release must not apply to the next object on auto-advance.
    if (i >= 0 && i === lastPick && Date.now() - changed < 2 * t.motion.normal) return;
    lastPick = -1;
    const next = names.map((_, k) => values()[k] ?? -1);
    if (i === next[idx]) return;
    const other = (placing || matching) && i >= 0 ? next.indexOf(i) : -1;
    if (other >= 0) next[other] = next[idx];
    next[idx] = i;
    save(next);
    if (i < 0) return revisit(idx, true);
    const hole = next.indexOf(-1, matching ? 0 : idx + 1);
    const open = hole >= 0 ? hole : next.indexOf(-1);
    if (open >= 0) {
      changed = Date.now();
      lastPick = i;
      revisit(open, false);
    }
  }
  const brief = () =>
    windowSize().height < t.window.short && (lengthy(names[current()]) || lengthy(options[selected()] ?? ""));
  const assignment = () => names[current()] + (selected() < 0 ? "" : " → " + options[selected()]);
  function owner(i: number) {
    const slot = values().indexOf(i);
    if (slot < 0) return "";
    if (slot === current()) return "第 " + (slot + 1) + " 项";
    return selected() < 0 ? "从第 " + (slot + 1) + " 项移入" : "与第 " + (slot + 1) + " 项交换";
  }
  function hint(i: number) {
    const slot = values().indexOf(i);
    if ((!placing && !matching) || slot < 0 || slot === current()) return "";
    return (selected() < 0 ? "移自" : "交换") + "「" + names[slot] + "」";
  }
  return (
    <View onTouchStartCapture={guard.start} style={{ gap: t.gap.intro }}>
      <View
        ref={(node) => {
          anchor = node;
        }}
        style={{ gap: t.space[4] }}
      >
        <If when={brief()}>
          <FlowText text={assignment()} color="title" />
        </If>
        <View
          ref={(node) => {
            header = node;
            props.first?.(node);
          }}
          onLayout={(e) => prompt.measure(e.bounds.size.height)}
          testID={props.id + "-target"}
          focusable
          accessibilityLiveRegion="polite"
          focusVisibleStyle={{ boxShadow: ring() }}
          style={{
            position: prompt.position(),
            top: 0,
            backgroundColor: ink("canvas"),
            paddingVertical: t.space[8],
            gap: t.gap.label,
          }}
        >
          <If
            when={brief()}
            else={
              <View style={{ gap: t.gap.label }}>
                <Label>
                  {(matching
                    ? "第 " + (current() + 1) + " 项　已配 "
                    : placing
                      ? "位置 " + (current() + 1) + "　已放 "
                      : "第 " + (current() + 1) + " 项　已分 ") +
                    filled() +
                    " / " +
                    names.length}
                </Label>
                <Text role="header" style={{ ...t.type.navSelected, color: ink("title") }}>
                  {assignment()}
                </Text>
              </View>
            }
          >
            <Text role="header" style={{ ...t.type.navSelected, color: ink("title"), numberOfLines: 1 }}>
              {"第 " +
                (current() + 1) +
                " 项　…" +
                Array.from(names[current()]).slice(-8).join("") +
                (selected() < 0 ? "" : "　配…" + Array.from(options[selected()]).slice(-4).join(""))}
            </Text>
          </If>
        </View>
        <View
          class="flex-row flex-wrap"
          style={{ gap: t.space[8] }}
          onLayout={matching ? (e) => available.set(e.bounds.size.width) : undefined}
        >
          {options.map((item, i) => (
            <Option
              id={props.id + "-choice-" + i}
              text={item}
              follow={follow}
              pairing={matching}
              width={pairWidth()}
              stacked={phrases || (matching && (pairWidth() ?? 0) < t.space[32] * 6 * fontScale())}
              source={
                matching
                  ? owner(i)
                  : placing
                    ? hint(i)
                      ? (selected() < 0 ? "移自 " : "交换 ") + (values().indexOf(i) + 1)
                      : ""
                    : undefined
              }
              label={names[current()] + "，" + item + "，" + hint(i)}
              compact
              mark
              active={selected() === i}
              select={() => pick(i)}
            />
          ))}
        </View>
      </View>
      <View class="flex-row flex-wrap">
        <Action
          id={props.id + "-remove"}
          label={matching ? "取消当前配对" : placing ? "移出当前位置" : "撤销当前分类"}
          disabled={selected() < 0}
          onPress={() => pick(-1)}
        />
        <If when={filled() >= 0 && undo.length > 0}>
          <Action
            id={props.id + "-undo"}
            blocked={guard.blocked}
            label="撤回一步"
            onPress={() => {
              const prev = undo.pop();
              if (prev) {
                lastPick = -1;
                // The pinned short prompt already identifies the restored row.
                // Scrolling here would place another button under a second tap.
                revisit(prev.at, false);
                props.set(prev.values.some((n) => n >= 0) ? prev.values : null);
              }
            }}
          />
        </If>
      </View>
      <View style={{ gap: t.gap.label }}>
        {names.map((name, i) => (
          <Option
            id={props.id + "-row-" + i}
            compact
            text={
              (placing || matching || lengthy(name) ? i + 1 + "　" : "") +
              name +
              (lengthy(name) ? "\n" : "　") +
              ((values()[i] ?? -1) < 0
                ? matching
                  ? "待配对"
                  : placing
                    ? "待放置"
                    : "待分类"
                : (matching ? "配对　" : "→ ") + options[values()[i]])
            }
            label={name + "，" + (options[values()[i]] ?? "待选") + "，点按修改"}
            active={current() === i}
            select={() => {
              if (guard.blocked()) return;
              lastPick = -1;
              revisit(i, true);
            }}
          />
        ))}
      </View>
    </View>
  );
}

function MarkText(props: Task & { p: Extract<Spatial, { kind: "mark" }> }) {
  const marks = () => edited(props.value);
  const ambiguous =
    new Set(props.p.segments.map((text) => text.trim().normalize("NFC"))).size < props.p.segments.length;
  // Long excerpts own a separate full-text button and paging controls.
  // Leave these in native order between their neighbouring mark targets.
  const order = orderedFocus(
    () => props.p.segments.length,
    false,
    undefined,
    (i) => longLabel(props.p.segments[i]),
  );
  function change(i: number) {
    const next = marks().includes(i) ? marks().filter((n) => n !== i) : [...marks(), i];
    props.set(next.length ? next : null);
  }
  return (
    <View style={{ gap: t.gap.inline }}>
      <Label>{"已标 " + marks().length + " 处，再点可取消"}</Label>
      <View class="flex-row flex-wrap" style={{ gap: t.space[4] }}>
        {props.p.segments.map((text, i) => (
          <Option
            compact
            mark
            focused={() => order.focus(i)}
            blurred={() => order.leave(i)}
            buttonRef={(node) => {
              order.nodes[i] = node;
              if (!i) props.first?.(node);
            }}
            number={i + 1}
            numbered={ambiguous}
            id={props.id + "-mark-" + i}
            text={text}
            label={"第 " + (i + 1) + " 处，" + text}
            active={marks().includes(i)}
            select={() => change(i)}
          />
        ))}
      </View>
    </View>
  );
}

type Network = Extract<Spatial, { kind: "connect" }>;
function compactNode(p: Network, i: number) {
  const label = nodeName(p, i);
  if (!longLabel(label)) return label;
  const text = p.nodes[i].replace(/[\u202a-\u202e\u2066-\u2069]/gu, "");
  return "节点 " + (i + 1) + "「\u2068" + excerpt(text, 10) + "\u2069」";
}
function Connect(props: Task & { p: Extract<Spatial, { kind: "connect" }> }) {
  const p = props.p;
  const issue = signal(-1);
  const buttons = new Map<string, ViewRef>();
  function restore(id: string) {
    if (inputModality() !== "keyboard") return;
    requestAnimationFrame(() => {
      const node = buttons.get(id);
      node?.focus();
      node?.reveal({ vertical: "nearest", animated: false });
    });
  }
  const value = (): Connections => (props.value as Connections | null) ?? { edges: [] };
  const source = () => value().from;
  const edges = () => value().edges;
  const error = signal("");
  let status: ViewRef | undefined;
  function reject(message: string) {
    error.set(message);
    requestAnimationFrame(() => status?.reveal({ vertical: "nearest", animated: false }));
  }
  const endpoint = (i: number) => compactNode(p, i);
  function update(links: number[][], from?: number) {
    issue.set(-1);
    error.set("");
    props.set(links.length || from !== undefined ? { edges: links, from } : null);
  }
  function tap(i: number) {
    const at = source();
    if (at === undefined) {
      if (edges().length >= 16) {
        reject("最多连接 16 对，请先移除一条。");
        return;
      }
      update(edges(), i);
      return;
    }
    if (at === i) {
      update(edges());
      return;
    }
    const edge = [at, i];
    if (edges().some((e) => sameEdge(p, edge, e))) {
      reject("已有这条连接，请换一个终点或取消。");
      return;
    }
    update([...edges(), edge]);
  }
  function reverse(i: number) {
    const rev = edges()[i].slice().reverse();
    if (edges().some((e) => sameEdge(p, rev, e))) {
      issue.set(i);
      return;
    }
    update(
      edges().map((e, k) => (k === i ? rev : e)),
      source(),
    );
    restore("r" + rev.join(":"));
  }
  function remove(i: number) {
    const links = edges().filter((_, n) => n !== i);
    const next = links[Math.min(i, links.length - 1)];
    update(links, source());
    restore(next ? "d" + next.join(":") : "first");
  }
  return (
    <View style={{ gap: t.gap.inline }}>
      <View style={{ gap: t.gap.inline }}>
        <Label>{p.directed ? "有向连接，先选起点再选终点" : "无向连接，依次选择两端"}</Label>
        <View class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
          {p.nodes.map((_, i) => (
            <Option
              buttonRef={(node) => {
                if (!i) {
                  buttons.set("first", node);
                  props.first?.(node);
                }
              }}
              id={props.id + "-node-" + i}
              compact
              number={i + 1}
              text={nodeName(p, i)}
              active={source() === i}
              select={() => tap(i)}
            />
          ))}
        </View>
      </View>
      <View
        ref={(node) => {
          status = node;
        }}
        accessibilityLiveRegion="polite"
      >
        <If when={error() || source() !== undefined || edges().length}>
          <Label>
            {error() ||
              (source() !== undefined
                ? "从 " + endpoint(source()!) + (p.directed ? " 出发，选择终点" : " 连接到另一点")
                : "已连 " + edges().length + " 条")}
          </Label>
        </If>
      </View>
      <If when={source() !== undefined}>
        <View class="self-start">
          <Action id={props.id + "-cancel"} label="取消选择" onPress={() => update(edges())} />
        </View>
      </If>
      <Each of={edges()} key={(edge) => edge.join(":")}>
        {(edge, i) => (
          <View class="flex-row flex-wrap items-center" style={{ gap: t.space[4] }}>
            <FlowText text={edgeName(p, edge(), endpoint)} color="title" />
            <View class="flex-row">
              <If when={p.directed}>
                <Action
                  id={props.id + "-reverse-" + i()}
                  buttonRef={(node) => {
                    buttons.set("r" + edge().join(":"), node);
                  }}
                  label="反向"
                  accessibilityLabel={"反转 " + edgeName(p, edge(), endpoint)}
                  onPress={() => reverse(i())}
                />
              </If>
              <Action
                id={props.id + "-remove-" + i()}
                buttonRef={(node) => {
                  buttons.set("d" + edge().join(":"), node);
                }}
                label="移除"
                accessibilityLabel={"移除 " + edgeName(p, edge(), endpoint)}
                onPress={() => remove(i())}
              />
            </View>
            <If when={issue() === i()}>
              <View
                accessibilityLiveRegion="polite"
                ref={(node) =>
                  requestAnimationFrame(() => node.reveal({ vertical: "nearest", animated: false }))
                }
              >
                <Note>反向连接已经存在。</Note>
              </View>
            </If>
          </View>
        )}
      </Each>
    </View>
  );
}

export function RelationEditor(props: Task & { part: Spatial | Extract<Part, { kind: "match" }> }) {
  const p = props.part;
  if (p.kind === "mark")
    return <MarkText p={p} first={props.first} id={props.id} set={props.set} value={props.value} />;
  if (p.kind === "connect")
    return <Connect p={p} first={props.first} id={props.id} set={props.set} value={props.value} />;
  return <Assignment p={p} first={props.first} id={props.id} set={props.set} value={props.value} />;
}

export function RelationFeedback(props: { id: string; part: Spatial; value: Reply }) {
  const p = props.part;
  const rows = (): { ok: boolean | undefined; text: string; correction?: string }[] => {
    const a = edited(props.value);
    if (p.kind === "mark") {
      return p.segments.map((s, i) => {
        const selected = a.includes(i),
          required = p.answer.includes(i);
        const status = selected ? (required ? "标对" : "多标") : required ? "漏标" : "";
        return {
          ok: status ? selected && required : undefined,
          text: i + 1 + "　" + (status ? status + "　" : "") + s,
        };
      });
    }
    if (p.kind === "connect") {
      const labels = p.nodes.map((_, i) => compactNode(p, i));
      const edge = (e: number[]) => edgeName(p, e, (i) => labels[i]);
      const links = (props.value as Connections).edges;
      const missing = p.answer.filter((e) => !links.some((x) => sameEdge(p, x, e)));
      const assigned = links.map((e) => {
        const ok = p.answer.some((x) => sameEdge(p, x, e));
        const rev = !ok && p.directed ? missing.findIndex((x) => x[0] === e[1] && x[1] === e[0]) : -1;
        if (rev >= 0) {
          const [expected] = missing.splice(rev, 1);
          return {
            ok: false,
            text: "方向反了　" + edge(e),
            correction: "应为 " + edge(expected),
          };
        }
        return { ok, text: (ok ? "正确" : "多连") + "　" + edge(e) };
      });
      return [...assigned, ...missing.map((e) => ({ ok: false, text: "漏连　" + edge(e) }))];
    }
    const names = p.kind === "place" ? p.slots : p.items,
      options = p.kind === "place" ? p.items : p.categories;
    return names.map((item, i) => {
      const ok = a[i] === p.answer[i];
      if (lengthy(item)) {
        return {
          ok,
          text:
            "第 " +
            (i + 1) +
            " 项　" +
            (ok ? "正确　" : "你选了") +
            options[a[i]] +
            (ok ? "" : "，应为" + options[p.answer[i]]),
          correction: item,
        };
      }
      return {
        ok,
        text: (ok ? "正确" : "需改") + "　" + item + " → " + options[a[i]],
        correction: ok ? "" : "应为 " + options[p.answer[i]],
      };
    });
  };
  const targets = new Map<number, ViewRef>();
  const errors = () => rows().flatMap((r, i) => (r.ok === false ? [i] : []));
  let findFirst: ViewRef | undefined;
  const orderedErrors = orderedFocus(() => (p.kind === "mark" ? errors().length : 0), true);
  function reviewError(i: number) {
    const target = targets.get(i);
    target?.reveal({ vertical: "start", animated: false });
    requestAnimationFrame(() => {
      target?.focus();
      requestAnimationFrame(() => target?.reveal({ vertical: "start", animated: false }));
    });
  }
  const report = () => {
    const errors = rows().filter((r) => r.ok === false);
    if (p.kind === "place" || p.kind === "classify") {
      const names = p.kind === "place" ? p.slots : p.items;
      const first = rows().findIndex((r) => !r.ok);
      return (
        names.length -
        errors.length +
        " / " +
        names.length +
        " 正确" +
        (first < 0 ? "" : "，先看" + (lengthy(names[first]) ? "第 " + (first + 1) + " 项" : names[first]))
      );
    }
    if (p.kind === "mark") return !errors.length ? "全部标对" : errors.length + " 处需要核对";
    return errors.length ? errors.length + " 条连线需要核对" : "全部连对";
  };
  const ordered = () => {
    const all = rows();
    if (p.kind === "mark") return all;
    return [...all.filter((r) => !r.ok), ...all.filter((r) => r.ok)];
  };
  return (
    <View style={{ gap: t.gap.inline }} accessibilityLiveRegion="polite">
      <Text role="header" style={{ ...t.type.navSelected, color: ink("title") }}>
        {report()}
      </Text>
      {p.kind === "connect" && p.nodes.some((_, i) => longLabel(nodeName(p, i))) ? (
        <View style={{ gap: t.gap.label }}>
          <Label>核对节点原文</Label>
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            {p.nodes.map((_, i) =>
              longLabel(nodeName(p, i)) ? (
                <FullText id={props.id + "-source-" + i} text={nodeName(p, i)} number={i + 1} />
              ) : null,
            )}
          </View>
        </View>
      ) : null}
      <If when={p.kind === "mark" && errors().length}>
        <View class="flex-row flex-wrap" style={{ gap: t.gap.label }}>
          <Each of={errors()}>
            {(index, n) => (
              <Action
                id={props.id + "-find-mark" + (n() ? "-" + index() : "")}
                buttonRef={(node) => {
                  if (!n()) findFirst = node;
                }}
                label={(n() ? "" : "查看") + "第 " + (index() + 1) + " 处"}
                accessibilityLabel={
                  "查看第 " +
                  (index() + 1) +
                  " 处，" +
                  (edited(props.value).includes(index()) ? "多标" : "漏标")
                }
                onPress={() => reviewError(index())}
              />
            )}
          </Each>
        </View>
      </If>
      <Each of={ordered()}>
        {(r, i) => (
          <View
            style={{ gap: t.gap.label }}
            ref={(node) => {
              if (p.kind === "mark" && !p.segments.some(lengthy)) targets.set(i(), node);
            }}
            focusable={p.kind === "mark" && r().ok === false && !p.segments.some(lengthy)}
          >
            <If when={p.kind === "mark" && r().ok === false && p.segments.some(lengthy)}>
              <View class="self-start">
                <Action
                  onFocusIn={() => orderedErrors.focus(errors().indexOf(i()))}
                  onFocusOut={() => orderedErrors.leave(errors().indexOf(i()))}
                  id={props.id + "-mark-next-" + i()}
                  buttonRef={(node) => {
                    targets.set(i(), node);
                    orderedErrors.nodes[errors().indexOf(i())] = node;
                  }}
                  label={
                    i() === errors()[errors().length - 1]
                      ? "回到核对位置"
                      : "下一处　" + (errors()[errors().indexOf(i()) + 1] + 1) + " →"
                  }
                  onPress={() => {
                    const next = errors()[errors().indexOf(i()) + 1];
                    if (next !== undefined) return reviewError(next);
                    findFirst?.reveal({ vertical: "center", animated: false });
                    findFirst?.focus();
                  }}
                />
              </View>
            </If>
            <FlowText text={r().text} color={r().ok === undefined ? "body" : r().ok ? "success" : "error"} />
            <If when={r().correction}>
              <Note>{r().correction}</Note>
            </If>
          </View>
        )}
      </Each>
    </View>
  );
}

// Keep the press target bounded even if the author supplies an entire
// document as a label. Inspecting its pages must never edit the answer.
function longLabel(value: string) {
  return value.length > 448 || value.split("\n", 26).length > 24;
}
function excerpt(value: string, count = 32) {
  const chars = Array.from(value);
  return (chars.slice(0, count).join("") + " … " + chars.slice(-Math.min(count, 18)).join("")).replace(
    /\s+/g,
    " ",
  );
}
type OptionProps = {
  id: string;
  number?: number;
  text: string;
  label?: string;
  active: boolean;
  select: () => void;
  compact?: boolean;
  mark?: boolean;
  right?: string;
  ordinal?: boolean;
  numbered?: boolean;
  editing?: boolean;
  source?: string;
  pairing?: boolean;
  width?: number;
  stacked?: boolean;
  buttonRef?: (node: ViewRef) => void;
  focused?: () => void;
  blurred?: () => void;
  follow?: (node: ViewRef) => void;
};
export function Option(props: OptionProps) {
  let excerptButton: ViewRef | undefined;
  return (
    <If when={longLabel(props.text)} else={<OptionButton option={props} />}>
      <View class="w-full" style={{ gap: t.gap.label }}>
        <OptionButton
          option={props}
          short
          excerptRef={(v) => {
            excerptButton = v;
          }}
        />
        <FullText id={props.id} text={props.text} number={props.number} trigger={() => excerptButton} />
      </View>
    </If>
  );
}

export function FullText(props: {
  id: string;
  text: string;
  number?: number;
  trigger?: () => ViewRef | undefined;
  caption?: string;
}) {
  const open = signal(false);
  const page = signal(0);
  const sections = () => textRuns(props.text);
  const index = () => Math.min(page(), sections().length - 1);
  let panel: ViewRef | undefined;
  let source: ViewRef | undefined;
  function go(i: number) {
    page.set(Math.max(0, Math.min(i, sections().length - 1)));
    requestAnimationFrame(() => panel?.reveal({ vertical: "start", animated: false }));
  }
  return (
    <View
      ref={(node) => {
        panel = node;
      }}
      style={{ gap: t.gap.label, ...(open() ? { width: "100%" as const } : {}) }}
    >
      <View class="flex-row flex-wrap items-center" style={{ gap: t.space[4] }}>
        <Action
          id={props.id + "-full"}
          buttonRef={(n) => {
            source = n;
          }}
          label={open() ? "收起全文" : (props.caption ?? (props.trigger ? "读全文" : "节点 " + props.number))}
          expanded={open()}
          accessibilityLabel={
            (open() ? "收起全文" : (props.caption ?? "读全文")) +
            (props.number ? "，第 " + props.number + " 项" : "")
          }
          onPress={() => {
            open.set(!open());
            if (open()) go(index());
            else
              requestAnimationFrame(() => {
                const excerptButton = props.trigger?.() ?? source;
                excerptButton?.reveal({ vertical: "center", animated: false });
                if (inputModality() === "keyboard") requestAnimationFrame(() => excerptButton?.focus());
              });
          }}
        />
        <If when={open() && sections().length > 1}>
          <Action
            id={props.id + "-prev"}
            label="上段"
            retainAtLimit
            disabled={!index()}
            onPress={() => go(index() - 1)}
          />
          <Label>{index() + 1 + " / " + sections().length}</Label>
          <Action
            id={props.id + "-next"}
            label="下段"
            retainAtLimit
            disabled={index() + 1 >= sections().length}
            onPress={() => go(index() + 1)}
          />
        </If>
      </View>
      <If when={open()}>
        <View selectable>
          <FlowText text={sections()[index()] || ""} color="body" />
        </View>
      </If>
    </View>
  );
}
function OptionButton(config: { option: OptionProps; short?: boolean; excerptRef?: (v: ViewRef) => void }) {
  const props = config.option;
  let button: ViewRef | undefined;
  return (
    <Button
      testID={props.id}
      ref={(ref) => {
        button = ref;
        config.excerptRef?.(ref);
        props.buttonRef?.(ref);
      }}
      onFocusOut={() => props.blurred?.()}
      onFocusIn={() => {
        props.focused?.();
        if (button) props.follow?.(button);
      }}
      selected={props.active}
      accessibilityLabel={props.label ?? props.text}
      onPress={() => {
        if (inputModality() === "pointer") button?.focus();
        props.select();
      }}
      class="flex-row items-center justify-between"
      style={{
        ...motion(),
        boxShadow: props.editing ? ring() : undefined,
        gap: t.space[8],
        minWidth: t.hit.touch,
        maxWidth: "100%",
        width: props.width,
        minHeight: t.hit.touch,
        paddingHorizontal: t.space[12],
        paddingVertical: t.space[8],
        backgroundColor: ink(props.active ? "selected" : "experiment"),
      }}
      hoverStyle={{ backgroundColor: ink(props.active ? "selected" : "hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <View
        class={props.stacked ? "" : "flex-row items-center justify-between"}
        style={{
          flexShrink: 1,
          flexGrow: props.pairing ? 1 : 0,
          gap: props.stacked ? t.gap.label : t.space[8],
        }}
      >
        <If when={props.numbered && !config.short}>
          <View style={{ width: t.space[24] * fontScale(), flexShrink: 0 }}>
            <Label>{String(props.number)}</Label>
          </View>
        </If>
        <FlowText
          text={config.short ? (props.number ? props.number + "　" : "") + excerpt(props.text) : props.text}
          color={props.active ? "onSelected" : "body"}
        />
        <If when={props.source !== undefined}>
          <View style={{ minWidth: t.space[16] * 4 * fontScale(), flexShrink: 0 }}>
            <Label>{props.source || " "}</Label>
          </View>
        </If>
      </View>
      <If when={props.mark || (!props.compact && !props.right)}>
        <Image
          accessible={false}
          src={check}
          style={{
            width: t.space[16],
            height: t.space[16],
            opacity: props.active ? 1 : 0,
            tintColor: ink("onSelected"),
          }}
        />
      </If>
      <If when={!!props.right}>
        <If when={!!props.ordinal} else={<Label>{props.right}</Label>}>
          <View class="items-end" style={{ width: t.space[24] * fontScale(), flexShrink: 0 }}>
            <Label>{props.right}</Label>
          </View>
        </If>
      </If>
    </Button>
  );
}
