// What stands around the flow, and is not the same in the app and in the specimen.
// Left out: there is no such line, and nothing in its place.
import type { JSX } from "nsh";
import type { Flow } from "./course";
import type { Book } from "./outline";

/** Why a file is no course that can be read here. */
export type Trouble = "broken" | "alien" | "ahead" | "behind" | "full";
export type Got = { book: Book } | { trouble: Trouble };
/** Where courses come from. `pick` ends with nothing when the reader chose no file. */
export type Courses = { pick: () => Promise<(() => Promise<Got>) | undefined>; List?: () => JSX.Element };
type Part = (props: { flow: Flow }) => JSX.Element;
export type Host = {
  courses: (flow: Flow) => Courses;
  /** Writes a course to a file. It fails when it could not. */
  write?: (book: Book, to: "lectio" | "page" | "pdf") => Promise<void>;
  Backups?: Part;
  Updates?: Part;
  /** The first line of the settings, when there is something to say. */
  News?: Part;
  /** What may open over any page. */
  Over?: Part;
  /** At the end of the settings. */
  Tools?: Part;
  version?: () => string;
};
