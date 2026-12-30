import type { ImageAsset } from "nsh";
// What the compiler makes of a lesson. Written by packages/compiler/src/lesson.ts.
export type Question = {
  name: string;
  use: "mark" | "pick" | "fill" | "reveal" | "write" | "order" | "sort" | "match" | "connect" | "assemble" | "walk";
  label: string;
  // The second-level heading it stands under.
  under?: string;
  // Said in words, not pointed at in the content. The parts are these ids.
  options?: readonly { id: string; text: string }[];
  // Things to move, as they first lie: the slips of <Order> and <Sort>, the left side
  // of <Match> and <Connect>, the words of <Assemble>. `answer` then has the place of
  // each by its number, or for <Order> and <Assemble> the numbers of the slips in a row.
  pieces?: readonly string[];
  // Where they go: the boxes of <Sort>, or the right side.
  places?: readonly string[];
  heads?: readonly [string, string];
  // Only one slip in each box.
  one?: boolean;
  // What stands before the line of <Assemble>, and every line that is right.
  lead?: string;
  ways?: readonly (readonly string[])[];
  // One step after another, from the first of these. `to` has the one that comes next.
  // At the end nothing is right. Nothing is judged behind the first wrong step.
  path?: readonly { right: readonly string[]; to: readonly number[]; name: string; notes?: Readonly<Record<string, string>> }[];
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
// One thing to learn, written under the heading that teaches it.
export type Taught = { id: string; title: string; goal?: string; aliases?: string; under: string };
// One paragraph, heading, table row or line of code, as it is found by its words.
export type Passage = {
  text: string;
  // The heading of the first or second level it stands under, itself if it is one.
  under?: string;
  board?: string;
};
// A formula on a line of its own, as outlines in em. See crates/notation.
export type Plan = {
  paths: readonly string[];
  terms: readonly {
    width: number;
    height: number;
    depth: number;
    // What it begins with, where a line may break before it.
    sign?: string;
    shapes: readonly { x: number; y: number; path: number; scale: number; stroke: boolean }[];
    rules: readonly { x: number; y: number; width: number; thickness: number }[];
    labels: readonly { x: number; y: number; scale: number; text: string }[];
  }[];
};
export type Built = {
  files: readonly { name: string; source: string }[];
  // Runs in the sandbox only. The answers are not in it.
  program: string;
  manifest: {
    sdk: string;
    title?: string;
    headings: readonly { level: number; text: string }[];
    points: readonly Taught[];
    questions: readonly Question[];
    // The words of the page and of its walks. No question is in it.
    text: readonly Passage[];
    formulas: Readonly<Record<string, Plan>>;
    // Photos, by the name the program has for them: the file in the package.
    pictures?: Readonly<Record<string, string>>;
  };
  /** The photos themselves, by that file. */
  photos?: Readonly<Record<string, string | ImageAsset>>;
};
