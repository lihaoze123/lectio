// The Vite plugin for writing lessons. `vite` shows the folder as the exported page
// would, `vite build` makes a .lectio of it. The page itself is built beforehand by
// scripts/build-page.sh, and the package is made by crates/press.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { relative, resolve } from "node:path";
import { build } from "esbuild";
import type { Plugin, ViteDevServer } from "vite";
import type { Fault } from "../preview/server.ts";
import { readBook, shelve } from "./pack.ts";
import { Workshop } from "./workshop.ts";

const root = resolve(import.meta.dirname, "../../..");
const shell = process.env.LECTIO_PAGE ?? resolve(root, "target/press/page.html");
const press = process.env.LECTIO_PRESS ?? resolve(root, "target/debug/lectio-press");
const client = "virtual:lectio";
const OUTER = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>讲义预览</title>
<link rel="icon" href="data:,">
<style>html, body, iframe { width: 100%; height: 100%; margin: 0; border: 0; display: block } p { margin: 0; padding: 24px; font: 14px sans-serif }</style>
</head>
<body><p>正在编译讲义…</p><script type="module" src="/@id/${client}"></script></body>
</html>`;

const bundled = async (name: string, format: "iife" | "esm") => {
  const made = await build({ entryPoints: [resolve(import.meta.dirname, "../preview", name)], bundle: true, write: false, format, target: "es2022", charset: "utf8" });
  return made.outputFiles[0].text;
};
const body = async (req: IncomingMessage) => {
  let text = "";
  for await (const part of req) if ((text += part).length > 1e6) throw Error("too much");
  return JSON.parse(text);
};
const told = (f: Fault) => f.file + (f.line ? ":" + f.line + ":" + f.column : "") + " " + f.message;

async function serve(server: ViteDevServer) {
  const { root: home, logger } = server.config;
  if (!existsSync(shell)) throw Error("还没有网页壳，请先在仓库根运行 scripts/build-page.sh");
  let before: string[] = [];
  let noticed: string[] = [];
  const shop = new Workshop(home, () => {
    server.ws.send("lectio:changed", { version: shop.version });
    // The same words as on the page, for whoever does not look at it.
    const now = shop.faults().map(told);
    for (const line of now) if (!before.includes(line)) logger.error(line, { timestamp: true });
    if (before.length && !now.length) logger.info("没有错了", { timestamp: true });
    before = now;
    for (const line of shop.notices()) if (!noticed.includes(line)) logger.warn("提醒：" + line, { timestamp: true });
    noticed = shop.notices();
  });
  const ready = shop.touch().catch((error) => {
    logger.error(String((error as Error).stack ?? error));
    throw error;
  });
  server.watcher.on("all", (event, path) => {
    if (!event.endsWith("Dir")) shop.touch(path).catch((error) => logger.error(String((error as Error).stack ?? error)));
  });
  const inside = "<script>" + (await bundled("shell.ts", "iife")).replace(/<\/script/gi, "<\\/script") + "</script>\n";
  const fill = (text: string, mark: string, value: string) => {
    if (!text.includes(mark)) throw Error("网页壳不对，请重新运行 scripts/build-page.sh");
    return text.replace(mark, () => value);
  };
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const send = (type: string, text: string) => {
      res.setHeader("content-type", type + "; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(text);
    };
    try {
      if (url.pathname === "/") return send("text/html", await server.transformIndexHtml("/", OUTER));
      if (!url.pathname.startsWith("/@lectio/")) return next();
      await ready;
      if (url.pathname === "/@lectio/book") return send("application/json", JSON.stringify(shop.book()));
      if (url.pathname === "/@lectio/page") {
        const book = shop.book(url.searchParams.get("open") ?? undefined);
        let page = readFileSync(shell, "utf8");
        page = fill(page, "<!--lectio:title-->", book.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
        // Before the page starts, and after the lessons it reads.
        page = fill(page, '<script type="text/plain" id="lectio-package">', inside + '<script type="text/plain" id="lectio-package">');
        page = fill(page, "<!--lectio:package-->", "");
        return send("text/html", fill(page, "<!--lectio:params-->", JSON.stringify(book).replaceAll("<", "\\u003c")));
      }
      // Asked for as JSON, which another site cannot do unasked.
      if (url.pathname === "/@lectio/stopped" && req.method === "POST" && req.headers["content-type"] === "application/json") {
        const { lesson, log } = await body(req);
        await shop.stopped(String(lesson), log);
        return send("application/json", "null");
      }
      next();
    } catch (error) {
      next(error);
    }
  });
}

async function pack(home: string, out: string, warn: (text: string) => void) {
  const book = readBook(home);
  mkdirSync(out, { recursive: true });
  // The name an exported page gives it too. See crates/press/src/page.rs.
  const file = resolve(out, book.title.replace(/[/\\:*?"<>|]/g, " ") + ".lectio");
  const made = await new Promise<{ code: number | null; said: string }>((yes, no) => {
    const child = spawn(press, ["build", home, "-o", file], { stdio: ["ignore", "inherit", "pipe"] });
    let said = "";
    child.stderr.on("data", (d) => (said += d));
    child.on("error", () => no(Error("找不到打包程序，请先运行 cargo build -p lectio-press")));
    child.on("close", (code) => yes({ code, said: said.trim() }));
  });
  if (made.code !== 0) {
    const error = Error(made.said);
    // What is wrong is in the lessons, not in the plugin.
    error.stack = made.said;
    throw error;
  }
  if (made.said) warn(made.said);
  const left = new Workshop(home).unlisted(shelve(home, book));
  if (left.length) warn("没有写进 book.json，没有打包：" + left.map((p) => relative(home, p)).join("、"));
}

export function lectio(): Plugin {
  let home = "";
  let out = "";
  let warn: (text: string) => void = console.warn;
  return {
    name: "lectio",
    config: (user) => ({
      appType: "custom",
      clearScreen: false,
      // No lesson goes through Vite itself.
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { open: user.server?.open ?? true },
      builder: {
        async buildApp(builder) {
          await pack(home, out, warn);
          // Nothing is left for Vite to bundle.
          for (const environment of Object.values(builder.environments)) environment.isBuilt = true;
        },
      },
    }),
    configResolved(config) {
      home = config.root;
      out = resolve(home, config.build.outDir);
      warn = (text) => config.logger.warn(text);
    },
    resolveId: (id) => (id === client ? "\0" + client : undefined),
    load: (id) => (id === "\0" + client ? bundled("outer.ts", "esm") : undefined),
    configureServer: serve,
  };
}
