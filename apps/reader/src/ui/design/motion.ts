// Every duration, curve and spring of the design lives here. A component names
// the reason something moves, and gets the timing that belongs to it.
// One press moves one thing, the rest only changes color. What is pressed often stays
// quiet: only a result and an end bounce. scripts/check-design.py keeps it that way.
import { LayoutAnimation, cleanup, createAnimatedValue, effect, signal, untracked, type AnimatedValue } from "nsh";
import { pilot, reduced, t } from "./theme";

const m = t.pilot.motion;
const easing = "easeOut" as const;

// The playground can stretch every motion to look at its order. Never saved.
export const slowMotion = signal(false);
const slowdown = 5;
const pace = () => (slowMotion() ? slowdown : 1);
const ms = (duration: number) => (reduced() ? 0 : duration * pace());

// What moves springs: quick to start, slow to stop, and turned round halfway it keeps its
// speed. The reader itself still runs for a fixed time, until it is rebuilt.
/** A spring goes too far by a share of the way it came. Over a long one that is a lot, so it is damped more. */
function tamed(ratio: number, far: number) {
  const least = Math.log(Math.max(1, Math.abs(far) / m.spring.over));
  return Math.max(ratio, least / Math.hypot(Math.PI, least));
}
type Kind = "release" | "small" | "medium" | "large" | "land";
/** Time stretched by n divides stiffness by n² and damping by n, keeping the shape. */
const physics = (kind: Kind, far = 0) => {
  const { stiffness } = m.spring[kind];
  const ratio = tamed(m.spring[kind].ratio, far);
  return { stiffness: stiffness / pace() ** 2, damping: (2 * ratio * Math.sqrt(stiffness)) / pace() };
};
/** For what fades in or out, or draws a line: most of it is there at once. */
const swift = (): "easeOut" | Curve => (pilot() ? [0.2, 0, 0, 1] : easing);
type Curve = [number, number, number, number];

// 回应: a hover, a press, a chosen color. Nothing travels.
export const respond = () => ms(m.respond.rest);
export const press = (down: boolean) => ms(down ? m.respond.press : m.respond.rest);

// A finger on a page that scrolls is reported only once it is clear that it does not
// scroll. A quick tap goes down and up in the same instant, so being down lasts long
// enough to be seen. Color and depth are no travel: reduced motion keeps them.
// `depth` is how far the face goes in. On the way back it comes up a little too far.
export function pressing(depth: () => number = () => 0) {
  const down = signal(false);
  const sink = createAnimatedValue(0);
  let was = false;
  let deep = 0;
  effect(() => {
    const now = down();
    untracked(() => {
      // It comes back as far as it went in, though it may be switched off by now.
      if (now && !was) deep = reduced() ? 0 : depth();
      if (now !== was && deep) push(sink, now, deep);
      was = now;
    });
  });
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  cleanup(stop);
  return {
    down,
    sink,
    on: {
      onPressDown: () => {
        stop();
        since = Date.now();
        down.set(true);
      },
      onPressUp: () => {
        stop();
        timer = setTimeout(() => down.set(false), Math.max(0, 2 * t.motion.pressIn - (Date.now() - since)));
      },
    },
  };
}

/** Pushed in by `depth` while it is held. */
function push(value: AnimatedValue, down: boolean, depth: number) {
  if (reduced()) value.set(down ? depth : 0);
  else if (down) void value.timing(depth, { duration: press(true), easing });
  else if (depth) void value.timing(-depth / 2, { duration: press(false), easing }).then(({ finished }) => {
    // A pixel or two needs the tight spring: the soft ones would trail for most of a second.
    if (finished) void value.spring(0, physics("release"));
  });
}

// 就位: a part of the interface moves inside its bounds and stops there.
export const place = () => ms(m.place);
export const travel = () => ({ duration: place(), easing });
/** The smaller it is, the quicker it gets there. */
export async function glide(value: AnimatedValue, to: number, size: "small" | "medium" | "large" = "small") {
  if (!reduced()) return pilot() ? value.spring(to, physics(size)) : value.timing(to, travel());
  value.set(to);
  return { finished: true };
}

