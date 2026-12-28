import { simulate } from "../src/learning/trace";

// The FIFO run that the samples share: more frames, more faults.
export const trace = simulate([1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5], 3);
