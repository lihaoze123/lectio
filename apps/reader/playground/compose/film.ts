// When each picture of a film turns into the next one, before anything moves.
import { act, reached } from "../../src/ui/design/motion";
import type { Act } from "./timeline";

/** The pictures of one step, by number. A smooth one was drawn for every bit of the way. */
export type Beat = { frames: readonly number[]; smooth?: boolean };
/** `begins` and `ends` are ms since the step began. */
export type Turn = { from: number; to: number; begins: number; ends: number; smooth?: boolean };

export function cut(beats: readonly Beat[]): (Act & { turns: Turn[] })[] {
  let last = beats[0]?.frames[0] ?? 0;
  return beats.map(({ frames, smooth }, i) => {
    if (!i) return { lasts: 0, turns: [] };
    const turns: Turn[] = [];
    let time = 0;
    const turn = (to: number) => {
      if (time) time += act.between;
      turns.push({ from: last, to, begins: time, ends: (time += act.turn) });
      last = to;
    };
    if (!smooth) frames.forEach(turn);
    else {
      // It goes on from what stands there. Something else first turns into where it begins.
      if (frames[0] !== last) turn(frames[0]);
      const steps = frames.length - 1;
      for (let n = 1; n <= steps; n++) turns.push({ from: frames[n - 1], to: frames[n], begins: time + act.flow * reached((n - 1) / steps), ends: time + act.flow * reached(n / steps), smooth });
      time += act.flow;
      last = frames[steps];
    }
    return { lasts: time, turns };
  });
}
