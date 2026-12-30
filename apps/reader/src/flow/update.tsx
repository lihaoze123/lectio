// A newer Lectio: found quietly, read about when the reader likes, fetched only when asked to.
// Where it comes from is a `Feed`: the release page in the app, a few made up ones in the specimen.
import { Clipboard, Text, View, openUrl, signal, untracked, type JSX } from "nsh";
import { Action } from "../ui/design/button";
import { Note } from "../ui/design/floating";
import { waiting } from "../ui/design/motion";
import { Row, Rows } from "../ui/design/row";
import { compact, handheld, ink, t, tool } from "../ui/design/theme";
import { tr } from "../ui/words";
import type { Flow } from "./course";
import type { Host } from "./host";
import { Caption, Choices, Progress } from "./parts";

const releases = "https://github.com/lihaoze123/lectio/releases/latest";

/** `size` in bytes, when it is known. `here`: this copy of the app can put it in by itself. */
export type Found = { version: string; notes?: string; size?: number; here: boolean };
export type Feed = {
  /** Nothing when there is none. It fails without a connection. */
  check: () => Promise<Found | undefined>;
  /** Goes on where it broke off, unless it was stopped. */
  load: (on: (received: number, total?: number) => void, stop: AbortSignal) => Promise<void>;
  /** Puts it in as the app quits. */
  later: () => Promise<void>;
  /** Puts it in and starts again, or hands over to the system. */
  now: (flow: Flow) => Promise<void>;
};
/** `known`: one that was found and not put in yet. `day`: when it last looked by itself. */
export type Remembered = { auto: boolean; seen?: string; known?: string; day?: string };
// `later`: it goes in as the app quits.
type Stage = "none" | "found" | "loading" | "broken" | "ready" | "later";

