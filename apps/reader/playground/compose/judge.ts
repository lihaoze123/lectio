// What an answer is worth. No view here: a lesson and the learning flow judge alike.
import type { Question } from "./manifest";

/** Parts touched, in order. For blanks what stands in each, for words of one's own the text. */
export type Given = readonly string[];

const normal = (s: string) => s.normalize("NFKC").trim();
export const fits = (given: string | undefined, answer: string) => normal(given ?? "") === normal(answer);

export const empty = (given: Given) => !given.some((x) => normal(x) !== "");
/** Whether there is enough to look at. */
export function filled(task: Question, given: Given): boolean {
  if (task.use === "fill") return task.blanks!.every((_, i) => normal(given[i] ?? "") !== "");
  return !empty(given);
}
export function passed(task: Question, given: Given): boolean {
  if (task.use === "fill") return task.blanks!.every((b, i) => fits(given[i], b.answer));
  if (task.use === "reveal" || task.use === "write") return false;
  const answer = task.answer ?? [];
  return given.length === answer.length && answer.every((id) => given.includes(id));
}
/** The word for the slip met first, when the author has one. */
export function slip(task: Question, given: Given): string | undefined {
  if (!task.notes) return undefined;
  if (task.use !== "fill") {
    const at = given.find((id) => !task.answer?.includes(id) && task.notes![id]);
    return at === undefined ? undefined : task.notes[at];
  }
  const at = task.blanks!.findIndex((b, i) => !fits(given[i], b.answer) && task.notes![normal(given[i] ?? "")]);
  return at < 0 ? undefined : task.notes[normal(given[at])];
}
