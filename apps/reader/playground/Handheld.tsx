// The flow as a phone or a tablet shows it, to be looked at on a desk.
import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { handheld, installDesign } from "../src/ui/design/theme";
import { LearningFlow } from "./flow";

installDesign({ pilot: true });
handheld.set(true);
mount(() => <Window id="main">{() => <LearningFlow />}</Window>);
