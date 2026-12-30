// Compiles a folder with a book.json into the files of a .lectio, as JSON on
// stdout. crates/press zips them, so that the archive is made in one place.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { z } from "zod";
import { buildLesson, LessonError, SDK_VERSION, type Built } from "./lesson.ts";

const text = z.string().trim().min(1).max(200);
const name = z.string().regex(/^[A-Za-z0-9][\w-]*$/, "只能用字母、数字、横线和下划线");
const book = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+([.-][a-z0-9]+)*$/, "只能用小写字母、数字、点和横线"),
  title: text,
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "要写成 1.0.0 这样"),
  authors: z.array(text).min(1),
  /** The one it is written in. Lines break by it, and an exported page names its buttons in it. */
  language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "要写成语言代号，例如 zh-CN 或 en").default("zh-CN"),
  license: text.optional(),
  homepage: z.url({ protocol: /^https?$/ }).optional(),
  /** Whether the MDX goes along. */
  source: z.boolean().default(false),
  chapters: z.array(z.strictObject({ title: text, lessons: z.array(z.strictObject({ file: z.string().endsWith(".mdx"), title: text.optional(), drill: z.array(z.string()).optional() })).min(1) })).min(1),
  sets: z.array(z.strictObject({ id: name, title: text, note: text.optional(), questions: z.array(z.string()).min(1) })).default([]),
});
const pretty = (value: unknown) => JSON.stringify(value, null, 1) + "\n";

export type Shelf = z.infer<typeof book>;
export function readBook(home: string): Shelf {
  const path = resolve(home, "book.json");
  if (!existsSync(path)) throw Error("找不到 " + path);
  let given: unknown;
  try {
    given = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw Error("book.json 不是正确的 JSON：" + (error as Error).message);
  }
  const read = book.safeParse(given);
  if (!read.success) throw Error(read.error.issues.map((i) => "book.json 的 " + (i.path.join(".") || "内容") + "：" + (i.code === "unrecognized_keys" ? "不认识 " + i.keys.join("、") : i.message)).join("\n"));
  return read.data;
}
/** What a lesson looked at by itself is written in: the book around it says. */
export function languageOf(file: string) {
  for (let home = dirname(resolve(file)); ; home = dirname(home)) {
    if (existsSync(join(home, "book.json")))
      try {
        return readBook(home).language;
      } catch {
        return "zh-CN";
      }
    if (home === dirname(home)) return "zh-CN";
  }
}
/** Every lesson the table of contents names, with its number, or what is wrong with it. */
export function shelve(home: string, { chapters }: Shelf) {
  const ids = new Set<string>();
  return chapters.map((chapter, c) => ({
    title: chapter.title,
    lessons: chapter.lessons.map((entry, l) => {
      const path = resolve(home, entry.file);
      const id = basename(path, ".mdx");
      let wrong: string | undefined;
      if (relative(home, path).startsWith("..") || !existsSync(path)) wrong = "找不到讲义 " + entry.file;
      else if (id.endsWith(".practice")) wrong = entry.file + " 是练习，会跟着讲义自动收进去，不用写在这里";
      else if (!/^[A-Za-z0-9][\w-]*$/.test(id)) wrong = entry.file + " 的文件名只能用字母、数字、横线和下划线";
      else if (ids.has(id)) wrong = entry.file + " 和另一份讲义重名";
      else ids.add(id);
      return { ...entry, path, id, number: c + 1 + "." + (l + 1), wrong };
    }),
  }));
}
export const untitled = (file: string) => file + " 没有一级标题，请写上，或在 book.json 里给它 title";

export const practiceOf = (path: string) => path.replace(/\.mdx$/, ".practice.mdx");
/** A picture beside book.json. Without one the app draws a cover. */
export function coverOf(home: string) {
  const all = readdirSync(home).filter((f) => /^cover\.(png|jpe?g|webp|svg|gif|avif|bmp|tiff?)$/i.test(f));
  const good = all.filter((f) => /^cover\.(png|jpg|webp)$/.test(f));
  if (good.length > 1) return { wrong: "有两张封面：" + good.join("、") + "，留一张" };
  if (all.length > good.length) return { wrong: "封面只收 cover.png、cover.jpg 和 cover.webp，" + all.find((f) => !good.includes(f)) + " 不行" };
  return { file: good[0] as string | undefined };
}

