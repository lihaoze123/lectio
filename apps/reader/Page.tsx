import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { runLessonsIn } from "./src/playground/compose/sandbox";
import { Page } from "./src/playground/page";
import { frame } from "./src/playground/page/frame";
import { installDesign } from "./src/ui/design/theme";

// Built by scripts/build-page.sh as a project of its own, with page/nsh.json.
installDesign({ pilot: true });
runLessonsIn(frame);
mount(() => <Window id="main">{() => <Page />}</Window>);
