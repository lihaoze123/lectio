import {
  keymap,
  type ViewRef,
  inputModality,
  Text,
  View,
  colorScheme,
  createAnimatedValue,
  effect,
  signal,
  fontScale,
} from "nsh";
import { Radio, RadioGroup, Slider, type SliderRef } from "nsh/base";
import { Action, StepActions } from "./button";
import { respond, travel, teaching, follow, hurried, replacement } from "./motion";
import { chosen, depth, digit, ink, pilot, reduced, ring, stageCorner, stageInset, t, tint, tool } from "./theme";
import { slidingThumb } from "./thumb";

export type Trace = { step: number; frames: 3 | 4; compare: boolean };
// Page numbers, not labels or positions, are the identity of a tile. Track the
// two experiments independently: a hit never changes FIFO insertion order.
export interface Frame {
  readonly outcome: "ready" | "hit" | "fault";
  readonly queue: readonly number[];
  readonly misses: number;
}
export type Track = {
  frames: 3 | 4;
  sequence: readonly number[];
  three: readonly Frame[];
  four: readonly Frame[];
};
export function simulate(sequence: readonly number[], frames: 3 | 4): Track {
  function run(size: number): Frame[] {
    const track: Frame[] = [{ outcome: "ready", queue: [], misses: 0 }];
    for (const page of sequence) {
      const prev = track[track.length - 1];
      const hit = prev.queue.includes(page);
      const queue = hit ? prev.queue : [...prev.queue.slice(prev.queue.length === size ? 1 : 0), page];
      track.push({ outcome: hit ? "hit" : "fault", queue, misses: prev.misses + Number(!hit) });
    }
    return track;
  }
  return { frames, sequence, three: run(3), four: run(4) };
}

export function fifoCursor(step: number, shared = false) {
  return { cursor: signal({ step, travel: false }), scrubbing: signal(false), shared };
}

export function fifoModel(
  trace: Track,
  initial = 6,
  position = fifoCursor(Math.min(initial, trace.sequence.length)),
  capacity = signal<3 | 4>(trace.frames),
) {
  const { sequence } = trace;
  const { cursor, scrubbing } = position;
  const step = () => cursor().step;
  const seek = (index: number, travel = false) => {
    if (Number.isInteger(index) && index >= 0 && index <= sequence.length && step() !== index)
      cursor.set({ step: index, travel });
  };
  const comparing = signal(false);
  const control = signal<SliderRef["node"] | undefined>(undefined);
  return {
    trace,
    linkedStep: position.shared,
    trackFor: (capacity: FrameCount) => (capacity === 3 ? trace.three : trace.four),
    step,
    capacity,
    comparing,
    scrubbing,
    control,
    slider: undefined as SliderRef | undefined,
    seek,
    travel: () => cursor().travel,
    go(link: string) {
      switch (link) {
        case "#three":
          comparing.set(false);
          return capacity.set(3);
        case "#four":
          comparing.set(false);
          return capacity.set(4);
        case "#six":
          return seek(6);
        case "#end":
          return seek(sequence.length);
      }
    },
  };
}

type Model = ReturnType<typeof fifoModel>;

