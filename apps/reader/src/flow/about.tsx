// Which Lectio this is, where to write when something is wrong, and whose work it stands on.
import { Clipboard, List, Scroll, Text, View, appInfo, openUrl, platform, signal } from "nsh";
import { Works, type Work } from "lesson-native";
import { Ask, type Question } from "../ui/design/floating";
import { Row, Rows } from "../ui/design/row";
import { ink, t, tool } from "../ui/design/theme";
import { tr } from "../ui/words";
import { Caption, Panel, panelPad } from "./parts";
import type { Flow } from "./course";

const issues = "https://github.com/lihaoze123/lectio/issues/new";
// The first questions anyone would ask back. The reader sees them before anything is sent.
const report = (version: string) => {
  const { build } = appInfo();
  const about = `Lectio ${version}${build === null ? "" : ` (${build})`}, ${platform.os} ${platform.version}`;
  return `${issues}?body=${encodeURIComponent(`\n\n---\n${about}`)}`;
};

// Lectio itself, then the largest of what goes out with it. All of it, with the terms, is in `Works`. The names of licenses are the same in every language.
const works = [
  { id: "lectio", name: "Lectio", license: "Apache 2.0", at: "https://github.com/lihaoze123/lectio" },
  { id: "nsh", name: "NSH", license: "Apache 2.0", at: "https://github.com/longbridge/nsh" },
  { id: "quickjs", name: "quickjs-jit", license: "MIT", at: "https://github.com/longbridge/quickjs-jit" },
  { id: "ratex", name: "RaTeX", license: "MIT", at: "https://github.com/erweixin/RaTeX" },
  { id: "zstd", name: "zstd-rs", license: "BSD 3-Clause", at: "https://github.com/gyscos/zstd-rs" },
  { id: "geist", name: "Geist, Geist Mono", license: "OFL 1.1", at: "https://github.com/vercel/geist-font" },
];

export function About(props: { flow: Flow }) {
  const { flow } = props;
  const { Updates } = flow.host;
  const version = () => flow.host.version?.() ?? appInfo().version ?? "";
  const listed = signal(false);
  // All of them, and the one whose terms are being read.
  const all = signal<(Work & { index: number })[] | undefined>(undefined);
  const read = signal<(Work & { index: number }) | undefined>(undefined);
  // One step back at a time.
  const back = () => (read() ? read.set(undefined) : all() ? all.set(undefined) : listed.set(false));
  const open = signal(false);
  const question = signal<Question | undefined>(undefined);
  // Without a browser the address can still be taken elsewhere.
  async function visit(url: string, address: string) {
    const { opened } = await openUrl(url).catch(() => ({ opened: false }));
    if (opened) return;
    listed.set(false);
    question.set({
      title: tr("flow.about.unopened"),
      body: tr("flow.about.unopenedWhy", { address: address.replace("https://", "") }),
      act: tr("flow.about.copy"),
      run: () => void Clipboard.writeText(address),
    });
    open.set(true);
  }
  return (
    <View testID="about" style={{ gap: t.gap.label }}>
      <Caption>{tr("flow.about.name")}</Caption>
      <View
        testID="version"
        accessible
        accessibilityLabel={`${tr("flow.about.version")}，${version()}`}
        class="flex-row items-center justify-between"
        style={{ minHeight: t.hit.touch, gap: t.gap.inline }}
      >
        <Text style={{ ...tool.content, color: ink("title") }}>{tr("flow.about.version")}</Text>
        <Text style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>{version()}</Text>
      </View>
      {Updates ? <Updates flow={flow} /> : <></>}
      <Rows>
        <Row id="feedback" title={tr("flow.about.feedback")} onPress={() => void visit(report(version()), issues)} />
        <Row id="licenses" title={tr("flow.about.licenses")} onPress={() => listed.set(true)} />
      </Rows>
      <Panel open={listed()} title={read()?.name ?? tr(all() ? "flow.about.all" : "flow.about.licenses")} close={back}>
        <If when={!!all()}>
          <List each={all()!} keyExtractor={(work) => work.name} estimatedItemSize={t.space[32] * 2} style={{ display: read() ? "none" : "flex", flexShrink: 1, height: all()!.length * t.space[32] * 2 }}>
            {(work) => <View style={{ paddingHorizontal: panelPad() }}><Row id={"work-" + work().name} title={work().name} hint={work().license} onPress={() => read.set(work())} /></View>}
          </List>
        </If>
        <If when={!!read()}>
          <Scroll style={{ flexShrink: 1 }} testID="terms">
            <View style={{ paddingHorizontal: panelPad() + t.space[12], paddingBottom: t.space[24], gap: t.space[32] }}>
              {Works.terms(read()!.index).map((text) => (
                <Text style={{ ...t.type.nav, color: ink("body"), userSelect: "text" }}>{text}</Text>
              ))}
            </View>
          </Scroll>
        </If>
        <If when={!all()}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24], gap: t.space[4] }}>
            {works.map((work) => (
              <Row id={"license-" + work.id} title={work.name} right={work.license} onPress={() => void visit(work.at, work.at)} />
            ))}
            <Row id="licenses-all" title={tr("flow.about.all")} trailing onPress={() => all.set(Works.list().map((work, index) => ({ ...work, index })))} />
          </View>
        </Scroll>
        </If>
      </Panel>
      <Ask open={open()} question={question()} close={() => open.set(false)} />
    </View>
  );
}
