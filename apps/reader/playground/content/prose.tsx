// The three that are only words: a caption, a worked example, a warning.
import { Image, Scroll, Text, View, colorScheme, signal, windowSize, type ImageAsset, type JSX } from "nsh";
import { Action } from "../../src/ui/design/button";
import { Note, Paragraph } from "../../src/ui/design/type";
import { ink, t, type, scaled } from "../../src/ui/design/theme";
import { Panel } from "../flow/parts";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { Plate } from "./plate";
import { tr } from "../../src/ui/words";

export type Picture = { light: ImageAsset; dark: ImageAsset; width: number; height: number; alt: string };

// Enlarging is offered only where the picture has shrunk too far to read.
export function Figure(props: { id: string; picture: Picture; caption: string }) {
  const width = signal(0);
  const open = signal(false);
  const src = () => (colorScheme() === "dark" ? props.picture.dark : props.picture.light);
  const small = () => width() > 0 && width() < props.picture.width * 0.8;
  const shown = () => Math.min(width() || props.picture.width, props.picture.width);
  const ratio = props.picture.width / props.picture.height;
  return (
    <View testID={props.id} style={{ gap: t.gap.caption }} onLayout={(e) => width.set(e.bounds.size.width)}>
      <Image
        testID={props.id + "-picture"}
        src={src()}
        accessible
        accessibilityLabel={props.picture.alt}
        style={{ width: shown(), height: shown() / ratio, objectFit: "contain", alignSelf: "center" }}
      />
      <View class="flex-row items-center justify-center" style={{ gap: t.gap.action }}>
        <View class="shrink" selectable>
          <Note>{props.caption}</Note>
        </View>
        <If when={small()}>
          <Action id={props.id + "-enlarge"} label={tr("lesson.picture.enlarge")} accessibilityLabel={tr("lesson.picture.enlargeIt")} onPress={() => open.set(true)} />
        </If>
      </View>
      <Panel open={open()} title={tr("lesson.picture.title")} close={() => open.set(false)}>
        <Scroll
          horizontal
          testID={props.id + "-large"}
          maximumZoomScale={2}
          accessibilityLabel={props.picture.alt}
          style={{ height: Math.min(props.picture.height + t.space[32], windowSize().height / 2) }}
        >
          <Image
            src={src()}
            accessible={false}
            style={{ width: props.picture.width, height: props.picture.height, marginHorizontal: t.space[16] }}
          />
        </Scroll>
        <View style={{ padding: t.space[16] }}>
          <Note>{props.caption}</Note>
        </View>
      </Panel>
    </View>
  );
}

/** What stands under a picture says only what it shows. */
export function Captioned(props: { text?: string; aside?: JSX.Element; children: JSX.Element }) {
  return (
    <View style={{ gap: t.gap.caption }}>
      {props.children}
      <If when={!!props.text || !!props.aside}>
        <View class="flex-row items-center justify-center" style={{ gap: t.gap.action }}>
          <View class="shrink" selectable>
            <Note>{props.text ?? ""}</Note>
          </View>
          {props.aside}
        </View>
      </If>
    </View>
  );
}

// Everything lies open inside one frame. Numbers hang in a column of their
// own, so the steps and the result share one edge. Only the result is strong.
export function Example(props: { id: string; question: string; /** Markdown, like the question. */ result: string; steps: readonly JSX.Element[] }) {
  const gutter = () => scaled(t.space[24]);
  const strong = () => ({ ...type().body, fontWeight: t.weight.medium, color: ink("title") });
  return (
    <Plate id={props.id} framed selectable>
      <View style={{ gap: t.gap.intro }}>
        <View style={{ gap: t.gap.label }}>
          <Text style={strong()}>{tr("lesson.example")}</Text>
          <Paragraph prose markdown={props.question} color="title" />
        </View>
        {props.steps.map((step, i) => (
          <View class="flex-row">
            <Text
              style={{ ...type().body, fontVariant: "tabular-nums", width: gutter(), color: ink("secondary") }}
            >
              {i + 1}
            </Text>
            <View class="flex-1" style={{ gap: t.gap.inline }}>
              {step}
            </View>
          </View>
        ))}
        <View class="flex-row" style={{ paddingLeft: gutter() }}>
          <View class="flex-1">
            <Paragraph prose markdown={props.result} color="title" medium />
          </View>
        </View>
      </View>
    </Plate>
  );
}

// One kind of warning only. A page with four kinds of colored boxes warns of nothing.
// Every color already has a job, so a ground and a sign set it apart instead.
export function Pitfall(props: { id: string; markdown: string }) {
  return (
    <Plate id={props.id}>
      <View style={{ gap: t.gap.label }}>
        <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
          <SymbolIcon name="caution" />
          <Text style={{ ...type().body, fontWeight: t.weight.medium, color: ink("title") }}>{tr("lesson.pitfall")}</Text>
        </View>
        <Paragraph prose markdown={props.markdown} />
      </View>
    </Plate>
  );
}
