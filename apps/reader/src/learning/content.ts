import type { Part, Instance, Generator } from "./behavior";
// All distribution data crosses the Rust validator. No JSX or authored code is evaluated.
export type Citation = { id: string; title: string; locator?: string; url?: string };
export type Asset = { id: string; mime: "image/png" | "image/jpeg"; data: string };
export interface Book {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  version: string;
  citations?: Citation[];
  lectures: Lecture[];
  concepts: Concept[];
  questions: Question[];
  plans: Plan[];
  path: ({ concept: string } | { plan: string })[];
}
export interface Lecture {
  id: string;
  title: string;
  headline: string;
  sections: Section[];
}
export interface Section {
  anchor: string;
  title: string;
  teaches: string[];
  references: string[];
  blocks: Block[];
}
export type TracePort = "step" | "frames";
export type TraceBlock = {
  kind: "trace";
  id: string;
  sequence: number[];
  frames: 3 | 4;
  alt: string;
  bind?: Partial<Record<TracePort, { trace: string; field: TracePort }>>;
};
export type Capture = { kind: "fifo-victim-v1"; trace: string; at: number };
export type Captured = { frames: 3 | 4; queue: number[]; next: number };
export type Block =
  | { kind: "text"; markdown: string }
  | { kind: "code"; language: string; source: string }
  | { kind: "math"; tex: string }
  | { kind: "image"; asset: string; alt: string }
  | { kind: "cite"; citation: string }
  | { kind: "activity"; question: string; record: boolean }
  | TraceBlock
  | { kind: "steps"; trace: string; steps: { at: number; caption: string }[] }
  | { kind: "fallback"; capability: string; alt: string }
  // These three tags only exist in Learning.tsx. The distribution format rejects them.
  | { kind: "fifo" }
  | { kind: "walkthrough" }
  | { kind: "prediction" }
  | { kind: "reflect"; prompt: string; answer: string; criteria: string[] };
export interface Concept {
  id: string;
  title: string;
  definition: string;
  aliases?: string[];
  requires?: string[];
  related?: string[];
  partOf?: string[];
  objectives?: string[];
}
interface Stem {
  id: string;
  targets: string[];
  scope: "inline" | "standalone";
  prompt: string;
  explanation: string;
  hint: string;
  lecture: string;
  anchor: string;
}
export interface Choice extends Stem {
  options: string[];
  correct: number;
  feedback: string[];
  parts?: undefined;
  generator?: undefined;
  capture?: never;
  captured?: never;
  instance?: undefined;
  timing?: undefined;
}
export interface Composite extends Stem {
  parts: Part[];
  generator?: Generator;
  capture?: Capture;
  captured?: Captured;
  instance?: Instance;
  timing?: "submit" | "immediate" | "checkpoint";
  options?: never;
  correct?: never;
  feedback?: never;
}
export type Question = Choice | Composite;
export interface Plan {
  id: string;
  title: string;
  questions: string[];
  mode?: "practice" | "exam";
  reserve?: boolean;
  // Only the final slot can be replaced, and only for the indicated missed question.
  review?: { missed: string; variant: string };
}
