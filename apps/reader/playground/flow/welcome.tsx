// The first launch: one thing on each page, shown as it will be. Everything has a sound
// choice already, so whoever just goes on ends up well. The last page leads into a lesson.
import { Image, Scroll, Text, View, fontScale, signal, type JSX } from "nsh";
import mark from "../../src/ui/mark.svg";
import { Action } from "../../src/ui/design/button";
import { Picks } from "../../src/ui/design/picks";
import { Row, Rows } from "../../src/ui/design/row";
import { ink, t, tint, type } from "../../src/ui/design/theme";
import { tr } from "../../src/ui/words";
import type { Flow } from "./course";
import { starter } from "./outline";
import { Arrive, Column, Foot, Keys, Main, Progress, Side, Title, top } from "./parts";
import { language, scheme, size } from "./settings";

type Scheme = "light" | "dark";
// A page in small: a title, a few lines, the button.
function Mini(props: { scheme: Scheme }) {
  const line = (width: `${number}%`, color: string, height: number = t.space[4]) => (
    <View style={{ width, height, borderRadius: t.radius.small, backgroundColor: color }} />
  );
  return (
    <View class="flex-1 justify-between" style={{ padding: t.space[12], backgroundColor: ink("canvas", props.scheme) }}>
      <View style={{ gap: t.space[8] }}>
        {line("60%", ink("title", props.scheme), t.space[8])}
        {line("100%", tint("disabled", props.scheme))}
        {line("100%", tint("disabled", props.scheme))}
        {line("70%", tint("disabled", props.scheme))}
      </View>
      {line("100%", ink("action", props.scheme), t.space[16])}
    </View>
  );
}
const pages = (...of: Scheme[]) => () => (
  <View
    accessible={false}
    class="flex-row"
    style={{
      height: t.space[48] * 3,
      borderRadius: t.radius.control,
      borderCurve: "continuous",
      overflow: "hidden",
      borderWidth: t.optical.step,
      borderColor: tint("divider"),
    }}
  >
    {of.map((s) => <Mini scheme={s} />)}
  </View>
);
// Each at its own size, whatever is chosen now.
const letter = (times: number) => () => (
  <View accessible={false} class="items-center justify-center" style={{ height: t.space[48] }}>
    <Text style={{ ...type().title, fontSize: (type().title.fontSize * times) / fontScale(), lineHeight: t.space[48] / fontScale(), color: ink("title") }}>
      {tr("flow.welcome.letter")}
    </Text>
  </View>
);

function Head(props: { title: string; says: string }) {
  return (
    <View style={{ gap: t.space[8] }}>
      <Title>{props.title}</Title>
      <Text style={{ ...type().body, color: ink("secondary") }}>{props.says}</Text>
    </View>
  );
}

export function Welcome(props: { flow: Flow; bring: () => void; busy: boolean }) {
  const step = signal(0);
  const steps: (() => JSX.Element)[] = [
    () => (
      <>
        <Image src={mark} accessible={false} style={{ width: t.space[48], height: t.space[48], tintColor: ink("action") }} />
        <Head title={tr("flow.welcome.hello")} says={tr("flow.welcome.helloSays")} />
        <Picks
          id="language"
          label={tr("flow.settings.language")}
          items={language.names().map((title) => ({ title }))}
          value={language.value()}
          choose={language.choose}
        />
      </>
    ),
    () => (
      <>
        <Head title={tr("flow.welcome.scheme")} says={tr("flow.welcome.schemeSays")} />
        <Picks
          id="scheme"
          across
          label={tr("flow.settings.scheme")}
          items={scheme.names().map((title, i) => ({ title, picture: [pages("light", "dark"), pages("light"), pages("dark")][i] }))}
          value={scheme.value()}
          choose={scheme.choose}
        />
      </>
    ),
    () => (
      <>
        <Head title={tr("flow.welcome.size")} says={tr("flow.welcome.sizeSays")} />
        <Picks
          id="size"
          across
          label={tr("flow.settings.size")}
          items={size.names().map((title, i) => ({ title, picture: letter([1, 1.15, 1.35][i]) }))}
          value={size.value()}
          choose={size.choose}
        />
        <View testID="looks-sample" style={{ padding: t.space[16], borderRadius: t.radius.panel, borderCurve: "continuous", backgroundColor: ink("experiment") }}>
          <Text style={{ ...type().body, color: ink("body") }}>{tr("flow.welcome.sample")}</Text>
        </View>
      </>
    ),
    () => (
      <>
        <Head title={tr("flow.welcome.course")} says={tr("flow.welcome.courseSays")} />
        <Rows>
          <Row id="begin" icon="book" title={starter.title} hint={tr("flow.welcome.starter")} trailing onPress={props.flow.tryOut} />
          <Row
            id="import-first"
            icon="add"
            title={props.busy ? tr("flow.shelf.busy") : tr("flow.shelf.bring")}
            hint={tr("flow.welcome.file")}
            trailing
            onPress={() => !props.busy && props.bring()}
          />
        </Rows>
      </>
    ),
  ];
  const back = () => step.set(Math.max(0, step() - 1));
  return (
    <View class="flex-1" testID="welcome">
      <If when={step() > 0}>
        <Keys map={{ escape: back }} />
      </If>
      <Column top={t.space[24]} bottom={t.space[8]}>
        <Progress
          filled={step() + 1}
          total={steps.length}
          label={tr("flow.welcome.progress")}
          count={tr("flow.welcome.at", { n: step() + 1, all: steps.length })}
        />
      </Column>
      <Each of={[step()]} key={(n) => n}>
        {(n) => (
          <Arrive>
            <Scroll class="flex-1">
              <Column top={top()} bottom={t.space[24]}>
                <View style={{ gap: t.space[32] }}>{steps[n()]()}</View>
              </Column>
            </Scroll>
          </Arrive>
        )}
      </Each>
      <Foot>
        <If when={step() > 0}>
          <Side>
            <Action id="welcome-back" size="large" snug label={tr("flow.back.plain")} onPress={back} />
          </Side>
        </If>
        <If when={step() < steps.length - 1} else={<View class="flex-1" />}>
          <Main>
            <Action id="welcome-next" variant="primary" label={tr("flow.ask.onward")} onPress={() => step.set(step() + 1)} />
          </Main>
        </If>
      </Foot>
    </View>
  );
}
