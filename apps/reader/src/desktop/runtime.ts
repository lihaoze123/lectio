import { Desktop } from "reader-native";
import { decode, empty, type Preferences, type Storage, type State } from "../learning/state";
import type { Asset, Book } from "../learning/content";
import type { DesktopContext, Source, Volume } from "./model";

// Do not put the entire library, every asset and every evidence journal into
// the JS engine on launch. Exactly one verified edition is loaded at a time.
export async function activate(
  key: string,
  host: Omit<DesktopContext, "assets" | "source" | "key">,
  position: "resume" | "shelf" | "tab",
  temporary = false,
): Promise<Volume> {
  const data = (
    temporary
      ? {
          package: JSON.parse(await Desktop.temporaryBook(key)),
          revision: 0,
          preferences: host.catalog().preferences,
          session: { state: null, evidence: [] },
        }
      : JSON.parse(await Desktop.readBook(key))
  ) as {
    package: { book: Book; manifest: Source; assets: Asset[] };
    preferences: Preferences | null;
    revision: number;
    recovery?: string | null;
    session: { state: State | null; evidence: unknown[] };
  };
  const { book, manifest, assets } = data.package;
  const session = data.session;
  const initial = session.state ?? empty([book]);
  const prefs = data.preferences;
  if (prefs) {
    initial.appearance = prefs.appearance;
    initial.interactive = prefs.interactive;
    initial.scale = prefs.scale;
    initial.expanded = prefs.expanded;
    initial.quiet = prefs.quiet;
  }
  session.state = initial;
  let revision = String(data.revision);
  const storage: Storage = {
    desktop: { ...host, assets, key, source: manifest, temporary },
    load: () => JSON.stringify(session),
    useMemory() {
      temporary = true;
      storage.desktop!.temporary = true;
      host.onTemporary?.();
    },
    save(state, events) {
      if (!temporary) revision = Desktop.persist(key, revision, state, events);
      session.state = JSON.parse(state);
      session.evidence.push(...JSON.parse(events));
    },
  };
  let state: State;
  try {
    ({ state } = decode(storage.load(), [book]));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw Error("学习记录无法打开。请保留本册原文件，从同一备份恢复。" + reason + "\nVault/packages/" + key);
  }
  if (data.recovery) await Desktop.finishRecovery(key, data.recovery);
  if (position !== "resume") {
    state.route = position === "shelf" ? "shelf" : state.progress[book.id].tab;
    storage.save(JSON.stringify(state), "[]");
  }
  return { storage, book, key };
}
