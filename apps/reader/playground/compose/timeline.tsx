// The steps of a board on one clock. The clock counts steps: at 2 the third step has
// been acted out, at 1.5 it is half way there. Whatever is drawn follows it on the
// native side, so the reader can hold it anywhere and run it backwards.
import { Slider, type SliderRef } from "nsh/base";
import { Text, View, cleanup, createAnimatedValue, effect, inputModality, platform, signal, untracked, windowSize, type AnimatedValue, type Signal, type ViewRef } from "nsh";
import { Haptics } from "nsh/mobile";
import { Action, StepActions } from "../../src/ui/design/button";
import { lead, pause, reading, run as even, wind } from "../../src/ui/design/motion";
import { compact, ink, reduced, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Tempo } from "./tempo";

/** How long it takes to get to each step, and when something lands on the way. The first is where it begins. */
export type Act = { lasts: number; lands?: number };
export type Clock = {
  value: AnimatedValue;
  /** The step whose words are shown. */
  now: () => number;
  count: () => number;
  /** Every picture says how long it needs. The slowest one sets the pace. */
  join: (name: string, acts: () => readonly Act[], hits?: () => readonly number[]) => void;
  /** How long something only answers at this step, somewhere on the board. Whatever changes places comes after it. */
  hits: (step: number) => number;
  lasts: (step: number) => number;
  /** How much slower than it would by itself, when the author said how long a step takes. */
  slower: (step: number) => number;
  /** Where the clock stands, for what cannot follow it on the native side. */
  here: () => number;
  /** Nothing is left to be acted out. */
  over: () => boolean;
  on: () => boolean;
  /** Goes there. One step is acted out, more are skipped. */
  go: (step: number) => void;
  /** Held half way through a step, it first gets to the end of that one. */
  next: () => void;
  play: () => void;
  stop: () => void;
  /** Holds it at any moment, as a finger does. */
  hold: (at: number) => void;
};

