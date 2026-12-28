import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** What a lesson may draw, as the Rust side lists it. A page has to check it too. */
export const words = (): [string, string] => {
  const rust = readFileSync(resolve(import.meta.dirname, "../../../crates/lesson-vm/src/tree.rs"), "utf8");
  const block = (name: string) => rust.split("\n" + name + "! {\n")[1].split("\n}\n")[0].replace(/^ *\/\/\/.*\n/gm, "").replace(/#\[serde\(default\)\] /g, "?");
  return [block("shapes"), block("words")];
};
