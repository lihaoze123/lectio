// The reader itself.
import { mount } from "nsh";
import { Application, Window } from "nsh/desktop";
import { native } from "./src/compose/native";
import { runLessonsIn } from "./src/compose/sandbox";
import { Learning } from "./src/flow/app";
import { createFlow } from "./src/flow/course";
import { feed } from "./src/flow/feed";
import { host } from "./src/flow/files";
import { Warm } from "./src/flow/parts";
import { keepUp, kept } from "./src/flow/keep";
import { createUpdates } from "./src/flow/update";
import { installDesign } from "./src/ui/design/theme";

installDesign();
runLessonsIn(native);
const { updates: remembered, ...setup } = kept();
const updates = createUpdates(feed, remembered);
const flow = createFlow({ ...setup, host: { ...host, ...updates.parts } });
void updates.start();
// Opened again, or with a file, it is this window that comes forward.
Application.on("reopen", () => void Window.get("main")?.focus());
mount(() => {
  keepUp(flow, updates.read);
  return <Window id="main">{() => <><Learning flow={flow} /><Warm /></>}</Window>;
});
