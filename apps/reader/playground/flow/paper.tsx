// The lessons of the flow. A section has one, and every point of it shows its
// own part. It runs on while the reader goes to the map or to a question, so
// what was done in it is still there on the way back.
import { View, context, signal, untracked, type JSX } from "nsh";
import { LessonPage, read, type Reading } from "../compose/lesson";
import { lessons } from "../compose/lessons.generated";
import { native } from "../compose/native";
import { runLessonsIn } from "../compose/sandbox";
import type { Passage } from "../compose/manifest";
import type { Flow } from "./course";
import type { Point } from "./outline";

runLessonsIn(native);

type Shelf = { take: (lesson: string) => () => Reading | undefined; restart: (lesson: string) => void };
const Shelved = context<Shelf | undefined>(undefined);

export function Papers(props: { flow: Flow; children: JSX.Element }) {
  // Lessons opened so far, each with the number of its run.
  const open = signal<Record<string, number>>({});
  const made = signal<Record<string, Reading>>({});
  const key = (lesson: string) => props.flow.era(lesson) + "/" + (open()[lesson] ?? 0) + "/" + lesson;
  const shelf: Shelf = {
    take(lesson) {
      if (!(lesson in untracked(open))) open.set({ ...untracked(open), [lesson]: 0 });
      return () => made()[key(lesson)];
    },
    restart: (lesson) => open.set({ ...untracked(open), [lesson]: (untracked(open)[lesson] ?? 0) + 1 }),
  };
  function Run(own: { id: string }) {
    const reading = read("lesson", lessons[own.id.split("/")[2]]);
    made.set({ ...untracked(made), [own.id]: reading });
    return <></>;
  }
  return (
    <Shelved.Provider value={shelf}>
      <Each of={Object.keys(open()).map(key)} key={(id) => id}>
        {(id) => <Run id={untracked(id)} />}
      </Each>
      {props.children}
    </Shelved.Provider>
  );
}

export function Paper(props: { point: Point; seek?: Passage }) {
  const { lesson, part } = props.point;
  const shelf = Shelved()!;
  const reading = shelf.take(lesson!);
  return (
    <View>
      <Each of={[reading()].flatMap((r) => (r ? [r] : []))} key={(r) => r}>
        {(r) => <LessonPage id="paper" reading={untracked(r)} part={part} seek={props.seek} restart={() => shelf.restart(lesson!)} />}
      </Each>
    </View>
  );
}
