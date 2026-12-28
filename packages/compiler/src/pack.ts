// Compiles a folder with a book.json into the files of a .lectio, as JSON on
// stdout. crates/press zips them, so that the archive is made in one place.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";
import { z } from "zod";
import { buildLesson, LessonError, SDK_VERSION } from "./lesson.ts";

const text = z.string().trim().min(1).max(200);
const book = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+([.-][a-z0-9]+)*$/, "只能用小写字母、数字、点和横线"),
  title: text,
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "要写成 1.0.0 这样"),
  authors: z.array(text).min(1),
  license: text.optional(),
  homepage: z.url({ protocol: /^https?$/ }).optional(),
  /** Whether the MDX goes along. */
  source: z.boolean().default(false),
  chapters: z.array(z.strictObject({ title: text, lessons: z.array(z.strictObject({ file: z.string().endsWith(".mdx"), title: text.optional() })).min(1) })).min(1),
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
      else if (!/^[A-Za-z0-9][\w-]*$/.test(id)) wrong = entry.file + " 的文件名只能用字母、数字、横线和下划线";
      else if (ids.has(id)) wrong = entry.file + " 和另一份讲义重名";
      else ids.add(id);
      return { ...entry, path, id, number: c + 1 + "." + (l + 1), wrong };
    }),
  }));
}
export const untitled = (file: string) => file + " 没有一级标题，请写上，或在 book.json 里给它 title";

export async function pack(folder: string) {
  const home = resolve(folder);
  const shelf = readBook(home);
  const { chapters: _, source, ...about } = shelf;
  const files: Record<string, string> = {};
  const notices: string[] = [];
  const failed: string[] = [];
  const outline = await Promise.all(
    shelve(home, shelf).map(async (chapter) => ({
      title: chapter.title,
      lessons: await Promise.all(
        chapter.lessons.map(async ({ path: file, id, number, wrong, ...entry }) => {
          const none = { number, id, title: "", headed: false, headings: [], questions: [], text: [], formulas: {} };
          if (wrong) return failed.push("book.json：" + wrong), none;
          try {
            const made = await buildLesson(file);
            const { sdk: _, title: own, ...rest } = made.manifest;
            const title = own ?? entry.title;
            if (!title) return failed.push(untitled(entry.file)), none;
            files["lessons/" + id + ".js"] = made.program;
            files["handout/" + id + ".json"] = pretty(made.handout);
            if (source) for (const f of made.files) files["source/" + relative(home, resolve(dirname(file), f.name))] = f.source + "\n";
            notices.push(...made.notices);
            return { number, id, title, headed: own !== undefined, ...rest };
          } catch (error) {
            if (!(error instanceof LessonError)) throw error;
            return failed.push(error.message), none;
          }
        }),
      ),
    })),
  );
  if (failed.length) throw Error(failed.join("\n"));
  if (source) files["source/book.json"] = readFileSync(resolve(home, "book.json"), "utf8");
  files["manifest.json"] = pretty({ format: "lectio-trial-1", sdk: SDK_VERSION, ...about, source });
  files["outline.json"] = pretty({ chapters: outline });
  return { files, notices };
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
