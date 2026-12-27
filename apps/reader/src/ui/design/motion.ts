// Every duration, curve and spring of the design lives here. A component names
// the reason something moves, and gets the timing that belongs to it.
// scripts/check-motion.py keeps the numbers from growing back elsewhere.
import { signal, type AnimatedValue } from "nsh";
import { pilot, reduced, t } from "./theme";

const m = t.pilot.motion;
const easing = "easeOut" as const;

// The playground can stretch every motion to look at its order. Never saved.
export const slowMotion = signal(false);
const slowdown = 5;
const pace = () => (slowMotion() ? slowdown : 1);
const ms = (duration: number) => (reduced() ? 0 : duration * pace());

// 回应: a hover, a press, a chosen color. Nothing travels.
export const respond = () => ms(m.respond.rest);
export const press = (down: boolean) => ms(down ? m.respond.press : m.respond.rest);

// 就位: a part of the interface moves inside its bounds and stops there.
export const place = () => ms(m.place);
export const travel = () => ({ duration: place(), easing });
export function glide(value: AnimatedValue, to: number) {
  if (reduced()) value.set(to);
  else void value.timing(to, travel());
}

// 落定: only for what the reader dragged and let go. The one motion that may overshoot.
export function settle(value: AnimatedValue, to: number) {
  // Time stretched by n divides stiffness by n² and damping by n, keeping the shape.
  return value.spring(to, {
    stiffness: m.settle.stiffness / pace() ** 2,
    damping: m.settle.damping / pace(),
  });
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
export const reveal = (visible: boolean) => ({ duration: ms(visible ? m.enter.content : m.exit), easing });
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
export const menuSurface = (origin: string) => ({
  ...(pilot()
    ? {
        transformOrigin: origin,
        transitionProperty: "opacity, transform",
        transitionDuration: ms(m.enter.menu),
        transitionTimingFunction: "ease-out" as const,
      }
    : {}),
});
