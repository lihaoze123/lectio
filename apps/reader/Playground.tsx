import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { installDesign } from "./src/ui/design/theme";
import { Playground } from "./playground/shell";

installDesign({ pilot: true });
mount(() => <Window id="main">{() => <Playground />}</Window>);
