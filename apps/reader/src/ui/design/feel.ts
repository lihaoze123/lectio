// What a hand feels. All of it is here, as all that moves is in motion.ts.
// Only a phone or a tablet has it, and nothing is ever said by it alone.
import { effect, platform, signal, untracked } from "nsh";
import { Haptics } from "nsh/mobile";

/** The reader can do without. */
export const buzzes = signal(true);
const able = () => !platform.desktop && untracked(buzzes);

/** Something that was on its way has come to where it belongs. */
export function landed() {
  if (able()) Haptics.impact("light");
}

/** A finger that slides along some choices has come to the next one. */
export function stepped() {
  if (able()) Haptics.selection();
}

/**
 * An answer is felt once, when it is checked: a right one and a wrong one are not the
 * same. `passed` is left open where there is neither, `tried` is false where the answer
 * was only asked for.
 */
export function felt(run: { checked: () => boolean; passed: () => boolean | undefined; tried?: () => boolean }) {
  let was = untracked(run.checked);
  effect(() => {
    const now = run.checked();
    untracked(() => {
      const right = run.passed();
      if (now && !was && right !== undefined && able() && (right || (run.tried?.() ?? true)))
        Haptics.notification(right ? "success" : "error");
      was = now;
    });
  });
}
