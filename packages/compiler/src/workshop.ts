// A folder of lessons being written. Compiles what a save touches and keeps the
// last version of each lesson that worked.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, relative, resolve, sep } from "node:path";
import { lastly, redo, Stopped, type Did } from "../preview/replay.ts";
import type { Book, Entry, Fault } from "../preview/server.ts";
import { buildLesson, buildSdk, LessonError, whereIn, type Built, type Problem } from "./lesson.ts";
import { held } from "./page.ts";
import { languageOf, practiceOf, readBook, relate, shelve, untitled, type Shelf } from "./pack.ts";
import { Trial, type Turn } from "./trial.ts";

type Lesson = {
  path: string;
  // What it is made of. Not known while it does not compile.
  files?: Set<string>;
  made?: Built;
  faults: Fault[];
  // It compiled, and stopped under the author's hands.
  stop?: Fault;
};
const practice = ".practice.mdx";
export const UNLISTED = "未排进目录";

export class Workshop {
  readonly home: string;
  version = 0;
  private lessons = new Map<string, Lesson>();
  private about: Pick<Shelf, "title" | "authors" | "version" | "language" | "license" | "homepage"> = { title: "未命名的教材", authors: [], version: "", language: "zh-CN" };
  private shelves: ReturnType<typeof shelve> = [];
  private bookFaults: Fault[] = [];
  private bookNotices: string[] = [];
  private saved = new Set<string>();
  private work: Promise<void> | undefined;
  private changed: () => void;

  constructor(home: string, changed: () => void = () => {}) {
    this.home = resolve(home);
    this.changed = changed;
  }

  /** Saved, added or removed files. Saves that come while it works are done together. */
  touch(...paths: string[]) {
    for (const p of paths) this.saved.add(resolve(this.home, p));
    return (this.work ??= this.run().finally(() => (this.work = undefined)));
  }
  private async run() {
    // Editors write a file in more than one go.
    if (this.version) await new Promise((r) => setTimeout(r, 20));
    do {
      const saved = this.saved;
      this.saved = new Set();
      await this.refresh(saved);
      this.version++;
      this.changed();
    } while (this.saved.size);
  }

