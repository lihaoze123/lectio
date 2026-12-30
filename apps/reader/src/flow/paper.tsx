// The lessons of the flow. A section has one, and every point of it shows its
// own part. It runs on while the reader goes to the map or to a question, so
// what was done in it is still there on the way back.
import { View, cleanup, context, signal, untracked, type JSX } from "nsh";
import { LessonPage, read, type Reading } from "../compose/lesson";
import type { Passage } from "../compose/manifest";
import type { Flow } from "./course";
import type { Point } from "./outline";

type Shelf = { take: (lesson: string) => () => Reading | undefined; restart: (lesson: string) => void };
const Shelved = context<Shelf | undefined>(undefined);
// Each runs in an interpreter of its own, and the sandbox has room for 32. The ones read
// last go on, so that what was done in them is still there.
const kept = 8;

export function Papers(props: { flow: Flow; children: JSX.Element }) {
  const { flow } = props;
  type Open = { book: string; lesson: string; run: number };
  // The last one taken stands at the end.
  const open = signal<Open[]>([]);
  const made = signal<Record<string, Reading>>({});
  const key = (o: Open) => [flow.era(o.book), o.run, o.book, o.lesson].join("/");
  const find = (book: string, lesson: string) => open().find((o) => o.book === book && o.lesson === lesson);
  // Where the reader was in a lesson that is started again.
  const left: Record<string, number | undefined> = {};
  const shelf: Shelf = {
    take(lesson) {
      const book = untracked(() => flow.book().id);
      const now = untracked(() => find(book, lesson)) ?? { book, lesson, run: 0 };
      if (untracked(open).at(-1) !== now) open.set([...untracked(open).filter((o) => o !== now), now].slice(-kept));
      return () => {
        const mine = find(book, lesson);
        return mine && made()[key(mine)];
      };
    },
    restart(lesson) {
      const book = untracked(() => flow.book().id);
      const now = untracked(() => find(book, lesson))!;
      left[lesson] = untracked(() => made()[key(now)]?.used());
      open.set(untracked(open).map((o) => (o === now ? { ...now, run: now.run + 1 } : o)));
    },
  };
  // The page comes first, and the lesson into it with the next frame. To start one takes longer
  // than a frame, and nobody is to wonder whether the press was felt.
  function Run(own: { id: string }) {
    const go = signal(false);
    const frame = requestAnimationFrame(() => go.set(true));
    cleanup(() => cancelAnimationFrame(frame));
    return <If when={go()}><Begin id={own.id} /></If>;
  }
  function Begin(own: { id: string }) {
    const { book, lesson } = untracked(() => open().find((o) => key(o) === own.id)!);
    const reading = read("lesson", untracked(() => flow.find(book)!).lessons[lesson], left[lesson]);
    left[lesson] = undefined;
    made.set({ ...untracked(made), [own.id]: reading });
    cleanup(() => {
      const { [own.id]: _, ...rest } = untracked(made);
      made.set(rest);
    });
    return <></>;
  }
  return (
    <Shelved.Provider value={shelf}>
      <Each of={open().map(key)} key={(id) => id}>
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
