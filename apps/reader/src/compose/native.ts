import { Lessons } from "lesson-native";
import { reason, type Sandbox } from "./sandbox";
import { sdk } from "./sdk.generated";

// The next lesson finds the SDK read already. It is asked for once the last one is on the screen.
const prepare = () => void setTimeout(() => Lessons.prepare(sdk));
prepare();

/** The interpreter in crates/lesson-vm. It has checked the tree already. */
export const native: Sandbox = (program, took, stopped) => {
  let vm: number | undefined;
  let over = false;
  const take = (turn: () => string) => {
    if (over) return;
    try {
      took(JSON.parse(turn()).tree);
    } catch (error) {
      over = true;
      stopped(reason(error));
    }
  };
  take(() => {
    const started = Lessons.open(sdk, program);
    vm = started.id;
    prepare();
    return started.turn;
  });
  return {
    send: (event) => take(() => Lessons.send(vm!, JSON.stringify(event))),
    close() {
      over = true;
      if (vm !== undefined) Lessons.close(vm);
    },
  };
};