const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));
/** The notes of a release: lines, under headings of their own after the first. */
const told = (notes: string) =>
  ("## " + tr("flow.update.log") + "\n" + notes)
    .split(/^## /m)
    .map((part) => part.split("\n").map((line) => line.replace(/^\s*[-*]\s+/, "").trim()).filter(Boolean))
    .filter((lines) => lines.length > 1)
    .map(([title, ...lines]) => ({ title, lines }));

export function createUpdates(feed: Feed, kept?: Remembered) {
  const stage = signal<Stage>("none");
  const found = signal<Found | undefined>(undefined);
  const memory = signal<Remembered>(kept ?? { auto: true });
  const remember = (more: Partial<Remembered>) => memory.set({ ...untracked(memory), ...more });
  const loaded = signal<{ received: number; total?: number }>({ received: 0 });
  const open = signal(false);
  // No browser would open the page.
  const stuck = signal(false);
  const refused = signal(false);
  let going: AbortController | undefined;

  const name = () => found()?.version ?? "";
  const at = (...stages: Stage[]) => stages.includes(stage());
  const news = () => (!at("none") && memory().seen !== name() ? tr("flow.update.found", { version: name() }) : undefined);
  const total = () => loaded().total ?? found()?.size;
  const look = () => {
    remember({ seen: name() });
    stuck.set(false);
    open.set(true);
  };
  /** Whether there is one. What is already on its way is left alone. */
  async function check() {
    const one = await feed.check();
    if (!at("none")) return true;
    remember({ known: one?.version });
    refused.set(false);
    found.set(one);
    if (one) stage.set("found");
    return !!one;
  }
  /** At the start of the app. Once a day is enough, and nobody hears of a failure. */
  async function start(day = new Date().toDateString()) {
    const { auto, known, day: last } = untracked(memory);
    if (!auto || (last === day && !known)) return;
    try {
      await check();
      remember({ day });
    } catch {
      // Tried again at the next start.
    }
  }
  async function load() {
    const mine = (going = new AbortController());
    if (!at("broken")) loaded.set({ received: 0 });
    stage.set("loading");
    const on = (received: number, total?: number) => {
      if (going === mine) loaded.set({ received, total });
    };
    const to = await feed.load(on, mine.signal).then(() => "ready" as const, () => "broken" as const);
    if (going === mine) stage.set(to);
  }
  function stop() {
    going?.abort();
    going = undefined;
    stage.set("found");
  }
  // What is installed stays as it was. The page is the way left.
  const put = (how: Promise<void>, to: Stage) =>
    how.then(
      () => stage.set(to),
      (error: Error & { code?: string }) => {
        // Android has just opened the page where the reader allows it.
        if (error.code === "ERR_NSH_UPDATE_PERMISSION_REQUIRED") return;
        console.warn("Not updated: " + error.message);
        found.set({ ...found()!, here: false });
        refused.set(true);
        stage.set("found");
        open.set(true);
      },
    );
  async function visit() {
    const { opened } = await openUrl(releases).catch(() => ({ opened: false }));
    stuck.set(!opened);
  }

  const says = (): string | undefined =>
    ({
      none: undefined,
      found: undefined,
      loading: total() ? tr("flow.update.percent", { n: Math.floor((loaded().received / total()!) * 100) }) : tr("flow.update.loading"),
      broken: tr("flow.update.broken"),
      ready: tr("flow.update.ready"),
      later: tr("flow.update.later"),
    })[stage()];

  /** The one sign of it: the first line of the settings, until it has been opened. */
  function News() {
    return (
      <If when={!!news()}>
        <Rows>
          <Row id="update-news" title={news()!} right={says()} onPress={look} />
        </Rows>
      </If>
    );
  }

  /** Its place among what there is to know about the app. */
  function Updates() {
    const answer = signal<string | undefined>(undefined);
    const checking = waiting();
    async function ask() {
      if (!at("none")) return look();
      if (checking.on()) return;
      answer.set(undefined);
      checking.start();
      const says = await check().then((one) => (one ? undefined : tr("flow.update.none")), () => tr("flow.update.offline"));
      checking.done(() => {
        // Asked for and answered here. It needs no line of its own.
        if (!at("none")) remember({ seen: name() });
        answer.set(says);
      });
    }
    return (
      <>
        <Rows>
          <Row
            id="update"
            title={at("none") ? tr("flow.update.check") : tr("flow.update.found", { version: name() })}
            right={says() ?? (checking.told() ? tr("flow.update.checking") : answer())}
            onPress={() => void ask()}
          />
        </Rows>
        <View style={{ paddingVertical: t.space[8] }}>
          <Choices
            id="auto"
            label={tr("flow.update.auto")}
            items={[tr("flow.settings.on"), tr("flow.settings.off")]}
            index={memory().auto ? 0 : 1}
            select={(i) => remember({ auto: i === 0 })}
          />
        </View>
      </>
    );
  }

  // Under a thumb a button takes the width there is.
  const Way = (props: { children: JSX.Element }) => <View class={compact() ? "flex-1" : ""}>{props.children}</View>;

  /** What is new and what to do about it. Closing it stops nothing. */
  function Over(props: { flow: Flow }) {
    const here = () => !!found()?.here;
    const word = () =>
      at("broken", "later")
        ? says()
        : at("found") && stuck()
          ? tr("flow.about.unopened") + tr("design.comma") + releases.replace("https://", "")
          : at("found") && refused()
            ? tr("flow.update.refused")
            : undefined;
    const all = () => (total() ? mb(total()!) : undefined);
    const some = () => Math.min(all() ?? Infinity, Math.floor(loaded().received / 1e6));
    return (
      <Note
        open={open()}
        title={"Lectio " + name()}
        close={() => open.set(false)}
        foot={
          <>
            <If when={at("loading")}>
              <Progress filled={all() ? some() : 0} total={all() ?? 1} label={tr("flow.update.loading")} count={all() ? `${some()} / ${all()} MB` : `${some()} MB`} />
            </If>
            {/* Only what the button does not say. */}
            <If when={!!word()}>
              <View testID="update-says" accessibilityLiveRegion="polite">
                <Caption>{word()}</Caption>
              </View>
            </If>
            <View class="flex-row justify-end" style={{ gap: t.gap.action }}>
              <If when={at("found") && here()}>
                <Way><Action id="update-load" variant="primary" label={found()?.size ? tr("flow.update.load", { n: mb(found()!.size!) }) : tr("flow.update.fetch")} onPress={() => void load()} /></Way>
              </If>
              <If when={at("found") && !here() && stuck()}>
                <Way><Action id="update-copy" variant="secondary" label={tr("flow.about.copy")} onPress={() => void Clipboard.writeText(releases)} /></Way>
              </If>
              <If when={at("found") && !here()}>
                <Way><Action id="update-page" variant="primary" label={tr("flow.update.page")} onPress={() => void visit()} /></Way>
              </If>
              <If when={at("loading")}>
                <Way><Action id="update-stop" variant="secondary" label={tr("design.cancel")} onPress={stop} /></Way>
              </If>
              <If when={at("broken")}>
                <Way><Action id="update-on" variant="primary" label={tr("flow.update.on")} onPress={() => void load()} /></Way>
              </If>
              <If when={at("ready") && !handheld()}>
                <Way><Action id="update-later" variant="secondary" label={tr("flow.update.quit")} onPress={() => void put(feed.later(), "later")} /></Way>
              </If>
              <If when={at("ready", "later")}>
                <Way>
                  <Action
                    id="update-now"
                    variant="primary"
                    label={tr(handheld() ? "flow.update.install" : "flow.update.restart")}
                    onPress={() => {
                      open.set(false);
                      void put(feed.now(props.flow), "ready");
                    }}
                  />
                </Way>
              </If>
            </View>
          </>
        }
      >
        {told(found()?.notes ?? "").map(({ title, lines }) => (
          <View style={{ gap: t.space[8] }}>
            <Caption>{title}</Caption>
            {lines.map((line) => (
              <Text style={{ ...tool.content, color: ink("body") }}>{line}</Text>
            ))}
          </View>
        ))}
      </Note>
    );
  }

  return {
    parts: { News, Updates, Over } satisfies Partial<Host>,
    start,
    read: () => memory(),
    /** As if the app had just been installed. For the specimen. */
    forget() {
      stop();
      open.set(false);
      found.set(undefined);
      stage.set("none");
      remember({ seen: undefined, known: undefined, day: undefined });
    },
  };
}
export type Updates = ReturnType<typeof createUpdates>;
