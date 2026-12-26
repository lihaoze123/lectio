import { Storage, Text, View, Image, signal, token, createMotion, reduceMotion, type ViewRef } from "nsh";
import { Action } from "../ui/controls";
import { Sequence } from "../ui/reading";
import { compact, type as fonts, motion, space } from "../ui/theme";
import { Page } from "./pages";
import { Icon } from "../ui/icons";
import arrow from "./arrow.svg";
import type { sample } from "./sample.generated";

export type Fifo = Extract<(typeof sample.blocks)[number], { kind: "fifo" }>;
type Capacity = 3 | 4;
type Cursor = { capacity: Capacity; step: number };

export function simulation(data: Fifo) {
  const initial: Cursor = { capacity: data.frames, step: data.frames };
  const cursor = signal<Cursor>(initial);
  const warning = signal("");
  const key = "lectio.m1.fifo.v1." + data.sequence.join("-");
  let touched = false;
  const failure = () => warning.set("无法保存演示进度，本次推演仍可继续。");
  void Storage.getItem(key).then((raw) => {
    if (touched || !raw) return;
    try {
      const saved = JSON.parse(raw);
      if (
        (saved.capacity === 3 || saved.capacity === 4) &&
        Number.isInteger(saved.step) &&
        saved.step >= 0 &&
        saved.step <= data.sequence.length
      ) {
        cursor.set({ capacity: saved.capacity, step: saved.step });
        return;
      }
    } catch {
      /* An interrupted write should not prevent reading. */
    }
    cursor.set({ capacity: data.frames, step: 0 });
    warning.set("上次的演示记录无法读取，已从头开始。");
  }, failure);
  function move(step: number, capacity = cursor().capacity) {
    if (step < 0 || step > data.sequence.length) return;
    touched = true;
    const next = { capacity, step };
    cursor.set(next);
    warning.set("");
    void Storage.setItem(key, JSON.stringify(next)).catch(failure);
  }
  const frame = (capacity: Capacity, step = cursor().step) =>
    (capacity === 3 ? data.three : data.four)[step];
  return { data, cursor, move, frame, warning };
}

