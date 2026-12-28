// Put into the page by the preview, never into an exported one. It stands between
// the app and page/host.js, and does over what the reader did when a lesson changes.
import { MOST, Stopped, redo, remember, type Did, type Event, type Turn } from "./replay.ts";
import type { Book, Server } from "./server.ts";

type Call = (name: string, args: any) => Promise<any>;
type Running = { lesson: string; log: Did[]; kept: boolean; turn: Turn };

const server = () => (parent as unknown as { lectio: Server }).lectio;
let book: Book = JSON.parse(document.getElementById("nsh-params")!.textContent!);
const running = new Map<number, Running>();
// The last thing done in each lesson, also of one that has stopped: once it is
// mended, the author wants to see the very step that broke.
const logs = new Map<string, Did[]>();

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const read = (text: string): Turn => JSON.parse(text);
(globalThis as { lectioPreview?: unknown }).lectioPreview = (own: { call: Call }) => {
  const start = async (args: { program: string }) => {
    const lesson = Object.keys(book.lessons).find((id) => book.lessons[id].program === args.program) ?? "";
    const open = async (log: Did[]) => {
      const { id, turn } = (await own.call("lesson.open", args)) as { id: number; turn: string };
      running.set(id, { lesson, log, kept: true, turn: read(turn) });
      logs.set(lesson, log);
      return { id, turn };
    };
    const past = logs.get(lesson) ?? [];
    let made = await open([...past]);
    if (!past.length) return made;
    let text = made.turn;
    try {
      const turn = await redo(read(text), past, async (event) => read((text = (await own.call("lesson.send", { id: made.id, event: JSON.stringify(event) })) as string)));
      if (turn) {
        running.get(made.id)!.turn = turn;
        return { id: made.id, turn: text };
      }
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
      server().stopped(lesson, error.log);
    }
    // It does not fit any more: from the beginning.
    void own.call("lesson.close", { id: made.id });
    running.delete(made.id);
    return open([]);
  };
  const send = async (args: { id: number; event: string }) => {
    const it = running.get(args.id);
    if (!it) return own.call("lesson.send", args);
    const event = JSON.parse(args.event) as Event;
    const did = remember(it.turn.tree, event);
    if (did && it.kept && !("results" in did && same(did, it.log.findLast((d) => "results" in d)))) it.log.push(did);
    if (it.log.length > MOST) {
      it.kept = false;
      it.log.length = 0;
    }
    try {
      const text = (await own.call("lesson.send", args)) as string;
      it.turn = read(text);
      return text;
    } catch (error) {
      if (it.kept) server().stopped(it.lesson, it.log);
      throw error;
    }
  };
  const functions: Record<string, (args: any) => unknown> = {
    "lesson.open": start,
    "lesson.send": send,
    "lesson.close": (args: { id: number }) => (running.delete(args.id), own.call("lesson.close", args)),
    // Resolves when something was saved.
    "lesson.next": async ({ version }: { version: number }) => (book = await server().next(version)),
    "lesson.fresh": ({ id }: { id: string }) => {
      logs.clear();
      server().at(id);
    },
    "lesson.edit": ({ path, line }: { path: string; line: number }) => server().edit(path, line),
  };
  return { call: async (name: string, args: unknown) => (functions[name] ? ((await functions[name](args)) ?? null) : own.call(name, args)) };
};
