#!/usr/bin/env node
// npm create @lectio/textbook@beta my-book
// A project with one book in it. Inside a project that is there already, only the book.
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";

const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "package.json"), "utf8"));
const args = process.argv.slice(2);
if (args.length > 1 || args[0]?.startsWith("-")) stop("用法：npm create @lectio/textbook@beta 文件夹");

const asks = process.stdin.isTTY && process.stdout.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
// Ctrl+C and Ctrl+D.
const leave = () => stop("\n没有新建");
asks?.on("SIGINT", leave);
const ask = async (what, otherwise) => (await asks?.question(what + "（" + otherwise + "）：").catch(leave))?.trim() || otherwise;

const to = resolve(args[0] ?? (await ask("文件夹", "my-book")));
// A repository that was just made counts as empty.
if (existsSync(to) && readdirSync(to).some((f) => ![".git", ".jj"].includes(f))) stop(to + " 里已经有东西了，换一个文件夹");
const title = await ask("书名", basename(to));
const author = await ask("作者", "佚名");
asks?.close();

const config = resolve("vite.config.ts");
const joins = to !== process.cwd() && existsSync(config) && readFileSync(config, "utf8").includes("@lectio/");

mkdirSync(to, { recursive: true });
cpSync(join(import.meta.dirname, "book"), to, { recursive: true });
const write = (file, value) => writeFileSync(join(to, file), JSON.stringify(value, null, 2) + "\n");
// What a reader has done is kept under this id, so no two books may share one.
const word = basename(to).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "book";
write("book.json", {
  id: word + "-" + randomBytes(4).toString("hex"),
  title,
  version: "0.1.0",
  authors: [author],
  chapters: [{ title: "第一章", lessons: [{ file: "paging.mdx" }] }],
});
if (!joins) {
  cpSync(join(import.meta.dirname, "project"), to, { recursive: true });
  // npm leaves a .gitignore out of a package.
  writeFileSync(join(to, ".gitignore"), "node_modules/\ndist/\n*.lectio\n");
  write("package.json", {
    private: true,
    type: "module",
    scripts: { dev: "vite", build: "vite build", look: "lectio-look" },
    devDependencies: { "@lectio/sdk": version, vite: "^8.4.6" },
  });
}

const where = relative("", to);
const quoted = /^[\w./-]*$/.test(where) ? where : "'" + where.replaceAll("'", "'\\''") + "'";
const steps = joins ? ["npx vite --config vite.config.ts " + quoted] : [...(where ? ["cd " + quoted] : []), "npm install", "npm run dev"];
console.log("\n《" + title + "》建好了。接着运行：\n\n" + steps.map((s) => "  " + s).join("\n") + "\n");
if (process.platform !== "linux" || process.arch !== "x64") console.log("注意：测试版目前只能在 Linux x64 上预览和打包。\n");
