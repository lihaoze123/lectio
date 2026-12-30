// A newer Lectio: found quietly, read about when the reader likes, fetched only when asked to.
// The specimen has no server. What a check finds is chosen in the settings.
import { Clipboard, Text, View, appInfo, cleanup, openUrl, signal, type JSX } from "nsh";
import { Action } from "../../src/ui/design/button";
import { Note } from "../../src/ui/design/floating";
import { waiting } from "../../src/ui/design/motion";
import { Row, Rows } from "../../src/ui/design/row";
import { compact, handheld, ink, t, tool } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import type { Flow } from "../../src/flow/course";
import { Caption, Choices, Panel, Progress, panelPad } from "../../src/flow/parts";

const next = "0.2.0";
const size = 16;
const releases = "https://github.com/lihaoze123/lectio/releases/latest";

const worlds = ["none", "found", "breaks", "elsewhere", "offline"] as const;
type World = (typeof worlds)[number];
const world = signal<World>("none");
// `later`: it goes in as the app quits.
type Stage = "none" | "found" | "loading" | "broken" | "ready" | "later";
const stage = signal<Stage>("none");
// Which version the reader has looked at.
const seen = signal<string | undefined>(undefined);
const auto = signal(true);
const loaded = signal(0);
const open = signal(false);
// No browser would open the page.
const stuck = signal(false);
const installed = signal<string | undefined>(undefined);

export const version = () => installed() ?? appInfo().version ?? "";
const news = () => (stage() !== "none" && seen() !== next ? tr("flow.update.found", { version: next }) : undefined);

const newer = () => world() !== "none" && world() !== "offline" && version() !== next;
const look = () => {
  seen.set(next);
  stuck.set(false);
  open.set(true);
};

let timer: ReturnType<typeof setInterval> | undefined;
function stop(to: Stage) {
  clearInterval(timer);
  stage.set(to);
}
// What did arrive is kept when the line breaks, and let go when the reader stops it.
function load() {
  if (stage() !== "broken") loaded.set(0);
  const breaks = world() === "breaks" && stage() !== "broken";
  stop("loading");
  timer = setInterval(() => {
    loaded.set(loaded() + 1);
    if (loaded() >= size) stop("ready");
    else if (breaks && loaded() >= size / 2) stop("broken");
  }, 250);
}
// The real app starts again here, or hands over to the system.
function install(flow: Flow) {
  open.set(false);
  installed.set(next);
  stop("none");
  flow.go("learn");
}

async function visit() {
  const { opened } = await openUrl(releases).catch(() => ({ opened: false }));
  stuck.set(!opened);
}

const says = (): string | undefined =>
  ({
    none: undefined,
    found: undefined,
    loading: tr("flow.update.percent", { n: Math.floor((loaded() / size) * 100) }),
    broken: tr("flow.update.broken"),
    ready: tr("flow.update.ready"),
    later: tr("flow.update.later"),
  })[stage()];

/** The one sign of it: the first line of the settings, until it has been opened. */
export function News() {
  return (
    <If when={!!news()}>
      <Rows>
        <Row id="update-news" title={news()!} right={says()} onPress={look} />
      </Rows>
    </If>
  );
}

/** Its place among what there is to know about the app. */
export function Updates() {
  const found = signal<string | undefined>(undefined);
  const checking = waiting();
  let answer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(answer));
  function check() {
    if (stage() !== "none") return look();
    if (checking.on()) return;
    found.set(undefined);
    checking.start();
    answer = setTimeout(
      () =>
        checking.done(() => {
          if (!newer()) return found.set(tr(world() === "offline" ? "flow.update.offline" : "flow.update.none"));
          // Asked for and answered here. It needs no line of its own.
          seen.set(next);
          stage.set("found");
          found.set(undefined);
        }),
      900,
    );
  }
  return (
    <>
      <Rows>
        <Row
          id="update"
          title={stage() === "none" ? tr("flow.update.check") : tr("flow.update.found", { version: next })}
          right={says() ?? (checking.told() ? tr("flow.update.checking") : found())}
          onPress={check}
        />
      </Rows>
      <View style={{ paddingVertical: t.space[8] }}>
      <Choices
        id="auto"
        label={tr("flow.update.auto")}
        items={[tr("flow.settings.on"), tr("flow.settings.off")]}
        index={auto() ? 0 : 1}
        select={(i) => auto.set(i === 0)}
      />
      </View>
    </>
  );
}