export function clock(props: {
  id: string;
  count: () => number;
  from: number;
  words: (step: number) => string;
  /** What the author said about a step, in seconds: how long it moves, how long it rests. */
  times?: (step: number) => number | null | undefined;
  waits?: (step: number) => number | null | undefined;
  /** The lesson has to follow, for what else it shows. */
  tell: (step: number) => void;
  playing: Signal<string | undefined>;
  seen: () => Promise<boolean>;
}): Clock {
  const value = createAnimatedValue(props.from);
  const now = signal(props.from);
  const acts = signal<Record<string, () => readonly Act[]>>({});
  const most = (step: number, of: (act: Act) => number) => Math.max(0, ...Object.values(acts()).map((all) => of(all()[step] ?? { lasts: 0 })));
  const answers = signal<Record<string, () => readonly number[]>>({});
  const own = (step: number) => most(step, (act) => act.lasts);
  const lasts = (step: number) => (own(step) && props.times?.(step) ? props.times(step)! * 1000 : own(step));
  const slower = (step: number) => (own(step) ? lasts(step) / own(step) : 1);
  const here = signal(props.from);
  const last = () => props.count() - 1;
  // Only the newest order counts. An older one finds its number gone.
  let order = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let moving = false;
  // Where it stands while nothing moves. In a browser `getValue` answers only with
  // the next frame, and a still page has none.
  let place: number | Promise<number> = props.from;
  // The clock runs evenly, so where it is by now can be told without asking.
  let watch = 0;
  const run = async (from: number, to: number, way: Parameters<AnimatedValue["timing"]>[1] & { duration: number }) => {
    // A step where nothing moves is over at once.
    if (!way.duration) return put(to), true;
    moving = true;
    const [mine, began] = [++watch, Date.now()];
    const look = () => {
      if (mine !== watch) return;
      const share = Math.min(1, (Date.now() - began) / way.duration);
      here.set(from + (to - from) * share);
      if (share < 1) requestAnimationFrame(look);
    };
    look();
    const { finished } = await value.timing(to, way);
    if (mine === watch) watch++;
    return finished;
  };
  const put = (at: number) => {
    moving = false;
    watch++;
    here.set(at);
    place = at;
    value.set(at);
  };
  const freeze = () => {
    if (moving) {
      const mine = ++watch;
      place = value.stop().then((it) => {
        if (mine === watch) here.set(it.value);
        return it.value;
      });
    }
    moving = false;
  };
  // Left half way through the step that is shown.
  const half = signal(false);
  const show = (step: number) => {
    if (untracked(now) === step) return;
    now.set(step);
    props.tell(step);
  };
  const quiet = () => {
    order++;
    clearTimeout(timer);
    return order;
  };
  cleanup(quiet);
  const rest = (time: number) => new Promise<void>((done) => { timer = setTimeout(done, time); });
  // From wherever it is to a step beside it.
  async function act(to: number, mine: number, back = false) {
    half.set(false);
    if (untracked(reduced)) return put(to);
    freeze();
    const at = await place;
    if (mine !== order) return;
    const from = back ? to + 1 : to - 1;
    // What was still going on ends first, so that every step is seen to begin.
    if (back ? at > from : at < from) {
      if (Math.abs(at - from) < 1) {
        await run(at, from, untracked(wind));
        if (mine !== order) return;
      }
      put(from);
    }
    const share = Math.min(1, Math.abs(to - Math.min(Math.max(at, to - 1), to + 1)));
    const whole = untracked(() => lasts(back ? to + 1 : to));
    const lands = untracked(() => slower(to) * most(to, (a) => a.lands ?? 0));
    const way = untracked(() => even((back ? whole / 2 : whole) * share));
    let buzz: ReturnType<typeof setTimeout> | undefined;
    if (!back && lands && share === 1 && !platform.desktop) buzz = setTimeout(() => Haptics.impact("light"), (way.duration * lands) / whole);
    const start = Math.min(Math.max(at, to - 1), to + 1);
    const finished = await run(back ? Math.min(start, from) : Math.max(start, from), to, way);
    if (!finished) clearTimeout(buzz);
    if (mine === order) put(to);
  }
  const on = () => props.playing() === props.id;
  let turn = false;
  // It stays where it is.
  const halt = () => {
    turn = false;
    quiet();
    if (moving) half.set(true);
    freeze();
  };
  const stop = () => {
    if (!turn) return;
    halt();
    props.playing.set(undefined);
  };
  // Someone else took the turn, or the reader did something.
  effect(() => {
    if (!on() && turn) untracked(halt);
  });
  cleanup(stop);
  async function play() {
    props.playing.set(props.id);
    turn = true;
    const mine = quiet();
    const alive = () => mine === order;
    let at = await place;
    if (!alive()) return;
    if (at >= untracked(last)) {
      put((at = 0));
      show(0);
      await rest(untracked(() => reading(props.words(0))));
      if (!alive()) return;
    }
    for (let to = Math.floor(at + 1e-3) + 1; to <= untracked(last); to++) {
      // Out of sight it would go on for nobody.
      if (!(await props.seen())) return stop();
      if (!alive()) return;
      show(to);
      // Eyes are in one place at a time: the words first. In the middle of a step they have been read.
      const fresh = at <= to - 1 + 1e-3;
      if (fresh) await rest(untracked(() => lead(props.words(to))));
      if (!alive()) return;
      await act(to, mine);
      if (!alive()) return;
      if (to < untracked(last)) await rest(untracked(() => {
        const left = fresh ? reading(props.words(to)) - lead(props.words(to)) : 0;
        const said = props.waits?.(to);
        return typeof said === "number" ? Math.max(pause(said), left) : pause() + left;
      }));
      if (!alive()) return;
      at = to;
    }
    stop();
  }
  const go = (step: number) => {
    const to = Math.max(0, Math.min(untracked(last), step));
    const was = untracked(now);
    stop();
    const mine = quiet();
    show(to);
    if (Math.abs(to - was) <= 1) return void act(to, mine, to < was);
    half.set(false);
    put(to);
  };
  return {
    value,
    now,
    count: props.count,
    join(name, of, hits) {
      acts.update((all) => ({ ...all, [name]: of }));
      if (hits) answers.update((all) => ({ ...all, [name]: hits }));
    },
    hits: (step) => Math.max(0, ...Object.values(answers()).map((of) => of()[step] ?? 0)),
    lasts,
    slower,
    here,
    over: () => now() === last() && !half(),
    on,
    play: () => void play(),
    stop,
    go,
    // While it moves, the reader wants the one after.
    next: () => go(untracked(now) + (untracked(half) ? 0 : 1)),
    hold(at) {
      stop();
      quiet();
      const to = untracked(reduced) ? Math.round(at) : at;
      half.set(Math.abs(to - Math.round(to)) > 0.02);
      put(to);
      // A hair past a step is still that step.
      show(Math.max(0, Math.min(untracked(last), Math.ceil(to - 0.02))));
    },
  };
}

/** `bar` is for a course worth going through. Two or three pictures need only the two buttons. */
export function Timeline(props: { id: string; clock: Clock; bar: boolean; words: (step: number) => string }) {
  const { clock: it } = props;
  return (
    <View style={{ gap: t.gap.inline }}>
      <If when={props.bar}>
        <Bar id={props.id + "-bar"} clock={it} words={props.words} />
      </If>
      <View class="flex-row flex-wrap items-center justify-between" style={{ gap: t.gap.inline }}>
        <If when={props.bar}>
          <View class="flex-row items-center" style={{ gap: t.space[4] }}>
            <Action
              id={props.id + "-play"}
              icon={it.on() ? "pause" : it.over() ? "reset" : "play"}
              label={it.on() ? "暂停" : it.over() ? "重播" : "播放"}
              iconOnly={compact()}
              size="large"
              swapLabel
              onPress={() => (it.on() ? it.stop() : it.play())}
            />
            <Tempo id={props.id + "-tempo"} />
          </View>
        </If>
        <View class="ml-auto">
          <StepActions id={props.id} first={it.now() === 0} last={it.over()} previous={() => it.go(it.now() - 1)} next={it.next} />
        </View>
      </View>
    </View>
  );
}

