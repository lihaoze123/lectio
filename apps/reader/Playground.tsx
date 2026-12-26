import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { installDesign } from "./src/ui/design/theme";
import { Playground } from "./src/playground/shell";

installDesign();
mount(() => <Window id="main">{() => <Playground />}</Window>);
