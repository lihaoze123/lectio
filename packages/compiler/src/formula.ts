// Sets the formulas of a lesson while it is built. What is drawn later is only
// outlines, the same ones in the app, on a page and on paper. See crates/notation.
import { spawn } from "node:child_process";
import { resolve } from "node:path";

export type Plan = {
  paths: string[];
  terms: {
    width: number;
    height: number;
    depth: number;
    sign?: string;
    shapes: { x: number; y: number; path: number; scale: number; stroke: boolean }[];
    rules: { x: number; y: number; width: number; thickness: number }[];
    labels: { x: number; y: number; scale: number; text: string }[];
  }[];
};
export type Asked = { tex: string; inline: boolean };
const bin = process.env.LECTIO_NOTATION ?? resolve(import.meta.dirname, "../../../target/debug/lectio-notation");

export function typeset(asked: Asked[]): Promise<({ plan: Plan } | { error: string })[]> {
  if (!asked.length) return Promise.resolve([]);
  return new Promise((yes, no) => {
    const child = spawn(bin, { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    child.on("error", () => no(Error("找不到排公式的程序，请先运行 cargo build -p lectio-notation")));
    child.stdout.setEncoding("utf8").on("data", (s) => (out += s));
    child.on("close", (code) => (code ? no(Error("排公式的程序意外退出")) : yes(JSON.parse(out))));
    child.stdin.end(JSON.stringify(asked));
  });
}
