// What stands around the flow, and is not the same in the app and in the specimen.
// Left out: there is no such line, and nothing in its place.
import type { JSX } from "nsh";
import type { Backup, Flow } from "./course";
import type { Book } from "./outline";

/** Why a file is no course that can be read here. */
export type Trouble = "broken" | "alien" | "ahead" | "behind" | "full";
/** `keep` puts the file away for the next start. It says whether that worked. */
export type Got = { book: Book; keep?: () => Promise<boolean> } | { trouble: Trouble };
/** Where courses come from. `pick` ends with nothing when the reader chose no file. */
export type Courses = { pick: () => Promise<(() => Promise<Got>) | undefined>; List?: () => JSX.Element };
/** Where the records go, and where they come back from. Both end with nothing when the reader chose no file. */
export type Backups = {
  save: (from: Backup) => Promise<(() => Promise<void>) | undefined>;
  pick: () => Promise<(() => Promise<Backup | "broken" | "alien" | "ahead">) | undefined>;
  List?: () => JSX.Element;
};
export type Form = "lectio" | "html" | "pdf";
/** A course as a file. `ask` ends with nothing when the reader chose no place. */
export type Exports = {
  forms: readonly Form[];
  /** "unmade": the course is the trouble. It fails when the place is. */
  ask: (book: Book, to: Form) => Promise<(() => Promise<"done" | "stopped" | "unmade">) | undefined>;
  stop: () => void;
};
type Part = (props: { flow: Flow }) => JSX.Element;
export type Host = {
  courses: (flow: Flow) => Courses;
  exports?: () => Exports;
  /** Files that come by themselves: opened from the system, or dropped on the window as addresses. */
  arrivals?: { listen: (take: (load: () => Promise<Got>) => void) => () => void; at: (address: string) => () => Promise<Got> };
  backups?: (flow: Flow) => Backups;
  Updates?: Part;
  /** The first line of the settings, when there is something to say. */
  News?: Part;
  /** What may open over any page. */
  Over?: Part;
  /** At the end of the settings. */
  Tools?: Part;
  version?: () => string;
};