// The same, for a part that changes its size as well. Call it right before the change.
export function rearrange() {
  if (reduced()) return;
  const fade = { type: "easeOut", property: "opacity" } as const;
  LayoutAnimation.configureNext({ duration: place(), create: fade, update: { type: "spring", ...physics("large") }, delete: fade });
}

// 落定: what the reader did has come to its result. Dragged and let go, it overshoots a little.
/** `far` is how far away it was let go. */
export function settle(value: AnimatedValue, to: number, far: number) {
  return value.spring(to, physics("land", far));
}

// What the reader did turned out right. It jumps once, on the spot.
const spring = () => {
  const w = (2 * Math.PI) / (m.teach.hop * pace());
  return { stiffness: w * w * 1e6, damping: 2 * (1 - m.bounce.lively) * w * 1e3 };
};
/** Thrown `by` this far once. All the rest is the fall. */
function toss(value: AnimatedValue, home: number, by: number, { stiffness, damping } = spring()) {
  const w = Math.sqrt(stiffness);
  const ratio = damping / (2 * w);
  const k = Math.sqrt(1 - ratio * ratio);
  void value.spring(home, { stiffness, damping, velocity: by * w * Math.exp((ratio / k) * Math.atan2(k, ratio)) });
}
/** One small jump, for what turned out right. */
function hop(value: AnimatedValue, height: number, delay = 0) {
  if (reduced()) return;
  setTimeout(() => toss(value, 0, -height), delay);
}
/** Jumps once when it turns out right, and not when it is opened again. Several go in `turn`. */
export function rejoice(right: () => boolean, height: number, turn: () => number = () => 0) {
  const up = createAnimatedValue(0);
  let was = untracked(right);
  effect(() => {
    const now = right();
    untracked(() => {
      if (now && !was) hop(up, height, turn());
      was = now;
    });
  });
  return up;
}

// It turned out wrong. Only the place that is wrong shakes its head, and only once.
const refusal = () => {
  const w = (2 * Math.PI) / (m.refuse.swing * pace());
  return { stiffness: w * w * 1e6, damping: 2 * m.refuse.ratio * w * 1e3 };
};
/** Shakes when it turns out wrong, and not when it is opened again. Several do so together. */
export function refuse(wrong: () => boolean) {
  const x = createAnimatedValue(0);
  let was = untracked(wrong);
  effect(() => {
    const now = wrong();
    untracked(() => {
      if (now && !was && !reduced()) toss(x, 0, m.refuse.shift, refusal());
      was = now;
    });
  });
  return x;
}
/** The words that say why come once the eye has seen where. They are there at once for whoever listens. */
export function afterwards(wrong: () => boolean) {
  const seen = createAnimatedValue(1);
  let was = untracked(wrong);
  effect(() => {
    const now = wrong();
    untracked(() => {
      if (now === was) return;
      was = now;
      if (!now || reduced()) return seen.set(1);
      seen.set(0);
      void seen.timing(1, { ...reveal(true), delay: ms(m.refuse.after) });
    });
  });
  return seen;
}

