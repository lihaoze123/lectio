// Puts lessons into the page scripts/build-page.sh has made, the way crates/press
// does it for an exported one, for whoever writes them.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Book } from "../preview/server.ts";

const root = resolve(import.meta.dirname, "../../..");
const shell = process.env.LECTIO_PAGE ?? resolve(root, "target/press/page.html");
export const press = process.env.LECTIO_PRESS ?? resolve(root, "target/debug/lectio-press");

export function hasShell() {
  if (!existsSync(shell)) throw Error("还没有网页壳，请先在仓库根运行 scripts/build-page.sh");
}
/** An address that holds the photo, by the name of its file in the package. */
export const held = (file: string, path: string) => "data:image/" + file.split(".")[1].replace("jpg", "jpeg") + ";base64," + readFileSync(path, "base64");

const fill = (text: string, mark: string, value: string) => {
  if (!text.includes(mark)) throw Error("网页壳不对，请重新运行 scripts/build-page.sh");
  return text.replace(mark, () => value);
};
type Shown = Omit<Book, "cut" | "preview"> & { cut: boolean; preview?: Book["preview"]; answers?: Record<string, string[]> };
/** `inside`: what runs before the page starts, and after the lessons it reads. */
export function pageOf(book: Shown, inside = "") {
  const packed = '<script type="text/plain" id="lectio-package">';
  let page = fill(readFileSync(shell, "utf8"), "<!--lectio:title-->", book.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
  page = fill(page, packed, inside + packed);
  page = fill(page, "<!--lectio:package-->", "");
  return fill(page, "<!--lectio:params-->", JSON.stringify(book).replaceAll("<", "\\u003c"));
}
