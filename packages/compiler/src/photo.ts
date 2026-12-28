// Photos and screenshots that lie beside a lesson. The program only ever knows
// their names. The app has the pictures themselves.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { imageSize } from "image-size";

const MOST = 4 * 1024 * 1024;
const SIDE = 4096;
const kinds: Record<string, string> = { png: "png", jpg: "jpg", jpeg: "jpg", webp: "webp" };

export type Photo = { path: string; file: string; width: number; height: number };
/** Checks and measures a picture. `file` is its name in a package, made from what is in it. */
export function photo(home: string, name: string): Photo | { error: string } {
  const bad = (message: string) => ({ error: "图片 “" + name + "” " + message });
  if (/^(\w+:|\/\/)/.test(name)) return { error: "图片要放在讲义旁边，写它的文件名，不能用网址" };
  const kind = kinds[name.split(".").pop()!.toLowerCase()];
  if (!kind) return bad("不行，只收 PNG、JPG 和 WebP。示意图直接画在 <Drawing> 里");
  const path = resolve(home, name);
  if (relative(home, path).startsWith("..") || !existsSync(path)) return bad("找不到，要放在讲义旁边，写它的文件名");
  const size = statSync(path).size;
  if (size > MOST) return bad("有 " + (size / 1024 / 1024).toFixed(1) + " MB，最多 4 MB");
  const bytes = readFileSync(path);
  let it: ReturnType<typeof imageSize>;
  try {
    it = imageSize(bytes);
  } catch {
    return bad("打不开，可能坏了");
  }
  if (it.type !== kind) return bad("的内容和扩展名不是同一种图片");
  if (Math.max(it.width, it.height) > SIDE) return bad("是 " + it.width + " × " + it.height + " 像素，最长边最多 " + SIDE);
  // Not every reader of these files turns it the same way.
  if ((it.orientation ?? 1) !== 1) return bad("是转着存的，在看图软件里转正再存一次");
  return { path, file: createHash("sha256").update(bytes).digest("hex").slice(0, 16) + "." + kind, width: it.width, height: it.height };
}

/** Every picture the source names. Steps not taken in a trial run have theirs too. */
export const named = (home: string, sources: string[]) =>
  new Set(sources.flatMap((s) => [...s.matchAll(/["'`(<]([^"'`()<>]+\.(?:png|jpe?g|webp))(?=["'`)>\s])/gi)].map((m) => m[1])).filter((name) => existsSync(resolve(home, name))));
