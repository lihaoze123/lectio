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
