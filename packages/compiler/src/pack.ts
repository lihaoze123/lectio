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

export async function pack(folder: string) {
  const home = resolve(folder);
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
  const { chapters, source, ...about } = read.data;
  const files: Record<string, string> = {};
  const notices: string[] = [];
  const failed: string[] = [];
  const ids = new Set<string>();
  const outline = await Promise.all(
    chapters.map(async (chapter, c) => ({
      title: chapter.title,
      lessons: await Promise.all(
        chapter.lessons.map(async (entry, l) => {
          const file = resolve(home, entry.file);
          const number = c + 1 + "." + (l + 1);
          const id = basename(file, ".mdx");
          const none = { number, id, title: "", headed: false, headings: [], questions: [], text: [], formulas: {} };
          if (relative(home, file).startsWith("..") || !existsSync(file)) return failed.push("book.json：找不到讲义 " + entry.file), none;
          if (!/^[A-Za-z0-9][\w-]*$/.test(id) || ids.has(id)) return failed.push("book.json：" + entry.file + (ids.has(id) ? " 和另一份讲义重名" : " 的文件名只能用字母、数字、横线和下划线")), none;
          ids.add(id);
          try {
            const made = await buildLesson(file);
            const { sdk: _, title: own, ...rest } = made.manifest;
            const title = own ?? entry.title;
            if (!title) return failed.push(entry.file + " 没有一级标题，请写上，或在 book.json 里给它 title"), none;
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
  if (source) files["source/book.json"] = readFileSync(path, "utf8");
  files["manifest.json"] = pretty({ format: "lectio-trial-1", sdk: SDK_VERSION, ...about, source });
  files["outline.json"] = pretty({ chapters: outline });
  return { files, notices };
}

if (import.meta.main)
  try {
    process.stdout.write(JSON.stringify(await pack(process.argv[2] ?? ".")));
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
