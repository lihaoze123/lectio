// What the reader did in a lesson, in words that survive an edit of the lesson.
// A program numbers its elements from the top, so one more paragraph changes every
// number. Here a press is remembered as "the second Steps of this board, next".
// A lesson has no clock and no chance in it: the same presses give the same page.
import type { Node } from "../sdk/parts.ts";

export type Turn = { tree: Node[] };
export type Event = { call: string; args?: unknown[] } | { results: Record<string, boolean> } | { moves: Record<string, string[]> };
export type Did = { key: string; args?: unknown[] } | { results: Record<string, boolean> } | { moves: Record<string, string[]> };
// Done over in two seconds at worst. Whoever did more starts from the beginning.
export const MOST = 300;

const isCall = (v: unknown): v is { call: string } => typeof (v as { call?: unknown } | null)?.call === "string";
/** The name of everything that can be pressed, by its number in the program. */
export function names(tree: Node[]) {
  const made = new Map<string, string>();
  const count = new Map<string, number>();
  const see = (nodes: Node[], within: string) => {
    for (const { type, props, children } of nodes) {
      const p = props as Record<string, unknown>;
      const own = p.part ?? (type === "Steps" || type === "Choose" ? p.name : "") ?? "";
      const name = (what: string, value: unknown) => {
        if (!isCall(value)) return;
        const key = [within, type, own, what].join("/");
        const n = (count.get(key) ?? 0) + 1;
        count.set(key, n);
        made.set(value.call, key + "/" + n);
      };
      for (const [what, value] of Object.entries(p)) if (what !== "prints") for (const v of Array.isArray(value) ? value : [value]) name(what, v);
      name("onPart", (p.spots as { onPart?: unknown } | undefined)?.onPart);
      see(children, type === "Board" || type === "Question" ? String(p.name) : within);
    }
  };
  see(tree, "");
  return made;
}

export function remember(tree: Node[], event: Event): Did | undefined {
  if (!("call" in event)) return event;
  const key = names(tree).get(event.call);
  return key === undefined ? undefined : { key, ...(event.args?.length && { args: event.args }) };
}

/** Does it all over. Gives nothing back when something is no longer there, and
 *  throws `Stopped` when the lesson does not survive it. */
export async function redo<T extends Turn>(first: T, log: Did[], send: (event: Event) => Promise<T>): Promise<T | undefined> {
  let turn = first;
  for (const [i, did] of log.entries()) {
    let event: Event;
    if (!("key" in did)) event = did;
    else {
      const call = [...names(turn.tree)].find(([, key]) => key === did.key)?.[0];
      if (!call) return undefined;
      event = { call, ...(did.args && { args: did.args }) };
    }
    try {
      turn = await send(event);
    } catch (error) {
      throw new Stopped((error as Error).message, log.slice(0, i + 1));
    }
  }
  return turn;
}
export class Stopped extends Error {
  log: Did[];
  constructor(message: string, log: Did[]) {
    super(message);
    this.log = log;
  }
}

const verbs: Record<string, string> = {
  "Steps/onNext": "点“下一步”",
  "Steps/onPrevious": "点“上一步”",
  "Steps/onFirst": "点“播放”",
  "Choose/onChange": "换选项",
  "Slider/onChange": "拖滑块",
  "Sequence/onEdit": "改那一串",
  "Button/onPress": "按按钮",
};
/** The last thing done, as the author would say it. */
export function lastly(log: Did[]) {
  const last = log.at(-1);
  if (!last) return "打开时";
  if ("results" in last) return "答完题后";
  if ("moves" in last) return "走一遍时";
  const [within, type, , what] = last.key.split("/");
  const times = log.filter((did) => "key" in did && did.key === last.key).length;
  const where = within && within !== "board" ? "在“" + within + "”里" : "";
  return where + (verbs[type + "/" + what] ?? "点图里或正文里的一处") + (times > 1 ? "，第 " + times + " 次时" : "时");
}
