// What the server, the page around the preview and the preview itself tell each other.
import type { Plan } from "../src/formula.ts";
import type { Question } from "../src/lesson.ts";
import type { Did } from "./replay.ts";

export type Fault = {
  // As the author knows it: from the folder of the lessons.
  file: string;
  path: string;
  // Missing when it is about the whole file.
  line?: number;
  column?: number;
  message: string;
  // The line itself.
  source?: string;
  // The lessons it is in.
  of: string[];
};
export type Entry = { number: string; id: string; title: string; headed: boolean; practice?: boolean };
/** What crates/press puts into an exported page, and what only the preview has. */
export type Book = {
  title: string;
  authors: string[];
  version: string;
  language: string;
  license?: string;
  homepage?: string;
  cut: false;
  chapters: { title: string; lessons: Entry[] }[];
  // Missing here: it has never compiled.
  lessons: Record<string, { program: string; questions: Question[]; formulas: Record<string, Plan>; pictures?: Record<string, string> }>;
  // The photos themselves, as addresses that hold them.
  pictures: Record<string, string>;
  preview: { version: number; open?: string; faults: Fault[]; notices: string[] };
};
/** On the window around the preview, which is the one that talks with Vite. */
export type Server = {
  next: (after: number) => Promise<Book>;
  stopped: (lesson: string, log: Did[]) => void;
  at: (lesson: string) => void;
  edit: (path: string, line: number) => void;
};
