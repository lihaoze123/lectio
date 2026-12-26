import { inputModality } from "nsh";
import { t } from "../ui/design/theme";

type Press = { pageX: number; pageY: number; timestamp: number };

// Track positions in the containing surface. The control under the pointer
// may have changed between two clicks. Editing and repeated item selection
// stay immediate, only separate confirmation and destructive actions opt in.
export function pressBoundary() {
  let previous: Press | undefined;
  let repeated = false;
  return {
    start(e: Press) {
      repeated =
        previous !== undefined &&
        e.timestamp >= previous.timestamp &&
        e.timestamp - previous.timestamp < 2 * t.motion.normal &&
        Math.hypot(e.pageX - previous.pageX, e.pageY - previous.pageY) < t.space[12];
      previous = { pageX: e.pageX, pageY: e.pageY, timestamp: e.timestamp };
    },
    blocked: () => repeated && inputModality() === "pointer",
  };
}
