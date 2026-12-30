// The second half of scripts/build-sdk.sh: what goes into the npm packages.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const from = join(root, "packages/compiler");
const out = join(root, "target/sdk");
const [sdk, native] = [join(out, "sdk"), join(out, "sdk-linux-x64")];
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const write = (path, value) => writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(native, "bin"), { recursive: true });

execFileSync(join(from, "node_modules/.bin/tsc"), ["-p", join(from, "tsconfig.publish.json")], { stdio: "inherit" });

const { name, version, type, dependencies } = json(join(from, "package.json"));
const about = { version, license: "Apache-2.0", repository: { type: "git", url: "git+https://github.com/lihaoze123/lectio.git" }, publishConfig: { access: "public", tag: "beta" } };
write(join(sdk, "package.json"), {
  name,
  description: "用 MDX 写交互讲义，预览并打包成 .lectio。测试版",
  ...about,
  type,
  engines: { node: ">=24.2" },
  exports: { ".": { types: "./sdk/index.d.ts" }, "./vite": { types: "./src/vite.d.ts", default: "./src/vite.js" }, "./tsconfig.json": "./tsconfig.json", "./package.json": "./package.json" },
  bin: { lectio: "src/cli.js", "lectio-look": "src/look.js" },
  dependencies,
  peerDependencies: { vite: "^8.4.6" },
  optionalDependencies: { [name + "-linux-x64"]: version },
});
write(join(native, "package.json"), { name: name + "-linux-x64", description: name + " 在 Linux x64 上用的程序", ...about, os: ["linux"], cpu: ["x64"], files: ["bin", "THIRD-PARTY.txt"] });
write(join(native, "README.md"), "[" + name + "](https://www.npmjs.com/package/" + name + ") 在 Linux x64 上用的程序，会随它自动安装。\n");
const maker = join(root, "packages/create");
cpSync(maker, join(out, "create"), { recursive: true });
const { private: _, ...create } = json(join(maker, "package.json"));
write(join(out, "create/package.json"), { ...create, ...about });
for (const folder of [sdk, native, join(out, "create")]) cpSync(join(root, "LICENSE"), join(folder, "LICENSE"));
for (const file of ["README.md", "tsconfig.json"]) cpSync(join(from, "publish", file), join(sdk, file));
cpSync(join(root, "target/press/page.html"), join(sdk, "page.html"));
cpSync(join(root, "skills/lesson/SKILL.md"), join(sdk, "skills/lesson/SKILL.md"));
cpSync(join(root, "docs/protocol/FORMAT.md"), join(sdk, "docs/protocol/FORMAT.md"));
for (const folder of ["examples/lessons", "examples/halving"])
  for (const file of execFileSync("git", ["ls-files"], { cwd: join(root, folder), encoding: "utf8" }).trim().split("\n"))
    if (!/^package|^vite\.config/.test(file)) cpSync(join(root, folder, file), join(sdk, folder, file));
for (const file of ["lectio-lesson-vm", "lectio-notation", "lectio"]) cpSync(join(root, "target/sdk-build/x86_64-unknown-linux-musl/release", file), join(native, "bin", file));

// Everything built in, with the words its license asks to be passed on.
const words = (folder) => readdirSync(folder).filter((f) => /^(licen[sc]e|copying|notice|copyright)/i.test(f)).flatMap((f) => { try { return [readFileSync(join(folder, f), "utf8").trim()]; } catch { return []; } });
const { packages, resolve: graph } = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", "x86_64-unknown-linux-musl"], { cwd: root, encoding: "utf8", maxBuffer: 1e9 }));
const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
const used = new Set();
const take = (id) => {
  if (used.has(id)) return;
  used.add(id);
  for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) take(d.pkg);
};
for (const p of packages) if (["lectio-lesson-vm", "lectio-notation", "lectio"].includes(p.name)) take(p.id);
const crates = packages.filter((p) => used.has(p.id) && p.source).sort((a, b) => a.name.localeCompare(b.name));
const section = (title, texts) => "=".repeat(72) + "\n" + title + "\n\n" + texts.join("\n\n") + "\n";
write(join(native, "THIRD-PARTY.txt"), crates.map((p) => section(p.name + " " + p.version + "  " + (p.license ?? "见下文") + (p.repository ? "\n" + p.repository : ""), words(dirname(p.manifest_path)))).join("\n"));
const nsh = join(dirname(dirname(execFileSync("bash", ["-c", "readlink -f \"$(command -v nsh)\""], { encoding: "utf8" }).trim())), "share/licenses/nsh/LICENSE-APACHE");
if (!existsSync(nsh)) throw Error("找不到 NSH 的许可证：" + nsh);
write(join(sdk, "THIRD-PARTY.txt"), "网页壳 page.html 里有这些：\n\n" + section("Native Shell 0.11.0  Apache-2.0\nhttps://github.com/longbridge/nsh", [readFileSync(nsh, "utf8")]) + "\n" + section("Geist、Geist Mono  OFL-1.1", [readFileSync(join(root, "apps/reader/src/ui/design/fonts/OFL.txt"), "utf8")]));

// Nothing of this computer, and nothing that only the repository has.
// GitHub's machines are all alike, and what NSH built on one of them says so.
const own = [root, process.env.HOME].filter((path) => path !== "/home/runner");
const look = (folder) => {
  for (const f of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, f.name);
    if (f.isDirectory()) look(path);
    else {
      const text = readFileSync(path);
      const found = own.find((p) => text.includes(p));
      if (found) throw Error(path + " 里有本机的路径 " + found);
    }
  }
};
look(out);
// The page is packed. Before that it lay here.
look(join(root, "target/press/site"));
console.log("做好了：target/sdk 里的 sdk、sdk-linux-x64 和 create，" + version);
