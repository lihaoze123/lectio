// Files, in the windows of the system. A copy of each course that is picked stays with the app.
import { Picker, platform } from "nsh";
import { Application } from "nsh/desktop";
import { Books, Export, Place } from "lesson-native";
import { dated, readBack, written } from "./backup";
import { bookFrom } from "./book";
import type { Exports, Got, Host, Trouble } from "./host";
import { putAway } from "./keep";
import { placeFor } from "./place";
import { tr } from "../ui/words";

// As much as crates/book takes. A larger file is not read at all.
const most = 32 * 1024 * 1024;

async function look(name: string, bytes: Uint8Array): Promise<Got> {
  try {
    const book = bookFrom(await Books.open(bytes));
    if (!book) return { trouble: "broken" };
    return { book, keep: () => putAway(book, bytes) };
  } catch (error) {
    // It says what is wrong in words for the author.
    console.warn(name + ": " + (error as Error).message);
    return { trouble: (await Books.trouble(bytes)) as Trouble };
  }
}
const at = (path: string) => async (): Promise<Got> => {
  // Larger than any course, a folder, or gone by now.
  const bytes = await Place.read(path, most).catch(() => null);
  return bytes ? look(path, bytes) : { trouble: "alien" };
};

// A phone is for reading. It hands the course on as it is.
const exports: Host["exports"] = () => ({
  forms: platform.os !== "android" && Export.able() ? ["lectio", "html", "pdf"] : ["lectio"],
  async ask(book, to) {
    const place = await placeFor(book.title, to);
    return place === undefined ? undefined : () => Export.write(book.id, to, place) as ReturnType<NonNullable<Awaited<ReturnType<Exports["ask"]>>>>;
  },
  stop: Export.stop,
});
const backups: Host["backups"] = () => ({
  async save(from) {
    const place = await placeFor(tr("flow.backup.file", { day: dated(from.day) }), "lectio-backup");
    return place === undefined ? undefined : () => Place.write(place, written(from));
  },
  async pick() {
    const [picked] = await Picker.pickFiles({ filters: [{ name: "Lectio", extensions: ["lectio-backup"] }], maxSize: most });
    return picked && (async () => (picked.file ? readBack(await picked.file.text()) : "alien"));
  },
});

export const host: Host = {
  courses: () => ({
    async pick() {
      // Some systems let any file through. What it is shows when it is opened.
      const [picked] = await Picker.pickFiles({ filters: [{ name: "Lectio", extensions: ["lectio"] }], maxSize: most });
      if (!picked) return undefined;
      return async () => (picked.file ? look(picked.name, new Uint8Array(await picked.file.arrayBuffer())) : { trouble: "alien" });
    },
  }),
  arrivals: {
    listen: (take) => Application.on("openFiles", ({ paths }) => paths.forEach((path) => take(at(path)))),
    at: (address) => at(decodeURIComponent(address.replace(/^file:\/\//, ""))),
  },
  // On an iPhone NSH has no way yet to put a file somewhere else.
  ...(platform.os !== "ios" && { exports, backups }),
};
