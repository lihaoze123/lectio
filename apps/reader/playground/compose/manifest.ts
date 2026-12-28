// What the compiler makes of a lesson. Written by packages/compiler/src/lesson.ts.
export type Question = {
  name: string;
  use: "mark" | "pick" | "fill" | "reveal" | "write";
  label: string;
  // The second-level heading it stands under.
  under?: string;
  // Said in words, not pointed at in the content. The parts are these ids.
  options?: readonly { id: string; text: string }[];
  // Parts that take part. Left out: all of them.
  among?: readonly string[];
  answer?: readonly string[];
  blanks?: readonly { part: string; answer: string; code?: boolean }[];
  right?: string;
  wrong?: string;
  hint?: string;
  // What to say about one wrong part, in place of `wrong`. For a blank, by what was filled in.
  notes?: Readonly<Record<string, string>>;
};
export type Built = {
  files: readonly { name: string; source: string }[];
  // Runs in the sandbox only. The answers are not in it.
  program: string;
  manifest: {
    sdk: string;
    title?: string;
    headings: readonly { level: number; text: string }[];
    questions: readonly Question[];
    text: string;
  };
};
