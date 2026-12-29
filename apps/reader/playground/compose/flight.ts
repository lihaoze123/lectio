// What a picture is on its way from and to. A change that comes before the last
// one has arrived starts from wherever things are by then.
import { computed, createAnimatedValue, effect, signal, untracked, type AnimatedNode, type AnimatedValue } from "nsh";
import { along, morph } from "../../src/ui/design/motion";

/** `go` runs from 0 to 1 while the picture before turns into this one. */
export type Flying<S> = S & { go?: AnimatedNode };
/** A picture of a film: the one it comes from, and how far along it is by the clock of the steps. */
export type Reel<T> = { from?: T; go?: AnimatedNode };
/**
 * `still` is a picture at rest. `start` is the same picture on its way there, when
 * `share` of the way to the old one is done, or nothing when it has to jump.
 */
export function flight<T, S extends object>(next: () => T, wait: () => number, still: (thing: T) => S, start: (thing: T, old: S, share: number) => S | undefined, film?: () => Reel<T> | undefined) {
  let thing = untracked(next);
  let state: Flying<S> & { go?: AnimatedValue } = still(thing);
  let [began, lasts] = [0, 0];
  let way = untracked(() => morph(false));
  const done = signal<AnimatedValue | undefined>(undefined);
  const step = (to: T): typeof state => {
    const now = Date.now();
    way = untracked(() => (now - began < lasts ? morph(true) : morph(false, wait())));
    const share = state.go ? along(Math.min(1, (now - began) / lasts)) : 1;
    const made = way.duration ? start(to, state, share) : undefined;
    [began, lasts] = made ? [now + way.delay, way.duration] : [0, 0];
    return made ? { ...made, go: createAnimatedValue(0) } : still(to);
  };
  const scene = computed((): Flying<S> => {
    const to = next();
    const reel = film?.();
    if (reel) {
      const made = reel.from && reel.go && start(to, still(reel.from), 1);
      return made ? { ...made, go: reel.go } : still(to);
    }
    if (to !== thing) state = step(to);
    else if (state.go && done() === state.go) state = still(to);
    thing = to;
    return state;
  });
  effect(() => {
    const { go } = scene();
    if (go && go === state.go) void state.go.timing(1, untracked(() => way)).then(() => done.set(go as AnimatedValue));
  });
  return scene;
}