// 讲解: a cause and its effect.
export const teach = () => ms(m.teach.single);
export const teaching = (delay = 0) => ({ duration: teach(), delay, easing });
export const finale = () => ({ duration: ms(m.teach.total), easing });
export const follow = () => ({ duration: respond(), easing });
// An illustration already open gets its last mark a beat later.
export const afterthought = () => ({
  delay: ms(t.motion.pressIn),
  duration: ms(t.motion.normal - t.motion.pressIn),
  easing,
});
// The reader's own pace for demonstrations.
export const tempo = signal(1);
export const explain = () => teach() / tempo();
// A picture becomes the next one. The reader has to see who went where, so it
// takes longer, unless the next change is already here.
export const morph = (rapid: boolean, delay = 0) => ({ delay, duration: ms(rapid ? m.teach.rapid : m.teach.morph) / tempo(), easing: turning });
// Off quickly and in slowly, but not so quickly that the eye loses it.
const turning: Curve = [0.4, 0, 0.1, 1];
// One that goes on for seconds can be dragged through: halfway along the bar is halfway there.
const flowing: Curve = [0.42, 0, 0.58, 1];
// The same curve, to know how far it has come.
const bent = (s: number, a: number, b: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
function solve(share: number, by: readonly [number, number], to: readonly [number, number]) {
  let [low, high] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const s = (low + high) / 2;
    if (bent(s, ...by) < share) low = s;
    else high = s;
  }
  return share <= 0 ? 0 : share >= 1 ? 1 : bent(low, ...to);
}
export const along = (share: number) => solve(share, [turning[0], turning[2]], [0, 1]);
/** For one that flows, the other way round: after what share of the time it has come this far. */
export const reached = (far: number) => solve(far, [0, 1], [flowing[0], flowing[2]]);
// Eyes are in one place at a time. While a demonstration goes on by itself, the
// words come first, then the picture moves, then it rests.
export const reading = (words: string) => (400 + [...words].length * 120) / tempo();
/** They do not have to be read to the end before anything moves. What is left is made up for afterwards. */
export const lead = (words: string) => Math.min(reading(words), 1000 / tempo());
// A whole set that is right lights up in reading order, within the longest beat.
export function wave(index: number, count: number) {
  if (count < 2) return 0;
  return ms(index * Math.min(m.teach.wave, (m.teach.total - m.teach.single) / (count - 1)));
}
// Steps pressed faster than one replacement plays would lag behind the reader.
export const hurried = (since: number) => pilot() && since < m.teach.total * pace();
// One page out, the others up, the new one in: three beats that overlap.
export function replacement(evicts: boolean, rapid: boolean) {
  const timing = (duration: number, delay = 0) => ({ duration: ms(duration), delay: ms(delay), easing });
  if (!pilot()) {
    const move = timing(t.motion.normal);
    return {
      leave: { move, fade: timing(t.motion.pressIn) },
      shift: move,
      arrive: { move, fade: timing(t.motion.normal - t.motion.pressIn, t.motion.pressIn) },
    };
  }
  const only = timing(rapid ? m.teach.rapid : m.teach.single);
  if (rapid || !evicts) return { leave: { move: only, fade: only }, shift: only, arrive: { move: only, fade: only } };
  const leave = timing(m.teach.leave);
  const arrive = timing(m.teach.beat, m.teach.arriveAt);
  return {
    leave: { move: leave, fade: leave },
    shift: timing(m.teach.beat, m.teach.shiftAt),
    arrive: { move: arrive, fade: arrive },
  };
}

// 出入: it appears where it came from, and leaves faster than it came.
export const reveal = (visible: boolean) => ({ duration: ms(visible ? m.enter.content : m.exit), easing: swift() });
export const tipMotion = () =>
  pilot()
    ? {
        startingStyle: { opacity: 0 },
        style: { transitionProperty: "opacity", transitionDuration: ms(m.enter.tip) },
      }
    : {};
export const menuMotion = () =>
  pilot()
    ? {
        popupStartingStyle: {
          opacity: 0,
          transform: [{ translateY: -m.enter.shift }, { scale: m.enter.scale }],
        },
        popupEndingStyle: { opacity: 0, transitionDuration: ms(m.exit) },
      }
    : {};
const menuSpring = (): `spring(${string})` => {
  const { stiffness, damping } = physics("medium");
  return `spring(${stiffness}, ${damping})`;
};
export const menuSurface = (origin: string) => ({
  ...(pilot()
    ? {
        transformOrigin: origin,
        transitionProperty: "opacity, transform",
        transitionDuration: ms(m.enter.menu),
        transitionTimingFunction: menuSpring(),
      }
    : {}),
});

