// The learning flow of the Design Playground in a window of its own.
import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { installDesign } from "../src/ui/design/theme";
import { LearningFlow } from "./flow";

installDesign({ pilot: true });
mount(() => <Window id="main">{() => <LearningFlow />}</Window>);
