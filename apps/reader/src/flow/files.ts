// Files, in the windows of the system. A copy of each course that is picked stays with the app.
import { Picker, platform } from "nsh";
import { Books, Export, Place } from "lesson-native";
import { dated, readBack, written } from "./backup";
import { bookFrom } from "./book";
import type { Exports, Got, Host, Trouble } from "./host";
import { putAway } from "./keep";
import { placeFor } from "./place";
import { tr } from "../ui/words";

// As much as crates/book takes. A larger file is not read at all.
const most = 32 * 1024 * 1024;

export const host: Host = {
  courses: () => ({
    async pick() {
      // Some systems let any file through. What it is shows when it is opened.
      const [picked] = await Picker.pickFiles({ filters: [{ name: "Lectio", extensions: ["lectio"] }], maxSize: most });
      if (!picked) return undefined;
      return async (): Promise<Got> => {
        const { file } = picked;
        // Larger than any course.
        if (!file) return { trouble: "alien" };
        const bytes = new Uint8Array(await file.arrayBuffer());
        try {
          const book = bookFrom(await Books.open(bytes));
          if (!book) return { trouble: "broken" };
          return { book, keep: () => putAway(book, bytes) };
        } catch (error) {
          // It says what is wrong in words for the author.
          console.warn(picked.name + ": " + (error as Error).message);
          return { trouble: (await Books.trouble(bytes)) as Trouble };
        }
      };
    },
  }),
  // A phone is for reading. It hands the course on as it is.
  exports: () => ({
    forms: platform.os !== "android" && Export.able() ? ["lectio", "html", "pdf"] : ["lectio"],
    async ask(book, to) {
      const place = await placeFor(book.title, to);
      return place === undefined ? undefined : () => Export.write(book.id, to, place) as ReturnType<NonNullable<Awaited<ReturnType<Exports["ask"]>>>>;
    },
    stop: Export.stop,
  }),
  backups: () => ({
    async save(from) {
      const place = await placeFor(tr("flow.backup.file", { day: dated(from.day) }), "lectio-backup");
      return place === undefined ? undefined : () => Place.write(place, written(from));
    },
    async pick() {
      const [picked] = await Picker.pickFiles({ filters: [{ name: "Lectio", extensions: ["lectio-backup"] }], maxSize: most });
      return picked && (async () => (picked.file ? readBack(await picked.file.text()) : "alien"));
    },
  }),
};
