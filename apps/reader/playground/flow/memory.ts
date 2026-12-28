// When a point is worth asking again. FSRS-6 with its default weights, at the
// aim of remembering nine times in ten:
// https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
// It was made for cards. Here one point is one card, and the question changes.
// Of its four grades two are used: the reader knew it, or did not.
export type Memory = { stability: number; difficulty: number; last: number; due: number };

const w = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483,
  0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];
const [again, good, easy] = [1, 3, 4];
const factor = 0.9 ** (-1 / w[20]) - 1;
const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const firstDifficulty = (grade: number) => w[4] - Math.exp(w[5] * (grade - 1)) + 1;

/** `today` counts days. */
export function review(now: Memory | undefined, knew: boolean, today: number): Memory {
  const grade = knew ? good : again;
  let stability = w[grade - 1];
  let difficulty = firstDifficulty(grade);
  if (now) {
    const { stability: s, difficulty: d } = now;
    const days = Math.max(0, today - now.last);
    const left = (1 + (factor * days) / s) ** -w[20];
    if (!days) {
      const grown = s ** -w[19] * Math.exp(w[17] * (grade - 3 + w[18]));
      stability = s * (knew ? Math.max(1, grown) : grown);
    } else if (knew) stability = s * (1 + Math.exp(w[8]) * (11 - d) * s ** -w[9] * (Math.exp((1 - left) * w[10]) - 1));
    else stability = Math.min(s / Math.exp(w[17] * w[18]), w[11] * d ** -w[12] * ((s + 1) ** w[13] - 1) * Math.exp((1 - left) * w[14]));
    const moved = d - (w[6] * (grade - 3) * (10 - d)) / 9;
    difficulty = w[7] * firstDifficulty(easy) + (1 - w[7]) * moved;
  }
  stability = between(stability, 0.001, 36500);
  // At this aim the days to wait are the stability itself.
  return { stability, difficulty: between(difficulty, 1, 10), last: today, due: today + Math.max(1, Math.round(stability)) };
}
/** The reader's own day, not that of Greenwich. */
export const dayOf = (time: number) => Math.floor((time - new Date(time).getTimezoneOffset() * 60_000) / 86_400_000);