// 演: a step of a demonstration, acted out on one clock, so that it can be held
// anywhere and run backwards. Times are in ms at the author's own pace.
export const act = { come: m.teach.come, push: m.teach.push, hop: m.teach.hop, stagger: m.teach.stagger, turn: m.teach.morph, between: m.teach.between, flow: m.teach.flow };
/** From 0 to 1 while the clock goes from one place to another. `even`: the curve is in the places already. */
export const span = (clock: AnimatedValue, begins: number, ends: number, even = false) =>
  clock.interpolate({ inputRange: [begins, ends], outputRange: [0, 1], ...(even ? {} : { easing: turning }) });
/** How far a spring has come after `time`, when it takes about `lasts` to get there. `far` is the whole way. */
export function sprung(time: number, lasts: number, how: "soft" | "lively", far = 0) {
  if (time <= 0) return 0;
  const damp = tamed(1 - m.bounce[how], far);
  const [w, k] = [(2 * Math.PI) / lasts, Math.sqrt(1 - damp * damp)];
  return 1 - Math.exp(-damp * w * time) * (Math.cos(k * w * time) + (damp / k) * Math.sin(k * w * time));
}
/** By then nobody sees it move any more. */
export const rests = (lasts: number) => lasts * 1.2;
/** Runs the clock evenly. The curves are in what follows it. */
export const run = (duration: number) => ({ duration: duration / tempo() * pace(), easing: "linear" as const });
/** What was still going on when the reader pressed again is brought to its end. */
export const wind = () => ({ duration: ms(t.motion.pressIn), easing });
/** After its words a step rests this long before the next one. */
export const pause = (seconds?: number | null) => (seconds === undefined || seconds === null ? 900 : seconds * 1000) / tempo();

// 完成: a step, a round. It happens seldom, plays once, and one thing after another.
/** Swells for a moment, `delay` after the page is there. */
export function pop(value: AnimatedValue, by: number, delay = 0) {
  if (reduced()) return;
  setTimeout(() => toss(value, 1, by), delay * pace());
}
/** What the reader finished answers first, then the way grows on from it, then the next one. */
export const onward = { done: m.teach.come, way: 2 * m.teach.come, lasts: m.teach.push, next: 2 * m.teach.come + m.teach.push };
export const grow = () => ({ duration: ms(onward.lasts), delay: ms(onward.way), easing: turning });
/** Comes up out of nothing, in its turn. */
export function sprout(value: AnimatedValue, delay = 0) {
  if (reduced()) value.set(1);
  else setTimeout(() => void value.spring(1, spring()), delay);
}

/** Is put down in its place from a little above, once, when the page opens. */
export function alight(y: AnimatedValue, seen: AnimatedValue, from: number) {
  if (reduced()) return;
  y.set(-from);
  seen.set(0);
  void seen.timing(1, reveal(true));
  void settle(y, 0, -from);
}

/**
 * Work that may take a moment. `told` turns on only once it has taken long enough to be
 * noticed, and then stays long enough to be read: what is quick must not flicker.
 */
export function waiting() {
  const told = signal(false);
  let on = false;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    on = false;
    told.set(false);
  };
  cleanup(() => clearTimeout(timer));
  return {
    told,
    /** Whether it is under way, noticed or not. */
    on: () => on,
    start(tell?: () => void) {
      stop();
      on = true;
      timer = setTimeout(() => {
        since = Date.now();
        told.set(true);
        tell?.();
      }, t.motion.unnoticed);
    },
    /** The work is done. `then` shows what came of it. */
    done(then: () => void) {
      if (!on) return;
      clearTimeout(timer);
      const left = told() ? since + t.motion.readable - Date.now() : 0;
      const end = () => {
        stop();
        then();
      };
      if (left > 0) timer = setTimeout(end, left);
      else end();
    },
    /** Given up: nothing comes of it. */
    stop,
  };
}
