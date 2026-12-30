// What belongs to the whole app: how it looks and moves.
import { Scroll, Text, View, setColorScheme, setFontScale, signal } from "nsh";
import { setLocale } from "nsh/i18n";
import { Row, Rows } from "../../src/ui/design/row";
import { Segmented } from "../../src/ui/design/segmented";
import { buzzes, landed } from "../../src/ui/design/feel";
import { handheld, ink, quietMotion, t, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import { About } from "./about";
import { Backups } from "./backup";
import { trouble } from "./paper";
import { Caption, Column, Title, slim, slimmable, tail, top } from "./parts";
import { tr } from "../../src/ui/words";

function Choices(props: { id: string; label: string; items: string[]; index: number; select: (i: number) => void }) {
  return (
    <View class="flex-row items-center justify-between flex-wrap" style={{ gap: t.gap.inline }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
      <Segmented id={props.id} label={props.label} labels={props.items} value={props.index} choose={props.select} />
    </View>
  );
}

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

const troubles = ["none", "stops", "blank"] as const;
const kinds = ["fine", "slow", "bad"] as const;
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
      <Backups flow={flow} />
      <About />
      <View style={{ gap: t.gap.label }}>
        <Caption>{tr("flow.settings.specimen")}</Caption>
        <Choices
          id="files"
          label={tr("flow.settings.files")}
          items={[tr("flow.settings.fine"), tr("flow.settings.slow"), tr("flow.settings.bad")]}
          index={kinds.indexOf(flow.files())}
          select={(i) => flow.files.set(kinds[i])}
        />
        <Choices
          id="lessons"
          label={tr("flow.settings.lessons")}
          items={[tr("flow.settings.fine"), tr("flow.settings.stops"), tr("flow.settings.blank")]}
          index={troubles.indexOf(trouble())}
          select={(i) => trouble.set(troubles[i])}
        />
        <Rows>
          <Row
            id="wait"
            title={tr("flow.settings.wait")}
            onPress={() => {
              flow.wait(3);
              flow.go("practice");
            }}
          />
          <If when={!!props.anew}>
            <Row id="anew" title={tr("flow.settings.anew")} onPress={() => props.anew?.()} />
          </If>
          <If when={!!props.exit}>
            <Row id="flow-exit" title={tr("flow.settings.exit")} onPress={() => props.exit?.()} />
          </If>
        </Rows>
      </View>
    </>
  );
}

// The side bar leads here. Without one, the same choices stand under the books.
export function SettingsPage(props: { flow: Flow; exit?: () => void; anew?: () => void }) {
  return (
    <Scroll class="flex-1" testID="settings-page">
      <Column top={top()} bottom={tail()}>
        <View style={{ gap: t.space[32] }}>
          <Title>{tr("flow.settings.title")}</Title>
          <Settings {...props} sample />
        </View>
      </Column>
    </Scroll>
  );
}
