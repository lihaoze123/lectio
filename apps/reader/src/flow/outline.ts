// Book, chapter, section, point. Points without a lesson are titles only, and say so.
import type { ImageAsset } from "nsh";
import type { Runs } from "../compose/lesson";
import type { Passage, Question } from "../compose/manifest";

// A question to practise. It is written like a lesson, in a file named *.practice.mdx
// beside it, and stands under the heading it is about.
export type Quiz = { id: string; file: string; task: Question };
// Said in the reader's own words, then laid beside a model. It has no grade.
export const isTold = (q: Quiz) => q.task.use === "write";
// What runs, and the words of its page, to be looked up.
export type Lesson = Runs & { manifest: { text: readonly Passage[] } };

export type Point = {
  kind: "point";
  id: string;
  title: string;
  goal: string;
  aliases: string;
  // The lesson of its section, and the heading there under which it is taught.
  lesson?: string;
  part: string;
  // The file with the questions of its section.
  practice?: string;
  chapter: number;
  section: string;
};
export type Drill = { kind: "drill"; id: string; title: string; questions: string[]; chapter: number; section: string };
export type Step = Point | Drill;
export type Section = { id: string; number: string; title: string; chapter: number; steps: Step[] };
export type Chapter = { title: string; sections: Section[] };
// Without a picture from its author, a book gets a cover drawn by the app.
export type Book = {
  id: string;
  title: string;
  version: string;
  // Tells two files apart that call themselves the same version.
  print?: string;
  cover?: ImageAsset | string;
  chapters: Chapter[];
  sets: Exam[];
  // By the names its points and questions have for them.
  lessons: Readonly<Record<string, Lesson>>;
  quizzes: Readonly<Record<string, Quiz>>;
};
// Made by the author as a whole, and done as one.
export type Exam = { id: string; title: string; note?: string; questions: string[] };

// A title alone cannot be opened.
export const written = (step: Step) => (step.kind === "point" ? !!step.lesson : step.questions.length > 0);
export const isPoint = (step: Step): step is Point => step.kind === "point";
// A question names its point by the heading it was written under.
export const teaches = (step: Step, quiz: Quiz): step is Point =>
  isPoint(step) && step.practice === quiz.file && (step.part || step.title) === quiz.task.under;

// A whole textbook has hundreds of points and questions, and every page asks which belong
// together. A book does not change once it is there, so that is looked up only once.
type Index = {
  sections: readonly Section[];
  steps: readonly Step[];
  // By chapter.
  points: readonly (readonly Point[])[];
  step: Map<string, Step>;
  owner: Map<string, Point>;
  asked: Map<string, string[]>;
};
const indexes = new WeakMap<Book, Index>();
export function indexOf(book: Book): Index {
  let index = indexes.get(book);
  if (index) return index;
  const sections = book.chapters.flatMap((c) => c.sections);
  const steps = sections.flatMap((s) => s.steps);
  index = { sections, steps, points: book.chapters.map((_, c) => steps.filter(isPoint).filter((s) => s.chapter === c)), step: new Map(), owner: new Map(), asked: new Map() };
  const taught = new Map<string, Point[]>();
  for (const s of steps) {
    if (!index.step.has(s.id)) index.step.set(s.id, s);
    if (isPoint(s) && s.practice) taught.set(s.practice, [...(taught.get(s.practice) ?? []), s]);
  }
  for (const [id, quiz] of Object.entries(book.quizzes)) {
    const point = taught.get(quiz.file)?.find((s) => teaches(s, quiz));
    if (!point) continue;
    index.owner.set(id, point);
    index.asked.set(point.id, [...(index.asked.get(point.id) ?? []), id]);
  }
  indexes.set(book, index);
  return index;
}
export const sectionsOf = (book: Book) => indexOf(book).sections;
export const stepsOf = (book: Book) => indexOf(book).steps;