function Capacity(props: { model: Model; compact: boolean; short: boolean }) {
  const { step, capacity, trace } = props.model;
  const rows = [
    { n: 3, frames: trace.three },
    { n: 4, frames: trace.four },
  ] as const;
  const { Thumb, measure } = slidingThumb(() => (capacity() === 3 ? 0 : 1));
  return (
    <RadioGroup
      class="flex-row items-center"
      axis="horizontal"
      accessibilityLabel="页框数"
      style={{
        gap: t.gap.label,
        backgroundColor: pilot() ? tint("well") : undefined,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
      }}
    >
      <If when={pilot()}>
        <Thumb inset={t.optical.limit} />
      </If>
      {rows.map(({ n, frames }, i) => (
        <Radio
          onLayout={measure(i)}
          checked={capacity() === n}
          testID={"fifo-capacity-" + n}
          onChange={(e) => {
            if (e.checked) capacity.set(n);
          }}
          accessibilityLabel={n + " 个页框，缺页 " + frames[step()].misses + " 次"}
          class="items-center justify-center"
          style={{
            flexDirection: props.compact ? "column" : "row",
            minHeight: props.compact ? t.hit.touch : t.component.primary.height,
            gap: props.compact ? t.space[0] : t.gap.inline,
            paddingHorizontal: props.compact ? t.space[4] : t.space[12],
            paddingVertical: t.space[4],
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor: capacity() === n && !pilot() ? ink("selected") : "transparent",
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
          hoverStyle={{
            backgroundColor:
              capacity() === n ? (pilot() ? "transparent" : ink("selected")) : ink("hover"),
          }}
          activeStyle={{ backgroundColor: ink("pressed") }}
          focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
        >
          <Text
            style={{
              ...chosen(),
              color: ink(capacity() === n ? (pilot() ? "title" : "onSelected") : pilot() ? "secondary" : "body"),
              fontVariant: "tabular-nums",
            }}
          >
            {n}
            {props.short ? " 框" : " 个页框"}
          </Text>
          <Text
            testID={capacity() === n ? "fifo-misses" : "fifo-other-misses"}
            style={{
              ...t.type.caption,
              minWidth: t.type.caption.fontSize * 5,
              textAlign: "center",
              fontVariant: "tabular-nums",
              color: ink(capacity() === n && !pilot() ? "onSelected" : "secondary"),
            }}
          >
            缺页 {frames[step()].misses}
            {props.short ? "" : " 次"}
          </Text>
        </Radio>
      ))}
    </RadioGroup>
  );
}

// Keep one adjustable control for keys and screen readers. NSH 0.11's Slider
// takes a finger on contact, so route pointer input through a horizontal pan.
function AccessSequence(props: { model: Model; landscape?: boolean }) {
  const { step, seek } = props.model;
  const { sequence } = props.model.trace;
  const width = signal(0);
  const pitch = () => width() / sequence.length;
  const dense = () => pitch() < (sequence.some((v) => v > 9) ? t.space[24] : t.space[12]) * fontScale();
  const focused = signal(false);
  let slider: SliderRef;
  let beforeDrag = step();
  const held = signal(false);
  // GTK can terminate the responder just before dispatching the same Escape
  // to the window. Keep the local binding until that event has finished.
  function cancelDrag() {
    if (!held()) return;
    seek(beforeDrag);
    props.model.scrubbing.set(false);
    requestAnimationFrame(() => {
      if (!props.model.scrubbing()) held.set(false);
    });
  }
  effect(() => {
    if (!held()) return;
    return keymap.bind("escape", cancelDrag, { when: "always", overFocused: true });
  });
  const seekAt = (x: number) => {
    if (width() > 0) seek(Math.max(1, Math.min(sequence.length, Math.floor(x / pitch()) + 1)));
  };
  const cursor = createAnimatedValue();
  const thumb = () => Math.max(0, Math.min(pitch() - t.space[4], t.space[16]));
  let previousStep = step();
  let previousWidth = 0;
  effect(() => {
    const target = (step() - 0.5) * pitch() - thumb() / 2;
    if (
      props.model.travel() &&
      !reduced() &&
      previousWidth === width() &&
      previousStep > 0 &&
      Math.abs(step() - previousStep) === 1
    ) {
      void cursor.timing(target, follow());
    } else cursor.set(target);
    previousStep = step();
    previousWidth = width();
  });
  const long = sequence.length > 12;
  const expanded = signal(false);
  let actions: ViewRef | undefined;
  // Keep the queue next to the scrubber. A long set of individually
  // tappable page numbers belongs after playback, outside that interval.
  function closeSteps() {
    expanded.set(false);
    requestAnimationFrame(() => {
      if (inputModality() === "keyboard") slider.focus();
      actions?.reveal({ vertical: "end", animated: !reduced() });
    });
  }
  const jumps: ViewRef[] = [];
  let choices: ViewRef | undefined;
  function cursorKey(key: string) {
    if (key === "Enter" || key === " ") {
      seek(Math.max(1, step()));
      if (long) closeSteps();
      else slider.focus();
      return;
    }
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    const next =
      key === "Home"
        ? 1
        : key === "End"
          ? sequence.length
          : Math.max(
              1,
              Math.min(sequence.length, step() + (key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1)),
            );
    seek(next);
    jumps[next - 1]?.reveal({ vertical: "nearest", animated: false });
  }
  // The reader owns Home / End for the lecture. Hand them to the
  // sequence while it has keyboard focus, including in the expanded list.
  const listFocus = signal(false);
  effect(() => {
    if (!listFocus()) return;
    return keymap.bind(
      { home: () => cursorKey("Home"), end: () => cursorKey("End") },
      { when: "notEditing", overFocused: true },
    );
  });
  const allSteps = () => (
    <View
      testID="fifo-full-sequence"
      class="flex-row flex-wrap"
      style={{ gap: t.space[4] }}
      ref={(node) => {
        choices = node;
      }}
      focusable
      focusVisibleStyle={{ boxShadow: ring() }}
      onFocusIn={() => listFocus.set(true)}
      onFocusOut={() => listFocus.set(false)}
      accessibilityLabel={"逐步查看，方向键换步，回车返回。第 " + step() + " 步"}
      captureKeys={["left", "right", "up", "down", "home", "end", "enter", "space"]}
      onKeyDown={(e) => cursorKey(e.key)}
    >
      {sequence.map((page, i) => (
        <View
          testID={"fifo-jump-" + (i + 1)}
          ref={(node) => {
            jumps[i] = node;
          }}
          role="button"
          focusable={false}
          accessibilityLabel={"第 " + (i + 1) + " 步，访问第 " + page + " 页"}
          class="items-center justify-center"
          onPress={() => {
            seek(i + 1);
            if (long) closeSteps();
          }}
          style={{
            minHeight: t.hit.touch,
            minWidth: t.hit.touch,
            paddingHorizontal: t.space[4],
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor:
              step() === i + 1 && pilot() ? tint("tile") : ink(step() === i + 1 ? "selected" : "experiment"),
          }}
          hoverStyle={{ backgroundColor: ink("hover") }}
          activeStyle={{ backgroundColor: ink("pressed") }}
        >
          <Text
            style={{
              ...t.type.control,
              color: ink(step() === i + 1 ? (pilot() ? "title" : "onSelected") : "body"),
              fontVariant: "tabular-nums",
            }}
          >
            {page}
          </Text>
          <Text
            style={{
              ...t.type.caption,
              color: ink(step() === i + 1 ? (pilot() ? "title" : "onSelected") : "secondary"),
              fontVariant: "tabular-nums",
            }}
          >
            {i + 1 + " 步"}
          </Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ gap: t.space[4] }}>
      <View
        class="flex-row flex-wrap justify-between items-center"
        style={{ columnGap: t.gap.inline, rowGap: t.gap.label }}
      >
        <View
          class="flex-row flex-wrap items-center"
          style={{ columnGap: t.gap.inline, rowGap: t.gap.label }}
        >
          <Text style={{ ...t.type.control, color: ink("body") }}>
            {props.landscape && step() ? "访问第 " + sequence[step() - 1] + " 页" : "拖动访问序列"}
          </Text>
          <Text
            testID="fifo-step"
            style={{ ...t.type.caption, color: ink("secondary"), fontVariant: "tabular-nums" }}
          >
            第 {step()} / {sequence.length} 步
          </Text>
        </View>
        <Text
          testID="fifo-upcoming"
          style={{
            ...t.type.nav,
            minWidth: Math.ceil(8 * t.type.nav.fontSize * fontScale()),
            color: ink("secondary"),
            fontVariant: "tabular-nums",
          }}
        >
          {step() === sequence.length ? "推演结束" : "接着读第 " + sequence[step()] + " 页"}
        </Text>
      </View>
      <If when={!long && dense() && width() > 0}>{allSteps()}</If>
      <View
        onLayout={(e) => width.set(e.bounds.size.width)}
        style={{
          height: t.hit.touch,
          borderRadius: t.radius.control,
          borderCurve: "continuous",
          boxShadow: focused() && inputModality() === "keyboard" ? ring() : undefined,
        }}
      >
        <View
          class="absolute"
          style={{
            bottom: t.space[8],
            width: thumb(),
            height: t.fifo.cursor,
            backgroundColor: ink("action"),
            opacity: step() === 0 ? 0 : 1,
            transform: [{ translateX: cursor }],
            pointerEvents: "none",
          }}
        />
        <View
          accessible={false}
          accessibilityElementsHidden
          class="absolute inset-0 flex-row items-center"
          style={{ pointerEvents: "none" }}
        >
          {sequence.map((page, i) => (
            <View class="flex-1 items-center justify-center">
              <If
                when={!dense()}
                else={
                  <View
                    style={{
                      backgroundColor: ink(i + 1 === step() ? "action" : i < step() ? "body" : "secondary"),
                      width: t.optical.step,
                      height: i + 1 === step() ? t.space[24] : t.space[8],
                    }}
                  />
                }
              >
                <Text
                  style={{
                    ...t.type.figure,
                    fontVariant: "tabular-nums",
                    color: ink(i + 1 === step() ? "action" : i < step() ? "body" : "secondary"),
                    fontWeight: i + 1 === step() ? (pilot() ? t.weight.strong : t.weight.bold) : t.weight.medium,
                  }}
                >
                  {page}
                </Text>
              </If>
            </View>
          ))}
        </View>
        <Slider
          class="w-full"
          indicatorClass="w-full"
          testID="fifo-sequence"
          onFocusIn={() => {
            focused.set(true);
            props.model.control.set(slider.node);
          }}
          onFocusOut={() => {
            focused.set(false);
            props.model.control.set(undefined);
          }}
          ref={(ref) => {
            slider = ref;
            props.model.slider = ref;
          }}
          value={step()}
          min={0}
          max={sequence.length}
          step={1}
          accessibilityLabel="访问序列"
          accessibilityValue={{
            text: step() === 0 ? "尚未访问" : "第" + step() + "步，访问第" + sequence[step() - 1] + "页",
          }}
          onChange={(e) => {
            if (typeof e.value === "number") seek(e.value);
          }}
          onChangeEnd={(e) => {
            if (typeof e.value === "number") seek(e.value);
          }}
          trackClass="w-full justify-center"
          trackStyle={{ height: t.hit.touch, paddingHorizontal: pitch() / 2, cursor: "pointer" }}
          indicatorStyle={{ height: t.space[4] }}
          thumbStyle={{ height: t.component.button.height, width: t.space[16], cursor: "grab" }}
          focusVisibleStyle={{ boxShadow: ring() }}
          style={{ height: t.hit.touch, borderRadius: t.radius.control, borderCurve: "continuous" }}
        />
        <View
          testID="fifo-scrub"
          class="absolute inset-0"
          style={{ cursor: "pointer" }}
          accessible={false}
          focusable={false}
          onPress={(e) => {
            slider.focus();
            seekAt(e.position.x);
          }}
          // Claim a horizontal movement only. Native scrolling retains vertical
          // movement, and interrupted drags reach onResponderTerminate.
          onMoveShouldSetResponder={(_, gesture) =>
            Math.abs(gesture.dx) > t.space[8] && Math.abs(gesture.dx) >= 2 * Math.abs(gesture.dy)
          }
          onResponderGrant={(e) => {
            beforeDrag = step();
            held.set(true);
            props.model.scrubbing.set(true);
            slider.focus();
            seekAt(e.locationX);
            return true;
          }}
          onResponderMove={(e) => {
            if (props.model.scrubbing()) seekAt(e.locationX);
          }}
          onResponderRelease={() => {
            props.model.scrubbing.set(false);
            held.set(false);
          }}
          onResponderTerminate={cancelDrag}
        />
      </View>
      <View
        ref={(node) => {
          actions = node;
        }}
        style={{ marginTop: t.gap.label }}
      >
        <StepActions
          id="fifo"
          first={!step()}
          last={step() === sequence.length}
          previous={() => seek(step() - 1, true)}
          next={() => seek(step() + 1, true)}
        />
        <If when={long && dense() && width() > 0}>
          <View class="self-center">
            <Action
              id="fifo-show-steps"
              label={expanded() ? "收起序列" : "查看全部 " + sequence.length + " 步"}
              expanded={expanded()}
              onPress={() => {
                if (expanded()) closeSteps();
                else {
                  expanded.set(true);
                  if (inputModality() === "keyboard")
                    requestAnimationFrame(() => {
                      choices?.focus();
                      requestAnimationFrame(() =>
                        jumps[Math.max(0, step() - 1)]?.reveal({ vertical: "nearest", animated: false }),
                      );
                    });
                }
              }}
            />
          </View>
        </If>
      </View>
      <If when={expanded() && long && dense()}>{allSteps()}</If>
    </View>
  );
}

type FrameCount = 3 | 4;

// The same queue renders in both modes. Only its own trace decides whether
// a step moves its pages or leaves a bookmark on the page that was hit.
export function PageQueue(props: {
  model: Model;
  count: FrameCount;
  paired: boolean;
  available: number;
  stacked?: boolean;
}) {
  const { step, travel } = props.model;
  const { sequence } = props.model.trace;
  const capacity = () => props.count;
  const frame = () => props.model.trackFor(capacity())[step()];
  const queue = (): readonly number[] => frame().queue;
  const hit = () => frame().outcome === "hit";
  const current = () => sequence[step() - 1];
  const done = () => step() === sequence.length;
  const suffix = () => (props.paired ? "-" + capacity() : "");
  const description = () =>
    (props.paired ? capacity() + " 个页框，" : "") +
    (step() ? "队首到队尾为" + queue().join("、") : "内存为空") +
    (done() ? "，推演结束" : "，待访问第" + sequence[step()] + "页");
  // Reserve room for four pages in both modes, so changing capacity cannot
  // shift the navigation controls or change the size of the existing pages.
  const gap = () => (props.paired || props.available < t.container.sequence ? t.space[8] : t.space[12]);
  const size = () =>
    Math.max(
      0,
      Math.min(
        props.paired ? t.fifo.compareWidth : t.fifo.width,
        Math.floor((props.available - 3 * gap()) / 4),
      ),
    );
  const height = () => Math.round((size() * t.fifo.height) / t.fifo.width);
  const pitch = () => size() + gap();
  const numberType = () =>
    pilot() ? digit(size() < t.fifo.width) : size() >= t.fifo.width ? t.type.regular.title : t.type.compact.title;
  const dark = () => colorScheme() === "dark";
  const paper = () => t.fifo.paper[colorScheme()];
  const paperCorner = () => (pilot() ? t.radius.control : t.radius.small);
  const ribbon = createAnimatedValue();

  const palette = Object.values(t.fifo.pages);
  const tiles = [...new Set(sequence)].map((page, i) => ({
    page,
    pigment: palette[i % palette.length],
    x: createAnimatedValue(),
    hop: createAnimatedValue(),
    opacity: createAnimatedValue(),
  }));

  // Keep each page's native position across consecutive presses. A hit changes
  // only the bookmark, so it never restarts a shift that's already underway.
  let previous: readonly number[] = [];
  let previousStep = step();
  let previousCount = capacity();
  let steppedAt = -Infinity;
  effect(() => {
    const spacing = pitch();
    const delta = step() - previousStep;
    const moving = travel() && Math.abs(delta) === 1 && !reduced() && capacity() === previousCount;
    const forward = moving && delta === 1;
    const next = queue();
    const now = Date.now();
    const rapid = moving && hurried(now - steppedAt);
    if (moving) steppedAt = now;
    const beats = replacement(
      previous.some((page) => !next.includes(page)),
      rapid,
    );
    for (const { page, x, opacity } of tiles) {
      const slot = next.indexOf(page);
      const from = previous.indexOf(page);
      if (!moving) {
        x.set(Math.max(slot, 0) * spacing);
        opacity.set(slot < 0 ? 0 : 1);
      } else if (slot < 0 && from >= 0) {
        // Leave space for the following page without clipping a numeral.
        void x.timing(from * spacing - delta * gap(), beats.leave.move);
        void opacity.timing(0, beats.leave.fade);
      } else if (slot >= 0 && from !== slot) {
        const to = slot * spacing;
        if (from < 0) {
          x.set(to + delta * gap() * (pilot() ? 2 : 1));
          opacity.set(0);
          void opacity.keyframes([0, 1], beats.arrive.fade);
        }
        void x.timing(to, from < 0 ? beats.arrive.move : beats.shift);
      }
      // A page still fading in when the next step comes must not trail behind it.
      if (rapid && slot >= 0 && from >= 0) void opacity.timing(1, beats.shift);
    }
    ribbon.set(0);
    for (const tile of tiles) tile.hop.set(0);
    if (forward && hit()) {
      ribbon.set(-height() * 0.24);
      void ribbon.timing(0, teaching());
      // The page that was hit answers with one small hop.
      if (pilot()) {
        const lift = -t.space[8];
        void tiles
          .find((tile) => tile.page === current())
          ?.hop.keyframes([0, lift, 0], teaching());
      }
    }
    previous = next;
    previousStep = step();
    previousCount = capacity();
  });

  return (
    <View
      testID={"fifo-queue" + suffix()}
      accessible
      role="image"
      accessibilityLabel={description()}
      style={{
        alignSelf: props.stacked ? "flex-start" : "center",
        gap: t.gap.caption,
        width: pitch() * capacity() - gap(),
      }}
    >
      <If when={!props.paired}>
        <View class="flex-row" style={{ gap: gap() }}>
          {[0, 1, 2, 3].map((i) => (
            <If when={i < capacity()}>
              <Text
                testID={"fifo-position-" + i}
                style={{ ...t.type.caption, width: size(), textAlign: "center", color: ink("secondary") }}
              >
                {queue().length === 0
                  ? i === 0
                    ? "空闲"
                    : ""
                  : i === 0
                    ? "队首"
                    : i === queue().length - 1
                      ? "队尾"
                      : ""}
              </Text>
            </If>
          ))}
        </View>
      </If>
      <View style={{ height: height(), pointerEvents: "none" }}>
        {[0, 1, 2, 3].map((i) => (
          <If when={i >= queue().length && i < capacity()}>
            <View
              class="absolute"
              style={{
                left: i * pitch(),
                width: size(),
                height: height(),
                borderRadius: paperCorner(),
                borderCurve: "continuous",
                backgroundColor: pilot() ? tint("well") : ink("pressed"),
              }}
            />
          </If>
        ))}
        {tiles.map(({ page, pigment, x, hop, opacity }) => (
          <View
            accessibilityElementsHidden
            class="absolute items-center justify-center"
            testID={queue().includes(page) ? "fifo-page-" + page + suffix() : undefined}
            style={{
              left: 0,
              top: 0,
              transform: [{ translateX: x }, { translateY: hop }],
              opacity,
              width: size(),
              height: height(),
              borderRadius: paperCorner(),
              borderCurve: "continuous",
              backgroundColor: dark() ? pigment.darkPaper : pigment.paper,
              backgroundImage: "linear-gradient(135deg, " + paper().lit + ", " + paper().shade + ")",
              boxShadow: pilot() ? depth("rest") : paper().shadow,
            }}
          >
            <Text
              style={{
                ...numberType(),
                fontFamily: t.font.latin,
                fontWeight: t.weight.strong,
                fontVariant: "tabular-nums",
                color: dark() ? pigment.darkInk : pigment.ink,
              }}
            >
              {page}
            </Text>
            <If when={hit() && current() === page}>
              <View
                testID={"fifo-bookmark" + suffix()}
                class="absolute"
                style={{ top: 0, right: "16%", width: "16%", height: "24%", overflow: "hidden" }}
              >
                <View
                  style={{
                    height: "100%",
                    backgroundColor: dark() ? pigment.darkInk : pigment.ink,
                    transform: [{ translateY: ribbon }],
                    clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)",
                  }}
                />
              </View>
            </If>
          </View>
        ))}
      </View>
    </View>
  );
}

function Single(props: { model: Model; available: number; narrow: boolean }) {
  const { step, capacity } = props.model;
  const { sequence } = props.model.trace;
  const frames = () => props.model.trackFor(capacity());
  const frame = () => frames()[step()];
  const current = () => sequence[step() - 1];
  const done = () => step() === sequence.length;
  const hit = () => frame().outcome === "hit";
  const terse = () => props.available < 16 * t.type.control.fontSize * fontScale();
  const shortComparison = () => props.available < 23 * t.type.nav.fontSize * fontScale();
  const result = () => {
    if (step() === 0) return "内存为空，先装入第 " + sequence[0] + " 页。";
    if (hit()) return "命中第 " + current() + " 页，队列顺序不变。";
    const before = frames()[step() - 1].queue;
    if (before.length < capacity()) return "缺页，装入第 " + current() + " 页。";
    if (terse()) return "缺页，换出 " + before[0] + "，装入 " + current() + "。";
    return "缺页，换出第 " + before[0] + " 页，装入第 " + current() + " 页。";
  };

  const comparison = () => {
    if (!step()) return "也可以直接点选页号跳转。";
    if (done()) {
      const diff = props.model.trace.four[step()].misses - props.model.trace.three[step()].misses;
      if (diff === 1) return "多一个页框，反而多了一次缺页。";
      if (diff === 0) return "两种容量的缺页次数相同。";
      return "四个页框比三个页框" + (diff < 0 ? "少" : "多") + Math.abs(diff) + " 次缺页。";
    }
    const other = capacity() === 3 ? 4 : 3;
    const track = props.model.trackFor(other);
    const before = track[step() - 1].queue;
    const prefix = other + " 个页框时，";
    if (track[step()].outcome === "hit") {
      if (terse()) return prefix + "命中第 " + current() + " 页。";
      return other + " 个页框保留了第 " + current() + " 页，这次命中。";
    }
    if (before.length < other) return prefix + "直接装入空位。";
    // An immediate revisit (steps 8 and 9) is where the two runs diverge.
    const prior: readonly number[] = track[step() - 2]?.queue ?? [];
    if (hit() && prior.includes(current()) && !terse()) {
      return other + " 个页框刚换出第 " + current() + " 页，又换出第 " + before[0] + " 页。";
    }
    return prefix + "换出第 " + before[0] + " 页。";
  };

  return (
    <View>
      <PageQueue model={props.model} count={capacity()} available={props.available} paired={false} />
      <Text
        testID="fifo-result"
        accessibilityLiveRegion="polite"
        accessibilityLabel={
          "第" + step() + "步。" + result() + "共缺页" + frame().misses + "次。" + comparison()
        }
        style={{
          ...resultType(props.narrow),
          minHeight: terse()
            ? Math.ceil(resultType(props.narrow).lineHeight * fontScale() * 2)
            : undefined,
          marginTop: t.gap.action,
          textAlign: "center",
          color: ink("title"),
        }}
      >
        {result()}
      </Text>
      <Text
        testID="fifo-contrast"
        style={{
          ...t.type.nav,
          textAlign: "center",
          marginTop: t.gap.label,
          color: ink("secondary"),
          minHeight: shortComparison() ? Math.ceil(t.type.nav.lineHeight * fontScale() * 2) : undefined,
        }}
      >
        {comparison()}
      </Text>
    </View>
  );
}

function ComparedQueue(props: { model: Model; count: FrameCount; available: number; stacked: boolean }) {
  const { step } = props.model;
  const trace = props.model.trackFor(props.count);
  const { sequence } = props.model.trace;
  const frame = () => trace[step()];
  const outcome = () => {
    if (!step()) return "内存为空";
    if (frame().outcome === "hit") return "命中第 " + sequence[step() - 1] + " 页";
    const before = trace[step() - 1].queue;
    if (before.length < props.count) return "装入第 " + sequence[step() - 1] + " 页";
    return "换出第 " + before[0] + " 页";
  };
  return (
    <View
      testID={"fifo-side-" + props.count}
      style={{ width: props.available, gap: props.stacked ? t.gap.inline : t.gap.action }}
    >
      <View
        class="flex-row items-center"
        style={{ justifyContent: props.stacked ? "space-between" : "center" }}
      >
        <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
          <Text style={{ ...chosen(), color: ink("title") }}>{props.count} 个页框</Text>
          <Text
            testID={"fifo-total-" + props.count}
            style={{ ...t.type.caption, color: ink("secondary"), fontVariant: "tabular-nums" }}
          >
            缺页 {frame().misses} 次
          </Text>
        </View>
        <If when={props.stacked}>
          <Text testID={"fifo-outcome-" + props.count} style={{ ...t.type.nav, color: ink("body") }}>
            {outcome()}
          </Text>
        </If>
      </View>
      <PageQueue
        model={props.model}
        count={props.count}
        paired
        stacked={props.stacked}
        available={props.available}
      />
      <If when={!props.stacked}>
        <Text
          testID={"fifo-outcome-" + props.count}
          style={{ ...t.type.control, color: ink("body"), textAlign: "center" }}
        >
          {outcome()}
        </Text>
      </If>
    </View>
  );
}

// What just happened is read like the material, so it never drops to 14 px.
const resultType = (narrow: boolean) =>
  pilot() ? tool.content : narrow ? t.type.control : t.type.compact.body;

// Match the single queue's two captions and result block, so the controls
// remain under the pointer when the two columns are opened or closed.
const singleHeight = () =>
  t.type.caption.lineHeight +
  t.gap.caption +
  t.fifo.height +
  t.gap.action +
  resultType(false).lineHeight +
  t.gap.label +
  t.type.nav.lineHeight;

function Comparison(props: { model: Model; available: number }) {
  const stacked = () => props.available < t.container.compare;
  const column = () => (stacked() ? props.available : (props.available - t.gap.section) / 2);
  return (
    <View
      testID="fifo-pair"
      class="items-center"
      style={{
        flexDirection: stacked() ? "column" : "row",
        minHeight: stacked() ? undefined : singleHeight(),
        gap: stacked() ? t.gap.paragraph : t.gap.section,
      }}
    >
      {([3, 4] as const).map((count) => (
        <ComparedQueue model={props.model} count={count} available={column()} stacked={stacked()} />
      ))}
    </View>
  );
}

export function FifoDemo(props: { model: Model }) {
  const { step, seek, comparing } = props.model;
  const { sequence } = props.model.trace;
  const width = signal(288);
  const narrow = () => width() < t.container.sequence;
  const inset = () => (pilot() ? stageInset(width()) : narrow() ? t.space[12] : t.space[24]);
  const available = () => width() - 2 * inset();
  // Leave both action targets intact even with large text on a narrow phone.
  const shortLabels = () =>
    narrow() &&
    available() <
      t.hit.touch +
        2 * t.component.control.padX +
        2 * t.gap.label +
        4 * t.space[4] +
        (2 * t.type.control.fontSize + 10 * t.type.caption.fontSize) * fontScale();
  const title = () => (step() ? "访问第 " + sequence[step() - 1] + " 页" : "从空队列开始");
  const announcement = () => {
    if (!step()) return title();
    const summary = (n: FrameCount) => {
      const f = props.model.trackFor(n)[step()];
      return n + " 个页框" + (f.outcome === "hit" ? "命中" : "缺页") + "，累计缺页" + f.misses + "次。";
    };
    return "第" + step() + "步，" + title() + "。" + summary(3) + summary(4);
  };
  return (
    <View
      testID="fifo-demo"
      selectable={false}
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{
        borderRadius: pilot() ? stageCorner(width()) : t.component.experiment.corner,
        borderCurve: "continuous",
        backgroundColor: ink("experiment"),
        paddingHorizontal: inset(),
        paddingVertical: pilot() ? inset() : narrow() ? t.space[12] : t.space[16],
      }}
    >
      <View class="flex-row items-center justify-between">
        <If when={!comparing()}>
          <Capacity model={props.model} compact={narrow()} short={shortLabels()} />
        </If>
        <If when={comparing()}>
          <View style={{ flexShrink: 1 }}>
            <Text
              testID="fifo-access"
              accessibilityLabel={announcement()}
              accessibilityLiveRegion="polite"
              style={{
                ...(pilot() ? tool.prompt : { ...t.type.compact.body, fontWeight: t.weight.strong }),
                color: ink("title"),
              }}
            >
              {title()}
            </Text>
            <If when={available() < t.container.compare}>
              <Text testID="fifo-direction" style={{ ...t.type.caption, color: ink("secondary") }}>
                队首在左
              </Text>
            </If>
          </View>
        </If>
        <View class="flex-row items-center" style={{ gap: t.gap.label }}>
          <Action
            id="fifo-compare"
            size={narrow() ? "regular" : "large"}
            label={narrow() ? (comparing() ? "收起" : "对比") : comparing() ? "收起对比" : "同步对比"}
            expanded={comparing()}
            onPress={() => comparing.set(!comparing())}
          />
          <Action
            id="fifo-reset"
            label={props.model.linkedStep ? "一起重置" : "从头开始"}
            icon="reset"
            iconOnly={narrow()}
            disabled={!step()}
            onPress={() => seek(0)}
          />
        </View>
      </View>
      <View style={{ marginTop: narrow() ? t.gap.intro : t.gap.paragraph }}>
        <If when={comparing()}>
          <Comparison model={props.model} available={available()} />
        </If>
        <If when={!comparing()}>
          <Single model={props.model} available={available()} narrow={narrow()} />
        </If>
      </View>
      <View style={{ marginTop: narrow() ? t.gap.paragraph : t.gap.block, gap: t.gap.inline }}>
        <AccessSequence model={props.model} />
      </View>
    </View>
  );
}

// In a short window put playback next to the paper, not below the fold.
// Both presentations read exactly the same model and frozen trace.
export function LandscapeFifo(props: { model: Model }) {
  const { step, seek, comparing } = props.model;
  const { sequence } = props.model.trace;
  const width = signal<number>(t.container.compare);
  const available = () => Math.floor((width() - 2 * t.space[16] - t.gap.block) / 2);
  return (
    <View
      testID="fifo-demo"
      class="flex-row items-center"
      selectable={false}
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{
        gap: t.gap.block,
        padding: t.space[16],
        backgroundColor: ink("experiment"),
        borderRadius: t.radius.experiment,
        borderCurve: "continuous",
      }}
    >
      <View class="flex-1 items-center" style={{ gap: t.gap.intro }}>
        <If
          when={!comparing()}
          else={
            <View testID="fifo-pair" style={{ gap: t.gap.intro }}>
              {([3, 4] as const).map((count) => (
                <ComparedQueue model={props.model} count={count} available={available()} stacked />
              ))}
            </View>
          }
        >
          <Capacity
            model={props.model}
            compact={false}
            short={available() < t.type.control.fontSize * fontScale() * 17}
          />
          <Single model={props.model} available={available()} narrow />
        </If>
      </View>
      <View class="flex-1" style={{ gap: t.gap.action }}>
        <AccessSequence model={props.model} landscape />

        <View class="flex-row justify-center" style={{ gap: t.gap.inline }}>
          <Action
            id="fifo-compare"
            label={comparing() ? "收起对比" : "同步对比"}
            expanded={comparing()}
            onPress={() => comparing.set(!comparing())}
          />
          <Action
            id="fifo-reset"
            label={props.model.linkedStep ? "一起重置" : "从头开始"}
            icon="reset"
            iconOnly
            disabled={!step()}
            onPress={() => seek(0)}
          />
        </View>
      </View>
    </View>
  );
}
