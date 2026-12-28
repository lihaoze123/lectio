// Starts a compiled lesson. The app runs this file first, then the lesson.
import { Fragment, h, options, render, type FunctionComponent } from "preact";
import * as jsx from "preact/jsx-runtime";
import { El, page } from "./dom.ts";
import * as lectio from "./index.ts";
import { blocks, calls, problems, say } from "./tree.ts";
import { walk } from "./parts.ts";

(globalThis as { document?: unknown }).document = page;
// Nothing runs later: what Preact puts off is done before the event ends.
const queue: (() => void)[] = [];
options.debounceRendering = (run) => void queue.push(run);
(options as { requestAnimationFrame?: unknown }).requestAnimationFrame = (run: () => void) => void queue.push(run);
function flush() {
  for (let i = 0; queue.length; i++) {
    if (i > 2000) throw Error("组件不停地改自己的状态，已经停下");
    queue.shift()!();
  }
}

type Source = { fileName?: string; lineNumber?: number };
const jsxDEV = (type: unknown, props: object, key: unknown, _: boolean, source?: Source) => {
  const ours = typeof type === "string" || (type as { kit?: boolean } | undefined)?.kit;
  return jsx.jsx(type as never, (ours && source ? { ...props, __at: source.fileName + ":" + source.lineNumber } : props) as never, key as never);
};
const modules: Record<string, object> = {
  lectio,
  react: lectio,
  "lectio/jsx-runtime": { Fragment, jsx: jsx.jsx, jsxs: jsx.jsxs },
  "lectio/jsx-dev-runtime": { Fragment, jsxDEV },
};
type Event = { call?: string; args?: unknown[]; results?: Record<string, boolean>; moves?: Record<string, string[]>; print?: boolean };
function start(lesson: (require: (name: string) => object, module: { exports: object }, exports: object) => void) {
  const module = { exports: {} };
  lesson((name) => modules[name] ?? fail("讲义不能引入 " + name), module, module.exports);
  const root = new El("root");
  render(h((module.exports as { default: FunctionComponent }).default, null), root as never);
  return (event: Event) => {
    if (event.call) calls.get(event.call)?.(...((event.args ?? []) as never[]));
    if (event.print) lectio.printing.value = true;
    if (event.results) lectio.results.value = event.results;
    if (event.moves) lectio.walked.value = { ...lectio.walked.value, ...event.moves };
    flush();
    calls.clear();
    const tree = blocks(root.childNodes);
    const names = new Set<string>();
    walk(tree, (n) => n.type === "Question" && names.add(n.props.name));
    for (const name of lectio.asked) if (!names.has(name)) say(undefined, "solved 或 moves 里写的 “" + name + "” 找不到这道题，题目有：" + ([...names].join("、") || "（无）"));
    // Taken out only now: the first ones were met while starting.
    return { tree, problems: problems.splice(0) };
  };
}
const fail = (message: string): never => {
  throw Error(message);
};
(globalThis as { __lectio?: unknown }).__lectio = { start };