export type Trouble = { path?: string; line?: number; message: string };
/** What one lesson cannot tell by itself: names used twice in the book, and names that lead nowhere. */
export function relate(home: string, { sets }: Shelf, shelves: ReturnType<typeof shelve>, made: (path: string) => Built | undefined) {
  const troubles: Trouble[] = [];
  const notices: string[] = [];
  const say = (message: string) => troubles.push({ message });
  const lessons = shelves.flatMap((c) => c.lessons).filter((l) => !l.wrong);
  const points = new Map<string, string>();
  const drills = new Map<string, string[]>();
  const twice = (names: string[]) => names.find((n, i) => names.indexOf(n) < i);
  // Not known while the practice does not compile. That is said elsewhere.
  const asked = (path: string) => (existsSync(practiceOf(path)) ? made(practiceOf(path))?.manifest.questions : []);
  for (const { path, id, file, drill } of lessons) {
    const own = made(path);
    for (const p of own?.manifest.points ?? []) {
      const other = points.get(p.id);
      if (other) troubles.push({ path, line: own!.lines[p.id], message: "知识点 “" + p.id + "” 在 " + other + " 里已经有了，换一个 id" });
      else points.set(p.id, file);
    }
    if (own && !own.manifest.points.length) notices.push(file + " 没有 <Point>，读者在地图上看不到这一节");
    const questions = asked(path);
    if (!questions) continue;
    if (existsSync(practiceOf(path)) && !questions.length) notices.push(relative(home, practiceOf(path)) + " 里没有题，没有收进去");
    const names = questions.map((q) => q.name);
    for (const n of drill ?? []) if (!names.includes(n)) say(file + " 的 drill 里写了 “" + n + "”，练习里没有这道题。" + (names.length ? "可用的有：" + names.join("、") : "这一节还没有练习"));
    if (drill && twice(drill)) say(file + " 的 drill 里 “" + twice(drill) + "” 写了两遍");
    // One for each point, unless the author chose.
    drills.set(id, drill ?? (own?.manifest.points ?? []).flatMap((p) => questions.find((q) => q.under === p.under)?.name ?? []));
  }
  if (twice(sets.map((s) => s.id))) say("两套题集都叫 “" + twice(sets.map((s) => s.id)) + "”");
  for (const { title, questions } of sets) {
    const about = "题集 “" + title + "” 里的 ";
    if (twice(questions)) say(about + twice(questions) + " 写了两遍");
    for (const q of questions) {
      const [, id, name] = /^([^/]+)\/([^/]+)$/.exec(q) ?? [];
      const lesson = lessons.find((l) => l.id === id);
      if (!id) say(about + q + " 要写成 “讲义/题名”，例如 paging/offset");
      else if (!lesson) say(about + q + "：目录里没有讲义 " + id);
      else {
        const names = asked(lesson.path)?.map((x) => x.name);
        if (names && !names.includes(name)) say(about + q + "：" + (names.length ? "练习里没有这道题，可用的有：" + names.join("、") : id + " 还没有练习"));
      }
    }
  }
  const cover = coverOf(home);
  if (cover.wrong) say(cover.wrong);
  return { troubles, notices, drills, cover: cover.file };
}

export async function pack(folder: string) {
  const home = resolve(folder);
  const shelf = readBook(home);
  const { chapters: _, sets, source, ...about } = shelf;
  const shelves = shelve(home, shelf);
  const failed: string[] = [];
  const made = new Map<string, Built>();
  const compile = async (path: string) => {
    try {
      made.set(path, await buildLesson(path, shelf.language));
    } catch (error) {
      if (!(error instanceof LessonError)) throw error;
      failed.push(error.message);
    }
  };
  const listed = shelves.flatMap((c) => c.lessons);
  await Promise.all(listed.filter((l) => !l.wrong).flatMap((l) => [l.path, practiceOf(l.path)].filter(existsSync).map(compile)));
  for (const l of listed) {
    if (l.wrong) failed.push("book.json：" + l.wrong);
    else if (made.has(l.path) && !(made.get(l.path)!.manifest.title ?? l.title)) failed.push(untitled(l.file));
  }
  const { troubles, notices, drills, cover } = relate(home, shelf, shelves, (path) => made.get(path));
  for (const t of troubles) failed.push(t.path ? relative(home, t.path) + ":" + t.line + ":1 " + t.message : "book.json：" + t.message);
  if (failed.length) throw Error(failed.join("\n"));

  const files: Record<string, string> = {};
  // Lie on the disk still. The one who zips them reads them.
  const pictures: Record<string, string> = {};
  const outline = shelves.map((chapter) => ({
    title: chapter.title,
    lessons: chapter.lessons.map(({ path, id, number, title: named }) => {
      const lesson = made.get(path)!;
      const practice = made.get(practiceOf(path));
      const { sdk: _, title: own, ...rest } = lesson.manifest;
      files["lessons/" + id + ".js"] = lesson.program;
      files["handout/" + id + ".json"] = pretty(lesson.handout);
      for (const m of practice ? [lesson, practice] : [lesson]) {
        if (source) for (const f of m.files) files["source/" + relative(home, resolve(dirname(path), f.name))] = f.source + "\n";
        notices.push(...m.notices);
      }
      const asks = practice?.manifest.questions.length ? practice : undefined;
      for (const m of asks ? [lesson, asks] : [lesson]) for (const [name, path] of Object.entries(m.photos)) pictures["pictures/" + name] = path;
      if (asks) files["practice/" + id + ".js"] = asks.program;
      return {
        number,
        id,
        title: (own ?? named)!,
        // On the map, where a question would not do as a name.
        name: (named ?? own)!,
        headed: own !== undefined,
        ...rest,
        ...(asks && { practice: { questions: asks.manifest.questions, formulas: asks.manifest.formulas, ...(asks.manifest.pictures && { pictures: asks.manifest.pictures }) } }),
        drill: drills.get(id) ?? [],
      };
    }),
  }));
  if (source) files["source/book.json"] = readFileSync(resolve(home, "book.json"), "utf8");
  files["manifest.json"] = pretty({ format: "lectio-1", sdk: SDK_VERSION, ...about, source });
  files["outline.json"] = pretty({ chapters: outline, sets });
  return { files, pictures, notices, ...(cover && { cover }) };
}

// Without a top-level await, which a config that is not a module could not load.
if (import.meta.main)
  pack(process.argv[2] ?? ".").then(
    (made) => void process.stdout.write(JSON.stringify(made)),
    (error) => {
      console.error((error as Error).message);
      process.exitCode = 1;
    },
  );
