// The window around the preview. The preview keeps the strict policy of an exported
// page and cannot reach a server, so this side hears from Vite and hands it on.
import type { Did } from "./replay.ts";
import type { Book, Server } from "./server.ts";

let book: Book | undefined;
let waiting: { after: number; yes: (book: Book) => void }[] = [];
const post = (path: string, value: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value) });
async function load() {
  const made = (await (await fetch("/@lectio/book")).json()) as Book;
  if (book && made.preview.version < book.preview.version) return;
  book = made;
  document.title = book.title;
  const ready = waiting.filter((w) => book!.preview.version > w.after);
  waiting = waiting.filter((w) => !ready.includes(w));
  for (const w of ready) w.yes(book);
}
const server: Server = {
  next: (after) => new Promise((yes) => (book && book.preview.version > after ? yes(book) : waiting.push({ after, yes }))),
  stopped: (lesson: string, log: Did[]) => void post("/@lectio/stopped", { lesson, log }),
  at(lesson) {
    history.replaceState(null, "", "#" + encodeURIComponent(lesson));
    void post("/@lectio/stopped", { lesson });
  },
  edit: (path, line) => void fetch("/__open-in-editor?file=" + encodeURIComponent(path + ":" + line + ":1")),
};
(window as unknown as { lectio: Server }).lectio = server;
(import.meta as unknown as { hot: { on: (name: string, run: () => void) => void } }).hot.on("lectio:changed", () => void load());
await load();
const frame = document.createElement("iframe");
frame.title = "讲义预览";
frame.src = "/@lectio/page?open=" + location.hash.slice(1);
document.body.replaceChildren(frame);
