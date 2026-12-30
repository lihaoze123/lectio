// What belongs to the whole app: how it looks and moves.
import { Scroll, Text, View, setColorScheme, setFontScale, signal } from "nsh";
import { setLocale } from "nsh/i18n";
import { Row, Rows } from "../ui/design/row";
import { buzzes, landed } from "../ui/design/feel";
import { handheld, ink, quietMotion, t, tool, type } from "../ui/design/theme";
import type { Flow } from "./course";
import { About } from "./about";
import { BackupRows } from "./backup";
import { Caption, Choices, Column, Title, slim, slimmable, tail, top } from "./parts";
import { tr } from "../ui/words";

// The choices outlive a visit to this page. The first launch asks for the same ones.
const picked = signal(0);
const schemes = ["system", "light", "dark"] as const;
export const scheme = {
  names: () => [tr("flow.settings.system"), tr("flow.settings.light"), tr("flow.settings.dark")],
  value: () => picked(),
  choose: (i: number) => {
    picked.set(i);
    setColorScheme(schemes[i]);
  },
};
const sized = signal(0);
const sizes = ["system", 1.15, 1.35] as const;
export const size = {
  names: () => [tr("flow.settings.normal"), tr("flow.settings.large"), tr("flow.settings.larger")],
  value: () => sized(),
  choose: (i: number) => {
    sized.set(i);
    setFontScale(sizes[i]);
  },
};
// Each language by its own name, so that who cannot read this one still finds theirs.
const tongues = [null, "zh", "en"] as const;
const tongue = signal(0);
export const language = {
  names: () => [tr("flow.settings.system"), "中文", "English"],
  value: () => tongue(),
  choose: (i: number) => {
    tongue.set(i);
    setLocale(tongues[i]);
  },
};

/** All of the choices, by what they mean and not by where they stand in their row. */
export type Choice = { scheme: string; size: string | number; language: string | null; slim: boolean; quiet: boolean; buzz: boolean };
export const choices = {
  read: (): Choice => ({
    scheme: schemes[picked()],
    size: sizes[sized()],
    language: tongues[tongue()],
    slim: slim(),
    quiet: quietMotion(),
    buzz: buzzes(),
  }),
  apply(now: Choice) {
    // One this version does not have is left as the system has it.
    const at = (all: readonly unknown[], value: unknown) => Math.max(0, all.indexOf(value));
    scheme.choose(at(schemes, now.scheme));
    size.choose(at(sizes, now.size));
    language.choose(at(tongues, now.language));
    slim.set(now.slim);
    quietMotion.set(now.quiet);
    buzzes.set(now.buzz);
  },
};

// How the text looks. In a lesson the page behind it is its own sample.
export function Looks() {
  return (
    <>
      <Choices id="scheme" label={tr("flow.settings.scheme")} items={scheme.names()} index={scheme.value()} select={scheme.choose} />
      <Choices id="size" label={tr("flow.settings.size")} items={size.names()} index={size.value()} select={size.choose} />
    </>
  );
}
export function Settings(props: { flow: Flow; exit?: () => void; anew?: () => void; sample?: boolean }) {
  const { flow } = props;
  const { Tools } = flow.host;
  const backups = flow.host.backups?.(flow);
  return (
    <>
      <Choices id="language" label={tr("flow.settings.language")} items={language.names()} index={language.value()} select={language.choose} />
      <Looks />
      <If when={props.sample}>
        <View
          style={{
            // The words it shows the size of.
            marginTop: t.gap.paragraph - t.space[32],
            padding: t.space[16],
            borderRadius: t.radius.panel,
            borderCurve: "continuous",
            backgroundColor: ink("experiment"),
          }}
        >
          <Text style={{ ...type().body, color: ink("body") }}>
            {tr("flow.settings.sample")}
          </Text>
        </View>
      </If>
      <If when={slimmable()}>
        <Choices
          id="nav"
          label={tr("flow.settings.nav")}
          items={[tr("flow.settings.sidebar"), tr("flow.settings.slim")]}
          index={slim() ? 1 : 0}
          select={(i) => {
            slim.set(i === 1);
            // The settings lie under the books beside a rail, and on a page of their own beside
            // the side bar. This page has them either way, so the choice stays in sight.
            if (flow.route().page !== "settings") flow.route.set({ page: "settings" });
          }}
        />
      </If>
      <Choices
        id="motion"
        label={tr("flow.settings.motion")}
        items={[tr("flow.settings.system"), tr("flow.settings.less")]}
        index={quietMotion() ? 1 : 0}
        select={(i) => quietMotion.set(i === 1)}
      />
      {/* A computer has nothing to shake. */}
      <If when={handheld()}>
        <Choices
          id="buzz"
          label={tr("flow.settings.buzz")}
          items={[tr("flow.settings.on"), tr("flow.settings.off")]}
          index={buzzes() ? 0 : 1}
          select={(i) => {
            buzzes.set(i === 0);
            // Turned on, it shows at once what it is.
            landed();
          }}
        />
      </If>
      {backups ? <BackupRows flow={flow} at={backups} /> : <></>}
      <About flow={flow} />
      {Tools ? <Tools flow={flow} /> : <></>}
    </>
  );
}

// The side bar leads here. Without one, the same choices stand under the books.
export function SettingsPage(props: { flow: Flow }) {
  const { News } = props.flow.host;
  return (
    <Scroll class="flex-1" testID="settings-page">
      <Column top={top()} bottom={tail()}>
        <View style={{ gap: t.space[32] }}>
          <Title>{tr("flow.settings.title")}</Title>
          {News ? <News flow={props.flow} /> : <></>}
          <Settings {...props} sample />
        </View>
      </Column>
    </Scroll>
  );
}
