// The questions to practise. They are written like a lesson, in files named
// *.practice.mdx beside it, and each stands under the heading it is about.
import { lessons } from "../compose/lessons.generated";
import type { Question } from "../compose/manifest";

export type Quiz = { id: string; file: string; task: Question };
export const quizzes: Record<string, Quiz> = Object.fromEntries(
  Object.entries(lessons)
    .filter(([file]) => file.endsWith(".practice"))
    .flatMap(([file, { manifest }]) => manifest.questions.map((task) => [task.name, { id: task.name, file, task }])),
);
// Said in the reader's own words, then laid beside a model. It has no grade.
export const isTold = (q: Quiz) => q.task.use === "write";