function Bar(props: { id: string; clock: Clock; words: (step: number) => string }) {
  const { clock: it } = props;
  const thumb = t.space[24];
  const width = signal(0);
  const focused = signal(false);
  let slider: SliderRef;
  const last = () => Math.max(1, it.count() - 1);
  const room = () => Math.max(0, width() - thumb);
  const at = (x: number) => Math.max(0, Math.min(last(), ((x - thumb / 2) / Math.max(1, room())) * last()));
  const along = (from: number, to: number) => it.value.interpolate({ inputRange: [0, last()], outputRange: [from, to] });
  // Near a mark means the mark.
  const press = (x: number) => {
    const to = at(x);
    const mark = Math.round(to);
    it.hold(Math.abs(to - mark) * (room() / last()) < t.space[8] ? mark : to);
  };
  return (
    <View
      onLayout={(e) => width.set(e.bounds.size.width)}
      style={{ height: t.hit.touch, borderRadius: t.radius.control, borderCurve: "continuous", boxShadow: focused() && inputModality() === "keyboard" ? ring() : undefined }}
    >
      {/* For keys and screen readers. It takes a finger on contact, so the pointer goes to the layer above. */}
      <Slider
        class="absolute inset-0"
        ref={(ref) => { slider = ref; }}
        testID={props.id}
        value={it.now()}
        min={0}
        max={last()}
        step={1}
        accessibilityLabel="进度"
        accessibilityValue={{ text: "第 " + (it.now() + 1) + " 步，共 " + it.count() + " 步。" + props.words(it.now()) }}
        onChange={(e) => {
          if (typeof e.value === "number" && e.value !== untracked(it.now)) it.go(e.value);
        }}
        onFocusIn={() => focused.set(true)}
        onFocusOut={() => focused.set(false)}
        trackStyle={{ height: t.hit.touch }}
        thumbStyle={{ width: thumb, height: thumb }}
      />
      <If when={room() > 0}>
        <View class="absolute inset-0 justify-center" accessible={false} accessibilityElementsHidden style={{ pointerEvents: "none" }}>
          <View style={{ position: "absolute", left: thumb / 2, width: room(), height: t.space[4], borderRadius: t.space[4] / 2, overflow: "hidden", backgroundColor: tint("divider") }}>
            <View style={{ width: room(), height: t.space[4], backgroundColor: ink("action"), transform: [{ translateX: along(-room(), 0) }] }} />
          </View>
          {Array.from({ length: it.count() }, (_, i) => (
            <View
              style={{
                position: "absolute",
                left: thumb / 2 + (room() * i) / last() - t.optical.limit,
                width: 2 * t.optical.limit,
                height: t.space[8] + t.optical.limit,
                borderRadius: t.optical.limit,
                backgroundColor: ink(i <= it.now() ? "action" : "outline"),
              }}
            />
          ))}
          <View
            style={{
              position: "absolute",
              left: 0,
              width: thumb,
              height: thumb,
              borderRadius: thumb / 2,
              backgroundColor: tint("thumb"),
              boxShadow: "0 0 0 " + t.component.focus.width + "px " + ink("action"),
              transform: [{ translateX: along(0, room()) }],
            }}
          />
        </View>
      </If>
      <View
        testID={props.id + "-scrub"}
        class="absolute inset-0"
        style={{ cursor: "pointer" }}
        accessible={false}
        focusable={false}
        onPress={(e) => {
          slider.focus();
          press(e.position.x);
        }}
        // Sideways only. An upright swipe belongs to the page.
        onMoveShouldSetResponder={(_, g) => Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy)}
        onResponderGrant={(e) => {
          it.hold(at(e.locationX));
          return true;
        }}
        onResponderMove={(e) => it.hold(at(e.locationX))}
        onResponderTerminationRequest={() => false}
      />
    </View>
  );
}

/** Whether it is still in front of the reader: its middle is on screen. */
export const inView = async (node: ViewRef | null) => {
  const at = await node?.measure();
  const middle = at ? at.pagePosition.y + at.bounds.size.height / 2 : -1;
  return middle >= 0 && middle <= windowSize().height;
};
/** The words of the step. They keep the height of the longest, so the picture under them holds still. */
export function Told(props: { id: string; texts: readonly string[]; now: number }) {
  const tall = signal<Record<number, number>>({});
  return (
    <View style={{ minHeight: Math.max(0, ...Object.values(tall())) }}>
      {props.texts.map((text, i) => (
        <Text
          testID={i === props.now ? props.id + "-label" : undefined}
          accessible={i === props.now}
          accessibilityElementsHidden={i !== props.now}
          accessibilityLiveRegion={i === props.now ? "polite" : undefined}
          onLayout={(e) => {
            const height = e.bounds.size.height;
            if (untracked(tall)[i] !== height) tall.update((all) => ({ ...all, [i]: height }));
          }}
          style={{ ...tool.content, color: ink("title"), opacity: i === props.now ? 1 : 0, ...(i ? { position: "absolute", top: 0, left: 0, right: 0 } : {}) }}
        >
          {text}
        </Text>
      ))}
    </View>
  );
}
