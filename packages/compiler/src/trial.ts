// Runs a lesson in the sandbox the app uses, and walks through it once.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { walk, type Node } from "../sdk/parts.ts";
import type { Problem } from "../sdk/tree.ts";

export type Turn = { tree: Node[]; problems: Problem[] } | { error: string };
const vm = process.env.LECTIO_LESSON_VM ?? resolve(import.meta.dirname, "../../../target/debug/lectio-lesson-vm");

export class Trial {
  private child = spawn(vm, { stdio: ["pipe", "pipe", "inherit"] });
  private lines = createInterface({ input: this.child.stdout })[Symbol.asyncIterator]();
  private failed = new Promise<never>((_, no) => this.child.on("error", () => no(Error("找不到讲义沙盒，请先运行 cargo build -p lectio-lesson-vm"))));
  async send(value: object): Promise<Turn> {
    this.child.stdin.write(JSON.stringify(value) + "\n");
    const line = await Promise.race([this.lines.next(), this.failed]);
    if (line.done) return { error: "讲义沙盒意外退出" };
    return JSON.parse(line.value);
  }
  close() {
    this.child.stdin.end();
  }
}

type Call = { call: string };
/** The tree at every step of a walk, by the moves that are right. */
export async function goAlong(sdk: string, program: string, name: string, route: string[]) {
  const trial = new Trial();
  const trees: Node[][] = [];
  try {
    let turn = await trial.send({ sdk, program });
    for (let i = 0; ; i++) {
      if ("error" in turn) return { trees, problems: [], error: turn.error };
      trees.push(turn.tree);
      if (turn.problems.length && i) return { trees, problems: turn.problems };
      if (i === route.length) return { trees, problems: [] };
      turn = await trial.send({ moves: { [name]: route.slice(0, i + 1) } });
    }
  } finally {
    trial.close();
  }
}

/** Every tree met while opening the lesson, taking every choice and step, and solving every question. */
export async function tryOut(sdk: string, program: string, questions: string[]) {
  const trial = new Trial();
  const trees: Node[][] = [];
  const problems: Problem[] = [];
  let error: string | undefined;
  const take = async (event: object) => {
    const turn = await trial.send(event);
    if ("error" in turn) {
      error = turn.error;
      return undefined;
    }
    for (const p of turn.problems) if (!problems.some((x) => x.message === p.message && x.at === p.at)) problems.push(p);
    trees.push(turn.tree);
    return turn.tree;
  };
  const all = (tree: Node[], type: string) => {
    const out: Node[] = [];
    walk(tree, (n) => n.type === type && out.push(n));
    return out;
  };
  const step = async (from: Node[]): Promise<boolean> => {
    let tree = from;
    for (const { id } of all(tree, "Steps"))
      for (let i = 0; i < 200; i++) {
        const p = all(tree, "Steps").find((n) => n.id === id)?.props as { last: boolean; onNext: Call } | undefined;
        if (!p || p.last) break;
        const next = await take(p.onNext);
        if (!next) return false;
        tree = next;
      }
    return true;
  };
  try {
    const first = await take({ sdk, program });
    if (first && (await step(first)))
      for (const { props } of all(first, "Choose")) {
        const { labels, onChange } = props as unknown as { labels: string[]; onChange: Call };
        for (let i = 0; i < labels.length && !error; i++) {
          const tree = await take({ ...onChange, args: [i] });
          if (tree) await step(tree);
        }
      }
    if (!error && questions.length) await take({ results: Object.fromEntries(questions.map((q) => [q, true])) });
  } finally {
    trial.close();
  }
  return { trees, problems, error };
}
