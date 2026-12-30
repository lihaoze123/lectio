// The releases on GitHub, as nsh.json names them. Nothing is taken that is not signed with our key.
import { locale } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit } from "nsh/updater";
import type { Feed } from "./update";

// NSH does not say how large it is before the download.
const sizeOf = (url: string) =>
  fetch(url, { method: "HEAD" }).then(
    (r) => (r.ok && Number(r.headers.get("content-length"))) || undefined,
    () => undefined,
  );

export const feed: Feed = {
  async check() {
    const one = await checkForUpdate({ locale: locale() });
    if (!one) return undefined;
    return { version: one.version, notes: one.notes ?? undefined, here: one.canInstall, size: one.canInstall ? await sizeOf(one.url) : undefined };
  },
  load: (on, signal) => downloadUpdate(({ received, total }) => on(received, total ?? undefined), { signal }),
  later: installOnQuit,
  now: installAndRestart,
};
