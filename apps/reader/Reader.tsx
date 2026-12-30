// The new reader. It takes the place of App.tsx when it can do all that one does.
import { mount } from "nsh";
import { Application, Window } from "nsh/desktop";
import { native } from "./src/compose/native";
import { runLessonsIn } from "./src/compose/sandbox";
import { Learning } from "./src/flow/app";
import { createFlow } from "./src/flow/course";
import { host } from "./src/flow/files";
import { Warm } from "./src/flow/parts";
import { keepUp, kept } from "./src/flow/keep";
import { installDesign } from "./src/ui/design/theme";

installDesign({ pilot: true });
runLessonsIn(native);
const flow = createFlow({ ...kept(), host });
// Opened again, or with a file, it is this window that comes forward.
Application.on("reopen", () => void Window.get("main")?.focus());
mount(() => {
  keepUp(flow);
  return <Window id="main">{() => <><Learning flow={flow} /><Warm /></>}</Window>;
});
