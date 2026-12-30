// The first launch: one thing on each page, shown as it will be. Everything has a sound
// choice already, so whoever just goes on ends up well. The last page leads into a lesson.
import { Image, Scroll, Text, View, createAnimatedValue, fontScale, signal, type JSX } from "nsh";
import mark from "../../src/ui/mark.svg";
import { Action } from "../../src/ui/design/button";
import { Picks } from "../../src/ui/design/picks";
import { alight, respond } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { Tap, side } from "../../src/ui/design/tap";
import { ink, solid, t, tint, tool, type } from "../../src/ui/design/theme";
import { joined, tr } from "../../src/ui/words";
import type { Flow } from "./course";
import { starter } from "./outline";
import { Arrive, Caption, Column, Foot, Keys, Main, Side, Title, top } from "./parts";
import { Cover } from "./shelf";
import { language, scheme, size } from "./settings";

type Scheme = "light" | "dark";
// The map in small: a few blocks on their way, and the button.
function Mini(props: { scheme: Scheme }) {
  const block = (hue: 1 | "quiet", at: "flex-start" | "center" | "flex-end") => {
    const { face, edge } = t.pilot.block[props.scheme][hue];
    return <View style={{ alignSelf: at, width: t.space[24], maxWidth: "100%", height: t.space[24], borderRadius: t.radius.control, borderCurve: "continuous", backgroundColor: face, boxShadow: side("card", edge) }} />;
  };
  return (
    <View class="flex-1 justify-between" style={{ padding: t.space[8], paddingTop: t.space[12], backgroundColor: ink("canvas", props.scheme) }}>
      <View style={{ width: "60%", height: t.space[8], borderRadius: t.radius.small, backgroundColor: ink("title", props.scheme) }} />
      <View style={{ gap: t.space[4] }}>
        {block(1, "center")}
        {block(1, "flex-end")}
        {block("quiet", "center")}
      </View>
      <View style={{ height: t.space[16], borderRadius: t.radius.small, backgroundColor: ink("action", props.scheme), boxShadow: side("card", ink("actionEdge", props.scheme)) }} />
    </View>
  );
}
const pages = (...of: Scheme[]) => () => (
  <View
    accessible={false}
    class="flex-row"
    style={{
      height: t.space[32] * 5,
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

// What the page is about, on a block that is put down when the page opens.
function Badge(props: { size: number; face: string; edge: string; children: JSX.Element }) {
  const [y, seen] = [createAnimatedValue(0), createAnimatedValue(1)];
  alight(y, seen, t.space[24]);
  return (
    <View
      accessible={false}
      class="items-center justify-center"
      style={{
        width: props.size,
        height: props.size + t.pilot.block.edge,
        paddingBottom: t.pilot.block.edge,
        borderRadius: props.size / 4,
        borderCurve: "continuous",
        backgroundColor: props.face,
        boxShadow: side("block", props.edge),
        opacity: seen,
        transform: [{ translateY: y }],
      }}
    >
      {props.children}
    </View>
  );
}
function Head(props: { title: string; says: string; hue: 2 | 3 | 4; children: JSX.Element }) {
  return (
    <View style={{ gap: t.space[24] }}>
      <Badge size={t.space[32] * 2} {...solid(props.hue)}>{props.children}</Badge>
      <Said title={props.title} says={props.says} />
    </View>
  );
}
function Said(props: { title: string; says: string; center?: boolean }) {
  return (
    <View style={{ gap: t.space[8], alignItems: props.center ? "center" : "stretch" }}>
      <Title>{props.title}</Title>
      <Text style={{ ...type().body, color: ink("secondary") }}>{props.says}</Text>
    </View>
  );
}
function Course(props: { id: string; title: string; note: string; onPress: () => void; children: JSX.Element }) {
  return (
    <Tap
      id={props.id}
      label={joined(props.title, props.note)}
      onPress={props.onPress}
      raised="card"
      rest={tint("tile")}
      corner={t.pilot.stage.compactCorner}
      class="flex-row items-center"
      style={{ padding: t.space[12], paddingBottom: t.space[16], paddingRight: t.space[16], gap: t.space[16] }}
    >
      {props.children}
      <View class="flex-1" style={{ gap: t.gap.label }}>
        <Text style={{ ...tool.prompt, fontWeight: t.weight.medium, color: ink("title") }}>{props.title}</Text>
        <Caption>{props.note}</Caption>
      </View>
      <SymbolIcon name="right" size={t.component.icon.inline} />
    </Tap>
  );
}
// How many pages there are, and which one this is.
function Dots(props: { at: number; all: number }) {
  return (
    <View
      class="flex-row"
      accessible
      role="progressbar"
      accessibilityLabel={joined(tr("flow.welcome.progress"), tr("design.progress", { done: props.at + 1, all: props.all }))}
      style={{ gap: t.space[8] }}
    >
      {Array.from({ length: props.all }, (_, i) => (
        <View
          class="flex-1"
          style={{
            height: t.space[8],
            borderRadius: t.radius.small,
            backgroundColor: i <= props.at ? ink("action") : tint("pressed"),
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
        />
      ))}
    </View>
  );
}

export function Welcome(props: { flow: Flow; bring: () => void; busy: boolean }) {
  const step = signal(0);
  const steps: (() => JSX.Element)[] = [
    () => (
      <>
        <View class="items-center" style={{ gap: t.space[24], paddingVertical: t.space[24] }}>
          <Badge size={t.space[48] * 2} face={ink("action")} edge={ink("actionEdge")}>
            <Image src={mark} accessible={false} style={{ width: t.space[48], height: t.space[48], tintColor: ink("onAction") }} />
          </Badge>
          <Said center title={tr("flow.welcome.hello")} says={tr("flow.welcome.helloSays")} />
        </View>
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
        <Head hue={2} title={tr("flow.welcome.scheme")} says={tr("flow.welcome.schemeSays")}>
          <SymbolIcon name="palette" size={t.space[32]} tone={solid(2).ink} />
        </Head>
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
        <Head hue={4} title={tr("flow.welcome.size")} says={tr("flow.welcome.sizeSays")}>
          <Text style={{ ...tool.digit, color: solid(4).ink }}>{tr("flow.welcome.letter")}</Text>
        </Head>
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
        <Head hue={3} title={tr("flow.welcome.course")} says={tr("flow.welcome.courseSays")}>
          <SymbolIcon name="book" size={t.space[32]} tone={solid(3).ink} />
        </Head>
        <View style={{ gap: t.space[12] }}>
          <Course id="begin" title={starter.title} note={tr("flow.welcome.starter")} onPress={props.flow.tryOut}>
            <Cover book={starter} small />
          </Course>
          <Course
            id="import-first"
            title={props.busy ? tr("flow.shelf.busy") : tr("flow.shelf.bring")}
            note={tr("flow.welcome.file")}
            onPress={() => !props.busy && props.bring()}
          >
            <View class="items-center justify-center" style={{ width: t.space[48], height: t.space[32] * 2, borderRadius: t.radius.control, borderCurve: "continuous", backgroundColor: tint("well") }}>
              <SymbolIcon name="add" />
            </View>
          </Course>
        </View>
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
        <Dots at={step()} all={steps.length} />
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
