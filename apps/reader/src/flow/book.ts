// A packed course, as the flow uses it. What is in the package is told in
// docs/protocol/FORMAT.md; `Books` has checked it before it comes here.
import type { Plan, Passage, Question, Taught } from "../compose/manifest";
import { tr } from "../ui/words";
import type { Book, Lesson, Point, Quiz, Section } from "./outline";

type Asked = { questions: readonly Question[]; formulas: Readonly<Record<string, Plan>>; pictures?: Readonly<Record<string, string>> };
type Entry = Asked & { number: string; id: string; name: string; points: readonly Taught[]; text: readonly Passage[]; practice?: Asked; drill: readonly string[] };
type Opened = {
  print: string;
  manifest: { id: string; title: string; version: string };
  outline: { chapters: { title: string; lessons: Entry[] }[]; sets: Book["sets"] };
  programs: Record<string, string>;
  practices: Record<string, string>;
  pictures: Record<string, string>;
  cover: string | null;
};

/** `json` is what `Books` makes of a file. Without a point to learn there is no course. */
export function bookFrom(json: string): Book | undefined {
  const { print, manifest, outline, programs, practices, pictures, cover } = JSON.parse(json) as Opened;
  const lessons: Record<string, Lesson> = {};
  const quizzes: Record<string, Quiz> = {};
  // No lesson has a dot in its name, so its practice can stand beside it.
  const practiceOf = (l: Entry) => (l.practice ? l.id + ".practice" : undefined);
  const add = (name: string, program: string, { questions, formulas, pictures: named }: Asked, text: readonly Passage[]) =>
    (lessons[name] = { program, manifest: { questions, formulas, pictures: named, text }, photos: pictures });
  // A lesson that names no point has nothing to put on the map.
  const chapters = outline.chapters
    .map((c) => ({ title: c.title, lessons: c.lessons.filter((l) => l.points.length) }))
    .filter((c) => c.lessons.length)
    .map(({ title, lessons: entries }, chapter) => ({
      title,
      sections: entries.map((l): Section => {
        add(l.id, programs[l.id], l, l.text);
        const practice = practiceOf(l);
        if (practice) {
          add(practice, practices[l.id], l.practice!, []);
          // Two lessons may each have a question of the same name.
          for (const task of l.practice!.questions) quizzes[l.id + "/" + task.name] = { id: l.id + "/" + task.name, file: practice, task };
        }
        const points = l.points.map(
          ({ id, title, goal = "", aliases = "", under }): Point => ({ kind: "point", id, title, goal, aliases, lesson: l.id, part: under, practice, chapter, section: l.id }),
        );
        return {
          id: l.id,
          number: l.number,
          title: l.name,
          chapter,
          steps: l.drill.length
            ? [
                ...points,
                {
                  kind: "drill",
                  // No point has a slash in its name.
                  id: l.id + "/drill",
                  get title() {
                    return tr("flow.drill");
                  },
                  questions: l.drill.map((q) => l.id + "/" + q),
                  chapter,
                  section: l.id,
                },
              ]
            : points,
        };
      }),
    }));
  if (!chapters.length) return undefined;
  return { id: manifest.id, title: manifest.title, version: manifest.version, print, cover: cover ?? undefined, chapters, sets: outline.sets, lessons, quizzes };
}
