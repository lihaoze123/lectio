// Where a file goes that leaves the app: the reader says so in the window of the system.
import { platform } from "nsh";
import { FileDialog } from "nsh/desktop";
import { Place } from "lesson-native";

// Some systems do not take these in a name, and the title of a course may hold any.
const plain = (name: string) => name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, " ").trim();

/** Nothing when the reader chose no place. */
export async function placeFor(name: string, ending: string): Promise<string | undefined> {
  const file = `${plain(name)}.${ending}`;
  if (platform.os === "android") return (await Place.ask(file)) ?? undefined;
  const path = await FileDialog.saveFile({ fileName: file, filters: [{ name: ending === "lectio-backup" ? "Lectio" : ending, extensions: [ending] }] });
  if (!path) return undefined;
  // Not every one of them puts it on by itself.
  return path.endsWith("." + ending) ? path : `${path}.${ending}`;
}
