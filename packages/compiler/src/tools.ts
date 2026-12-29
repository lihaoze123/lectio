// Where the programs written in Rust and the empty page lie: in this repository
// what was built last, in the published package what came along with it.
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

// Only the published package is JavaScript. See scripts/build-sdk.mjs.
const published = import.meta.filename.endsWith(".js");
const root = resolve(import.meta.dirname, published ? ".." : "../../..");
/** Of the files beside this one: the package has them compiled. */
export const own = (path: string) => resolve(import.meta.dirname, path + (published ? ".js" : ".ts"));

const native = "@lectio/sdk-" + process.platform + "-" + process.arch;
function came(name: string) {
  try {
    return resolve(dirname(createRequire(import.meta.url).resolve(native + "/package.json")), "bin", name);
  } catch {
    // Nothing lies there. Whoever starts it says so, by `missing`.
    return resolve(root, "bin", name);
  }
}
export const tool = (name: string) => (published ? came(name) : resolve(root, "target/debug", name));
export const missing = (what: string, name: string) =>
  Error("找不到" + what + (published ? "，缺少 " + native + "。目前只支持 Linux x64，安装时也不能跳过可选依赖" : "，请先运行 cargo build -p " + name));

export const shell = process.env.LECTIO_PAGE ?? resolve(root, published ? "page.html" : "target/press/page.html");
export const press = process.env.LECTIO_PRESS ?? tool("lectio-press");
/** `lectio-press build` has the lessons compiled by this. */
export const pressEnv = { ...process.env, LECTIO_PACK: own("pack"), LECTIO_PAGE: shell };