  private files(folder = this.home): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((f) => {
      if (f.name.startsWith(".") || f.name === "node_modules" || f.name === "dist") return [];
      return f.isDirectory() ? this.files(resolve(folder, f.name)) : f.isFile() ? [resolve(folder, f.name)] : [];
    });
  }
  private async refresh(saved: Set<string>) {
    const all = this.files().sort();
    const found = all.filter((f) => f.endsWith(".mdx"));
    for (const path of this.lessons.keys()) if (!found.includes(path)) this.lessons.delete(path);
    for (const path of found) if (!this.lessons.has(path)) this.lessons.set(path, { path, faults: [] });
    // Known before the lessons are: their printed answers are written in it.
    this.about = { ...this.about, language: languageOf(resolve(this.home, "book.json")) };
    const due = [...this.lessons.values()].filter((l) => !l.files || [...saved].some((p) => l.files!.has(p)));
    const line = due.values();
    await Promise.all(
      Array.from({ length: Math.max(2, availableParallelism() >> 1) }, async () => {
        for (const lesson of line) await this.compile(lesson, all);
      }),
    );
    this.read();
  }
  private async compile(lesson: Lesson, all: string[]) {
    lesson.stop = undefined;
    try {
      lesson.made = await buildLesson(lesson.path, this.about.language);
      const home = dirname(lesson.path);
      lesson.files = new Set([lesson.path, ...lesson.made.files.map((f) => resolve(home, f.name)), ...Object.values(lesson.made.photos)]);
      // The headings of a practice are held against its lesson.
      if (lesson.path.endsWith(practice)) lesson.files.add(lesson.path.slice(0, -practice.length) + ".mdx");
      lesson.faults = [];
    } catch (error) {
      if (!(error instanceof LessonError)) throw error;
      lesson.files = undefined;
      lesson.faults = error.problems.map((p) => this.fault(p, lesson, all));
    }
  }
  // The compiler knows a file by its name, next to the lesson or below it.
  private fault(p: Problem, lesson: Lesson, all: string[]): Fault {
    const near = dirname(lesson.path) + sep;
    const path = p.file === basename(lesson.path) ? lesson.path : (all.find((f) => f.startsWith(near) && basename(f) === p.file) ?? lesson.path);
    const source = existsSync(path) ? readFileSync(path, "utf8").split("\n")[p.line - 1]?.trim().slice(0, 200) : undefined;
    return { file: relative(this.home, path), path, line: p.line, column: p.column, message: p.message, ...(source && { source }), of: [this.id(lesson.path)] };
  }
  private id(path: string) {
    return this.shelves.flatMap((c) => c.lessons).find((l) => l.path === path && !l.wrong)?.id ?? relative(this.home, path).slice(0, -4).split(sep).join("/");
  }
  private read() {
    const path = resolve(this.home, "book.json");
    const say = (message: string, line?: number): Fault => ({ file: "book.json", path, ...(line && { line, column: 1 }), message, of: [] });
    try {
      const book = readBook(this.home);
      this.about = book;
      this.shelves = shelve(this.home, book);
      this.bookFaults = this.shelves.flatMap((c) =>
        c.lessons.flatMap((l) => (l.wrong ? [say(l.wrong)] : !l.title && this.lessons.get(l.path)?.made && !this.lessons.get(l.path)!.made!.manifest.title ? [say(untitled(l.file))] : [])),
      );
      const { troubles, notices } = relate(this.home, book, this.shelves, (path) => this.lessons.get(path)?.made);
      this.bookNotices = notices;
      for (const t of troubles) {
        const lesson = t.path && this.lessons.get(t.path);
        this.bookFaults.push(lesson ? this.fault({ file: basename(lesson.path), line: t.line ?? 1, column: 1, message: t.message }, lesson, []) : say(t.message));
      }
    } catch (error) {
      // The last table of contents that could be read stays.
      const { message } = error as Error;
      const line = Number(/\(line (\d+) /.exec(message)?.[1]) || undefined;
      this.bookFaults = message.split("\n").map((m) => say(m.replace(/^book\.json( 的 |：| )?/, ""), line));
    }
  }

  /** It stopped after `log`. Done over here, where the line it stopped at can be told. */
  async stopped(id: string, log?: Did[]) {
    const lesson = [...this.lessons.values()].find((l) => this.id(l.path) === id);
    const made = lesson?.made;
    if (!lesson || !made) return;
    const before = lesson.stop;
    lesson.stop = undefined;
    if (log) {
      const trial = new Trial();
      const send = async (value: object) => {
        const turn = await trial.send(value);
        if ("error" in turn) throw Error(turn.error);
        return turn as Exclude<Turn, { error: string }>;
      };
      let why: Stopped | undefined;
      try {
        await redo(await send({ sdk: await buildSdk(), program: made.trial.program }), log, send);
      } catch (error) {
        why = error instanceof Stopped ? error : new Stopped((error as Error).message, []);
      } finally {
        trial.close();
      }
      // Saved in the meantime: what stopped is gone.
      if (lesson.made !== made) return;
      const at = why && whereIn(made.trial.map, why.message);
      lesson.stop = at
        ? this.fault({ file: at.file ?? basename(lesson.path), line: at.line, column: 1, message: lastly(why!.log) + "出错：" + at.message }, lesson, this.files())
        : { file: relative(this.home, lesson.path), path: lesson.path, message: lastly(log) + "停下了，在这里重做一遍却没有出错", of: [id] };
    }
    if (JSON.stringify(before) === JSON.stringify(lesson.stop)) return;
    this.version++;
    this.changed();
  }

  faults(): Fault[] {
    const out: Fault[] = [];
    for (const l of this.lessons.values())
      for (const f of [...l.faults, ...(l.stop ? [l.stop] : [])]) {
        // A tool two lessons use is wrong only once.
        const same = out.find((o) => o.path === f.path && o.line === f.line && o.message === f.message);
        if (same) same.of = [...same.of, ...f.of];
        else out.push({ ...f });
      }
    return [...this.bookFaults, ...out];
  }
  notices = () => [...this.bookNotices, ...[...this.lessons.values()].flatMap((l) => l.made?.notices ?? [])];

  /** The files no table of contents names, practices of a lesson aside. */
  unlisted(shelves = this.shelves) {
    const all = this.files().filter((f) => f.endsWith(".mdx")).sort();
    const listed = new Set(shelves.flatMap((c) => c.lessons.map((l) => l.path)));
    return all.filter((p) => !listed.has(p) && !(p.endsWith(practice) && all.includes(p.slice(0, -practice.length) + ".mdx")));
  }
  book(open?: string): Book {
    const lessons: Book["lessons"] = {};
    const pictures: Book["pictures"] = {};
    const entry = (path: string, number: string, title?: string): Entry[] => {
      const lesson = this.lessons.get(path);
      if (!lesson) return [];
      const id = this.id(path);
      const { made } = lesson;
      if (made) lessons[id] = { program: made.program, questions: made.manifest.questions, formulas: made.manifest.formulas, ...(made.manifest.pictures && { pictures: made.manifest.pictures }) };
      // One taken away since is told by the compiler.
      for (const [file, path] of Object.entries(made?.photos ?? {})) if (existsSync(path)) pictures[file] ??= held(file, path);
      const own = made?.manifest.title;
      return [{ number, id, title: own ?? title ?? relative(this.home, path), headed: own !== undefined }];
    };
    const both = (path: string, number: string, title?: string) => [
      ...entry(path, number, title),
      ...entry(practiceOf(path), number).map((e) => ({ ...e, title: "练习", practice: true })),
    ];
    const chapters = this.shelves.map((c) => ({ title: c.title, lessons: c.lessons.flatMap((l) => (l.wrong ? [] : both(l.path, l.number, l.title))) }));
    const rest = this.unlisted().flatMap((p) => both(p, ""));
    if (rest.length) chapters.push({ title: UNLISTED, lessons: rest });
    const { title, authors, version, language, license, homepage } = this.about;
    return {
      title,
      authors,
      version,
      language,
      ...(license && { license }),
      ...(homepage && { homepage }),
      cut: false,
      chapters: chapters.filter((c) => c.lessons.length),
      lessons,
      pictures,
      preview: { version: this.version, ...(open && { open }), faults: this.faults(), notices: this.notices() },
    };
  }
}
