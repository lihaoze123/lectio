#!/usr/bin/env node
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { exportHtml } from "./press.ts";

const usage = `用法：lectio export <教材.lectio> [--to html] [--only 1.2] [-o 文件.html]
默认在教材旁生成同名的单文件网页。用 --only 按目录编号只导出一节。`;

async function main() {
  const { positionals, values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      to: { type: "string", default: "html" },
      only: { type: "string" },
      output: { type: "string", short: "o" },
    },
    allowPositionals: true,
  });
  if (values.help) return console.log(usage);
  const [command, file] = positionals;
  if (command !== "export" || positionals.length !== 2 || values.to !== "html") throw Error(usage);
  if (!file.endsWith(".lectio")) throw Error("请指定打包好的 .lectio 文件");
  if (values.output !== undefined && resolve(values.output) === resolve(file)) throw Error("网页不能覆盖输入的教材");
  await exportHtml(resolve(file), console.warn, values.only, values.output);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
