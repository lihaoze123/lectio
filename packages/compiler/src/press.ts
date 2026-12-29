import { spawn } from "node:child_process";
import { missing, press, pressEnv } from "./tools.ts";

export async function runPress(args: string[], warn: (text: string) => void) {
  const made = await new Promise<{ code: number | null; said: string }>((yes, no) => {
    const child = spawn(press, args, { stdio: ["ignore", "inherit", "pipe"], env: pressEnv });
    let said = "";
    child.stderr.on("data", (d) => (said += d));
    child.on("error", () => no(missing("打包和导出程序", "lectio-press")));
    child.on("close", (code) => yes({ code, said: said.trim() }));
  });
  if (made.code !== 0) {
    const error = Error(made.said);
    // What is wrong is in the lessons, not in the plugin.
    error.stack = made.said;
    throw error;
  }
  if (made.said) warn(made.said);
}

export function exportHtml(file: string, warn: (text: string) => void, only?: string, out?: string) {
  const args = ["export", file, "--to", "html"];
  if (only !== undefined) args.push("--only", only);
  if (out !== undefined) args.push("-o", out);
  return runPress(args, warn);
}