export function Simulation(props: {
  model: ReturnType<typeof simulation>;
  full: boolean;
  toggle: () => void;
  register?: (v: ViewRef) => void;
}) {
  const model = props.model;
  const step = () => model.cursor().step;
  const capacity = () => model.cursor().capacity;
  const prefix = props.full ? "full-" : "inline-";
  const sequence = model.data.sequence;
  const end = () => step() === sequence.length;
  const next = () => sequence[step()];
  const width = signal(0);
  const inset = () => (props.full ? 0 : space(compact() ? 3 : 6));
  const available = () => Math.max(0, width() - inset() * 2);
  const stacked = () => width() < 620;
  const size = () =>
    props.full
      ? Math.min(102, width() / (stacked() ? 4.1 : 8))
      : Math.min(92, available() / (capacity() + 1.96));
  // Expanded mode follows both traces at the same step, without changing the
  // capacity the reader chose in the lecture.
  const rows = (props.full ? [() => 3 as const, () => 4 as const] : [capacity]).map((frames) => ({
    frames,
    slots: Array.from({ length: 4 }, () => createMotion()),
  }));

  // The trace owns the cursor. A second click cancels in-flight motion without
  // losing a step or waiting for any completion callback.
  function move(to: number, frames = capacity(), animate = false) {
    const before = step();
    model.move(to, frames);
    for (const row of rows) {
      for (const slot of row.slots) slot.reset();
      if (!animate || reduceMotion()) continue;
      const previous: readonly number[] = model.frame(row.frames(), before).queue;
      model.frame(row.frames()).queue.forEach((page, i) => {
        const from = previous.indexOf(page);
        const slot = row.slots[i];
        if (from < 0) {
          void slot.play({
            duration: motion.normal,
            keyframes: { opacity: [0, 1], translateX: [size() * 0.45, 0] },
          });
        } else if (from !== i) {
          void slot.play({
            duration: motion.normal,
            keyframes: { translateX: [size() * (from - i), 0] },
          });
        } else if (page === sequence[to - 1]) {
          void slot.play({ duration: motion.normal, keyframes: { translateY: [0, -size() * 0.09, 0] } });
        }
      });
    }
  }
  function explanation(frames: Capacity) {
    if (!step()) return "内存为空，先装入页面 1。";
    const page = sequence[step() - 1];
    if (model.frame(frames).outcome === "hit") return "命中页面 " + page + "，队列顺序不变。";
    const before = model.frame(frames, step() - 1);
    if (before.queue.length === frames)
      return "换出队首的 " + before.queue[0] + "，装入页面 " + page + "。";
    return "页面 " + page + " 装入空闲页框。";
  }
  function queue(row: (typeof rows)[number]) {
    const pages = () => model.frame(row.frames()).queue;
    return (
      <View
        class="flex-row"
        testID={props.full ? "full-queue-" + row.frames() : "inline-queue"}
        accessibilityLabel={pages().length ? "队首到队尾为" + pages().join("、") : "内存为空"}
      >
        {row.slots.map((slot, i) => (
          <If when={i < row.frames()}>
            <View style={slot.style}>
              <Page width={size()} page={pages()[i]} />
            </View>
          </If>
        ))}
      </View>
    );
  }
  function comparison() {
    return (
      <View class="mt-3">
        {rows.map((row, i) => (
          <View
            class="border-border"
            style={{
              flexDirection: stacked() ? "column" : "row",
              borderTopWidth: i,
              paddingVertical: space(stacked() ? 4 : 6),
              gap: space(stacked() ? 3 : 8),
              alignItems: "center",
            }}
          >
            <View style={{ width: size() * 4, alignItems: stacked() ? "center" : "flex-start" }}>
              {queue(row)}
            </View>
            <View class="gap-1" style={{ flexGrow: 1, alignSelf: stacked() ? "stretch" : "center" }}>
              <View class="flex-row justify-between items-center">
                <Text class="font-bold text-foreground" style={{ fontSize: fonts.label }}>
                  {row.frames()} 个页框
                </Text>
                <Text
                  class="text-primary font-semibold"
                  style={{ fontSize: compact() ? fonts.ui : fonts.label }}
                >
                  缺页 {model.frame(row.frames()).misses} 次
                </Text>
              </View>
              <Text
                testID={"full-position-" + row.frames()}
                accessibilityLiveRegion="polite"
                class="text-foreground"
                style={{ fontSize: compact() ? fonts.ui : fonts.label }}
              >
                {explanation(row.frames())}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View
      testID={prefix + "panel"}
      selectable={false}
      onLayout={(e) => width.set(e.bounds.size.width)}
      class={props.full ? "" : "bg-secondary rounded-2xl"}
      style={{
        paddingHorizontal: inset(),
        paddingTop: props.full ? 0 : space(compact() ? 2 : 4),
        paddingBottom: props.full ? 0 : space(compact() ? 3 : 6),
      }}
    >
      <View class="flex-row items-center justify-between">
        <View class="flex-row items-center gap-2">
          <If when={!compact()}>
            <Icon name="stack" ink="primary" size={20} />
          </If>
          <Text
            class="text-foreground font-semibold"
            style={{
              fontSize: props.full ? fonts.section() : fonts.label,
              fontFamily: fonts.display,
            }}
          >
            {props.full ? "FIFO 同步推演" : compact() ? "FIFO 推演" : "FIFO 页面置换"}
          </Text>
        </View>
        <View class="flex-row items-center" style={{ gap: space(compact() ? 0 : 2) }}>
          <If when={!props.full}>
            <Action
              id={prefix + "frames"}
              buttonRef={props.register}
              icon="swap"
              text={capacity() + " 个页框"}
              label={capacity() === 3 ? "改用 4 个页框" : "改用 3 个页框"}
              action={() => move(step(), capacity() === 3 ? 4 : 3)}
            />
          </If>
          <Action
            id={prefix + "toggle"}
            text={props.full ? "返回讲义" : compact() ? undefined : "同步对比"}
            label={props.full ? "返回讲义" : "展开推演，同步对比三、四个页框"}
            icon={props.full ? "collapse" : "expand"}
            action={props.toggle}
          />
        </View>
      </View>
      <View style={{ marginTop: space(compact() ? 2 : 1) }}>
        <Sequence
          id={prefix}
          pages={sequence}
          step={step()}
          move={move}
          interactive={available() >= sequence.length * 48}
        />
      </View>
      <If when={!props.full} else={comparison()}>
        <View
          class="items-center justify-center"
          style={{
            minHeight: compact() ? 144 : 168,
            paddingVertical: space(compact() ? 4 : 6),
          }}
        >
          <View class="flex-row items-center justify-center">
            <View class="items-center gap-3">
              {queue(rows[0])}
              <Text class="text-muted-foreground" style={{ fontSize: fonts.small }}>
                {step() ? "队首在左" : "空闲页框"}
              </Text>
            </View>
            <If when={!end()}>
              <Image
                src={arrow}
                accessible={false}
                style={{
                  width: size() * 0.92,
                  height: size() * 0.32,
                  marginBottom: space(8),
                  objectFit: "contain",
                  tintColor: token("muted-foreground"),
                  transform: [{ rotate: "180deg" }],
                }}
              />
              <View class="items-center gap-3">
                <Page width={size()} page={next()} />
                <Text class="text-muted-foreground" style={{ fontSize: fonts.small }}>
                  下次访问
                </Text>
              </View>
            </If>
          </View>
        </View>
        <View class="flex-row items-center gap-2">
          <Text
            testID={prefix + "position"}
            accessibilityLiveRegion="polite"
            class="flex-1 text-secondary-foreground"
            style={{ fontSize: fonts.ui, lineHeight: 24 }}
          >
            {explanation(capacity())}
          </Text>
          <Text
            testID={prefix + "misses"}
            class="text-foreground font-semibold"
            style={{ fontSize: fonts.ui }}
          >
            缺页 {model.frame(capacity()).misses} 次
          </Text>
        </View>
      </If>
      <View class="flex-row justify-between items-center mt-3 pt-3 border-t border-border">
        <View class="flex-row items-center">
          <Action
            id={prefix + "reset"}
            icon="reset"
            label="从头开始"
            disabled={!step()}
            action={() => move(0)}
          />
          <Text class="text-muted-foreground text-sm">
            {end() ? "推演完成" : step() ? "第 " + step() + " 步" : "尚未访问"}
          </Text>
        </View>
        <View class="flex-row items-center gap-2">
          <Action
            id={prefix + "back"}
            icon="back"
            label="上一步"
            disabled={!step()}
            action={() => move(step() - 1)}
          />
          <Action
            id={prefix + "next"}
            primary
            icon="next"
            text={props.full && !end() ? "访问页面 " + next() : "下一步"}
            label={props.full && !end() ? "下一步，访问页面 " + next() : "下一步"}
            disabled={end()}
            action={() => move(step() + 1, capacity(), true)}
          />
        </View>
      </View>
      <If when={model.warning()}>
        <Text class="mt-3 text-destructive">{model.warning()}</Text>
      </If>
    </View>
  );
}
