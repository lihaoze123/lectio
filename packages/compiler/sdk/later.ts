// Nothing in a lesson runs later: what Preact puts off is done before the event ends.
import { options } from "preact";

const queue: (() => void)[] = [];
options.debounceRendering = (run) => void queue.push(run);
(options as { requestAnimationFrame?: unknown }).requestAnimationFrame = (run: () => void) => void queue.push(run);
export function flush() {
  for (let i = 0; queue.length; i++) {
    if (i > 2000) throw Error("组件不停地改自己的状态，已经停下");
    queue.shift()!();
  }
}
