// Where a lesson runs. The app has its own sandbox, an exported page the browser's.
import type { Checked } from "./check";

export type Running = { send: (event: object) => void; close: () => void };
/** `took` gets every checked tree, `stopped` the reason the lesson ended. */
export type Sandbox = (program: string, took: (tree: Checked[]) => void, stopped: (why: string) => void) => Running;
let sandbox: Sandbox | undefined;
export const runLessonsIn = (own: Sandbox) => {
  sandbox = own;
};
export const run: Sandbox = (...lesson) => {
  if (!sandbox) throw Error("runLessonsIn has not been called");
  return sandbox(...lesson);
};
export const reason = (error: unknown) => String((error as Error)?.message ?? error).split("\n")[0];
