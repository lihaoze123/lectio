// The new reader. It takes the place of App.tsx when it can do all that one does.
// Nothing is saved yet.
import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { Books } from "lesson-native";
import { native } from "./src/compose/native";
import { runLessonsIn } from "./src/compose/sandbox";
import { Learning } from "./src/flow/app";
import { bookFrom } from "./src/flow/book";
import { createFlow } from "./src/flow/course";
import { host } from "./src/flow/files";
import { installDesign } from "./src/ui/design/theme";

installDesign({ pilot: true });
runLessonsIn(native);
const starter = bookFrom(Books.starter())!;
const flow = createFlow({ books: [starter], shelf: [starter.id], starter: starter.id, first: true, host });
mount(() => <Window id="main">{() => <Learning flow={flow} />}</Window>);
