// Courses from files the reader picks in the window of the system. A copy of each stays with the app.
import { Picker } from "nsh";
import { Books } from "lesson-native";
import { bookFrom } from "./book";
import type { Got, Host, Trouble } from "./host";
import { putAway } from "./keep";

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
};
