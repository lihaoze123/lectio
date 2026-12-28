import { type App, open, type OpenOptions } from "nsh/test";
import type { Edition } from "../../src/desktop/model";
import { books } from "./books.generated";

// The installed library that the native side would answer with, kept in memory.
const editions: Edition[] = books.map((b, i) => ({
  key: String(i).repeat(64),
  id: b.id,
  version: b.version,
  author: b.author,
  title: b.title,
  subtitle: b.subtitle,
  lectures: b.lectures.length,
  concepts: b.concepts.length,
  questions: b.questions.length,
  limited: 0,
  archived: false,
}));

export async function openLibrary(options: OpenOptions) {
  const session = new Map<string, { state: unknown; evidence: unknown[] }>();
  const app = await open("../../App.tsx", {
    ...options,
    modules: {
      "reader-native": {
        "Desktop.catalog": JSON.stringify({ selected: editions[0].key, root: "/isolated", preferences: null, books: editions }),
        "Desktop.readBook": async (key: string) =>
          JSON.stringify({
            package: { book: books[editions.findIndex((e) => e.key === key)], manifest: {}, assets: [] },
            preferences: null,
            revision: 0,
            session: session.get(key) ?? { state: null, evidence: [] },
          }),
        "Desktop.persist": (key: string, _: string, state: string, events: string) => {
          const evidence = [...(session.get(key)?.evidence ?? []), ...JSON.parse(events)];
          session.set(key, { state: JSON.parse(state), evidence });
          return "1";
        },
      },
    },
  });
  await app.waitFor("book-0");
  return app;
}

// The worked example starts side by side at step 0. Show one queue, at step 6.
export async function single(app: App) {
  await app.press("fifo-compare");
  for (let i = 0; i < 6; i++) await app.press("fifo-next");
}
