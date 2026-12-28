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
  if (task.use === "match") return given.length === task.pieces!.length && given.every(Boolean);
  if (task.use === "sort") return given.filter(Boolean).length === (task.one ? task.places!.length : task.pieces!.length);
  return !empty(given);
}
export function passed(task: Question, given: Given): boolean {
  if (task.use === "fill") return task.blanks!.every((b, i) => fits(given[i], b.answer));
  if (task.use === "reveal" || task.use === "write") return false;
  const answer = task.answer ?? [];
  if (task.ways) return task.ways.some((way) => way.join("\n") === given.map((i) => task.pieces![Number(i)]).join("\n"));
  if (task.pieces) return given.length === answer.length && answer.every((x, i) => x === given[i]);
  return given.length === answer.length && answer.every((id) => given.includes(id));
}
/** The answer in words, where it cannot be seen on the content. */
export function inWords({ use, pieces = [], places = [], answer = [], blanks }: Question): string {
  if (blanks) return blanks.map((b) => b.answer).join("，");
  if (use === "order") return answer.map((x, i) => i + 1 + ". " + pieces[Number(x)]).join("　");
  if (use === "assemble") return answer.map((x) => pieces[Number(x)]).join(" ");
  if (use === "sort") return places.map((name, i) => name + "：" + pieces.filter((_, n) => answer[n] === String(i)).join("、")).join("；");
  return pieces.map((name, i) => name + "：" + (answer[i] ? places[Number(answer[i])] : "没有")).join("；");
}
/** The word for the slip met first, when the author has one. */
export function slip(task: Question, given: Given): string | undefined {
  if (!task.notes) return undefined;
  if (task.pieces) return undefined;
  if (task.use !== "fill") {
    const at = given.find((id) => !task.answer?.includes(id) && task.notes![id]);
    return at === undefined ? undefined : task.notes[at];
  }
  const at = task.blanks!.findIndex((b, i) => !fits(given[i], b.answer) && task.notes![normal(given[i] ?? "")]);
  return at < 0 ? undefined : task.notes[normal(given[at])];
}
