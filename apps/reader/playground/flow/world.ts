// What the specimen pretends, chosen at the end of its settings.
import { signal, untracked } from "nsh";
import { native } from "../../src/compose/native";
import { runLessonsIn } from "../../src/compose/sandbox";
import { tr } from "../../src/ui/words";

// It has no files, so nothing would ever be slow or fail.
export const kinds = ["fine", "slow", "bad"] as const;
export const files = signal<(typeof kinds)[number]>("fine");
export const slow = 2500;
export const later = () => new Promise<void>((done) => setTimeout(done, slow));

// A packed lesson has been tried by the author's tools, so it seldom fails.
export const troubles = ["none", "stops", "blank"] as const;
export const trouble = signal<(typeof troubles)[number]>("none");
runLessonsIn((program, took, stopped) => {
  const vm = native(untracked(trouble) === "blank" ? "null.page" : program, took, stopped);
  let over = false;
  return {
    ...vm,
    send(event) {
      if (over) return;
      if (untracked(trouble) !== "stops" || !("call" in event)) return vm.send(event);
      over = true;
      stopped(tr("flow.settings.stopsWhy"));
    },
  };
});
