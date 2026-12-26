import { context } from "nsh";

// Kept only across a compatible author preview refresh. Each render owns a
// new holder so a late blur from the retired window cannot erase its successor.
export type Caret = { field: string; text: string; start: number; end: number };
export type PreviewInput = { restore?: Caret; current?: Caret };
export const TrialInput = context<PreviewInput | undefined>(undefined);
