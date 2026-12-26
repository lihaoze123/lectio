import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { Learning } from "reader-native";
import { installDesign } from "./src/ui/design/theme";
import { books } from "./src/learning/content.generated";
import { Library } from "./src/learning/shell";

import { legacy } from "./src/learning/legacy";
const storage = {
  legacy,
  load: () => Learning.learningLoad(),
  save: (state: string, events: string) => Learning.learningSave(state, events),
};
installDesign();
mount(() => <Window id="main">{() => <Library books={books} storage={storage} />}</Window>);