// Under a thumb a button takes the width there is.
const Way = (props: { children: JSX.Element }) => <View class={compact() ? "flex-1" : ""}>{props.children}</View>;

/** What is new and what to do about it. Closing it stops nothing. */
export function UpdatePanel(props: { flow: Flow }) {
  const at = (...stages: Stage[]) => stages.includes(stage());
  const elsewhere = () => world() === "elsewhere";
  const word = () =>
    at("broken", "later") ? says() : at("found") && stuck() ? tr("flow.about.unopened") + tr("design.comma") + releases.replace("https://", "") : undefined;
  const part = (title: string, lines: string[]) => (
    <View style={{ gap: t.space[8] }}>
      <Caption>{title}</Caption>
      {lines.map((line) => (
        <Text style={{ ...tool.content, color: ink("body") }}>{line}</Text>
      ))}
    </View>
  );
  return (
    <Note
      open={open()}
      title={"Lectio " + next}
      close={() => open.set(false)}
      foot={
        <>
          <If when={at("loading")}>
            <Progress filled={loaded()} total={size} label={tr("flow.update.loading")} count={`${loaded()} / ${size} MB`} />
          </If>
          {/* Only what the button does not say. */}
          <If when={!!word()}>
            <View testID="update-says" accessibilityLiveRegion="polite">
              <Caption>{word()}</Caption>
            </View>
          </If>
          <View class="flex-row justify-end" style={{ gap: t.gap.action }}>
            <If when={at("found") && !elsewhere()}>
              <Way><Action id="update-load" variant="primary" label={tr("flow.update.load", { n: size })} onPress={load} /></Way>
            </If>
            <If when={at("found") && elsewhere() && stuck()}>
              <Way><Action id="update-copy" variant="secondary" label={tr("flow.about.copy")} onPress={() => void Clipboard.writeText(releases)} /></Way>
            </If>
            <If when={at("found") && elsewhere()}>
              <Way><Action id="update-page" variant="primary" label={tr("flow.update.page")} onPress={() => void visit()} /></Way>
            </If>
            <If when={at("loading")}>
              <Way><Action id="update-stop" variant="secondary" label={tr("design.cancel")} onPress={() => stop("found")} /></Way>
            </If>
            <If when={at("broken")}>
              <Way><Action id="update-on" variant="primary" label={tr("flow.update.on")} onPress={load} /></Way>
            </If>
            <If when={at("ready") && !handheld()}>
              <Way><Action id="update-later" variant="secondary" label={tr("flow.update.quit")} onPress={() => stage.set("later")} /></Way>
            </If>
            <If when={at("ready", "later")}>
              <Way><Action id="update-now" variant="primary" label={tr(handheld() ? "flow.update.install" : "flow.update.restart")} onPress={() => install(props.flow)} /></Way>
            </If>
          </View>
        </>
      }
    >
      {part(tr("flow.update.log"), [tr("flow.update.logA"), tr("flow.update.logB"), tr("flow.update.logC")])}
      {part(tr("flow.update.mind"), [tr("flow.update.mindA")])}
    </Note>
  );
}

/** Only in the specimen: what the check at the next launch comes back with. */
export function Launches(props: { flow: Flow }) {
  const listed = signal(false);
  const names = { none: "flow.update.asNone", found: "flow.update.asFound", breaks: "flow.update.asBreaks", elsewhere: "flow.update.asElsewhere", offline: "flow.update.asOffline" } as const;
  return (
    <>
      <Row id="launch" title={tr("flow.update.sample")} onPress={() => listed.set(true)} />
      <Panel open={listed()} title={tr("flow.update.sample")} close={() => listed.set(false)}>
        <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24], gap: t.space[4] }}>
          {worlds.map((kind) => (
            <Row
              id={"launch-" + kind}
              title={tr(names[kind])}
              onPress={() => {
                listed.set(false);
                world.set(kind);
                seen.set(undefined);
                installed.set(undefined);
                stop(auto() && newer() ? "found" : "none");
                props.flow.go("learn");
              }}
            />
          ))}
        </View>
      </Panel>
    </>
  );
}
