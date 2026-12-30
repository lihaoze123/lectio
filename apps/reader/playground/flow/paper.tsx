// The lessons of the flow. A section has one, and every point of it shows its
// own part. It runs on while the reader goes to the map or to a question, so
// what was done in it is still there on the way back.
import { View, context, signal, untracked, type JSX } from "nsh";
import { LessonPage, read, type Reading } from "../compose/lesson";
import { lessons } from "../compose/lessons.generated";
import { native } from "../compose/native";
import { runLessonsIn } from "../compose/sandbox";
import { tr } from "../../src/ui/words";
import type { Passage } from "../compose/manifest";
import type { Flow } from "./course";
import type { Point } from "./outline";

// How the lessons of the specimen behave. A packed one has been tried by the author's tools, so it seldom fails.
export const trouble = signal<"none" | "stops" | "blank">("none");
runLessonsIn((program, took, stopped) => {
  const vm = native(untracked(trouble) === "blank" ? "null.page" : program, took, stopped);
  let over = false;
  return {
    ...vm,
    send(event) {
      if (over) return;
      if (untracked(trouble) !== "stops" || !("call" in event)) return vm.send(event);
      over = true;
      stopped(tr("flow.settings.stopsWhy"));
    },
  };
});

type Shelf = { take: (lesson: string) => () => Reading | undefined; restart: (lesson: string) => void };
const Shelved = context<Shelf | undefined>(undefined);

export function Papers(props: { flow: Flow; children: JSX.Element }) {
  // Lessons opened so far, each with the number of its run.
  const open = signal<Record<string, number>>({});
  const made = signal<Record<string, Reading>>({});
  const key = (lesson: string) => props.flow.era(lesson) + "/" + (open()[lesson] ?? 0) + "/" + lesson + (trouble() === "blank" ? "/blank" : "");
  // Where the reader was in a lesson that is started again.
  const left: Record<string, number | undefined> = {};
  const shelf: Shelf = {
    take(lesson) {
      if (!(lesson in untracked(open))) open.set({ ...untracked(open), [lesson]: 0 });
      return () => made()[key(lesson)];
    },
    restart(lesson) {
      left[lesson] = untracked(() => made()[key(lesson)]?.used());
      open.set({ ...untracked(open), [lesson]: (untracked(open)[lesson] ?? 0) + 1 });
    },
  };
  function Run(own: { id: string }) {
    const lesson = own.id.split("/")[2];
    const reading = read("lesson", lessons[lesson], left[lesson]);
    left[lesson] = undefined;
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

/** Whether there is nothing to read, because the lesson did not even start. */
export function unread(lesson: string | undefined) {
  const reading = lesson ? Shelved()!.take(lesson) : undefined;
  return () => !!reading?.()?.broken() && !reading()!.roots().length;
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
