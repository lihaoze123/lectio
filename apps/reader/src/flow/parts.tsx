// What every screen of the flow shares: the column, the top bar, a list row, a panel.
import { Text, View, cleanup, createAnimatedValue, effect, fontScale, keyboardFrame, keymap, safeArea, signal, untracked, windowSize, type JSX } from "nsh";
import { BackHandler } from "nsh/mobile";
import { Segmented } from "../ui/design/segmented";
import { pad } from "../ui/design/row";
import { Panel as Sheet } from "../ui/design/floating";
import { glide, respond, reveal } from "../ui/design/motion";
import { Stage } from "../content/stage";
import { wide, compact, handheld, hit, ink, reduced, roomy, t, tint, tool, type } from "../ui/design/theme";
import { joined, tr } from "../ui/words";

export { wide };
// Where the way around the app lies: a side bar where there is room for one, on a tablet as on
// a desk, and elsewhere a dock under the thumb.
export const nav = (): "side" | "rail" | "dock" => (!wide() ? "dock" : handheld() && slim() ? "rail" : "side");
// On a tablet a reader may take a narrow rail under the thumb instead of the side bar.
export const slim = signal(false);
export const slimmable = () => handheld() && wide();
// As long as the dock of a phone is wide, clear of what stands in the corners above and below.
export const railLength = () => Math.min(t.window.short, windowSize().height - safeArea().top - safeArea().bottom - 2 * (t.component.toolbar.height + t.space[8]));
export const railWidth = t.space[48] * 2;
export const beside = () => ({ side: t.reader.side, rail: railWidth, dock: 0 })[nav()];
// An icon with its word under it, and the bar that holds a row of them.
export const spot = () => Math.max(t.hit.touch, t.component.icon.size + t.space[4] + Math.ceil(fontScale() * t.type.caption.lineHeight));
export const dockHeight = () => spot() + 2 * t.space[4];
// What floats keeps clear of the system's own bar at the bottom.
export const lift = () => Math.max(t.space[16], safeArea().bottom);
// Pages run to the edge of the screen, so their last line needs room to come out from under what floats.
export const tail = (over = 0) => t.pilot.page.end + (over ? over + lift() : safeArea().bottom);
export const inset = () =>
  compact() ? t.reader.compactInset : roomy() ? t.reader.wideInset : t.grid.medium.margin;
// Rows in a panel begin under its title.
export const panelPad = () => t.space[24] - pad();
export const top = () => t.pilot.page.top[compact() ? "compact" : roomy() ? "wide" : "medium"];

// A phone gives what is looked at the whole width of the screen.
export const inner = () => (compact() ? inset() : t.pilot.stage.inset);
export function Bleed(props: { children: JSX.Element }) {
  return (
    <If when={compact()} else={<Stage>{props.children}</Stage>}>
      <View style={{ marginHorizontal: -inset() }}>{props.children}</View>
    </If>
  );
}

// Every page of the flow fits the reading column.
export function Column(props: { children: JSX.Element; top?: number; bottom?: number; id?: string; narrow?: boolean }) {
  return (
    <View
      testID={props.id}
      class="w-full self-center"
      style={{
        // The path is as wide as its bends, not as a paragraph.
        maxWidth: (props.narrow ? t.window.short : t.reader.measure) + 2 * inset(),
        paddingHorizontal: inset(),
        paddingTop: props.top ?? 0,
        paddingBottom: props.bottom ?? 0,
      }}
    >
      {props.children}
    </View>
  );
}

/** Which parts of a long page are there. Those that are seen at once come with the page, the
 *  others one with each frame, so that a long chapter opens as fast as a short one. */
export function inTurn(count: number, seen: (i: number) => boolean) {
  const all = Array.from({ length: count }, (_, i) => signal(untracked(() => seen(i))));
  let frame = 0;
  const next = () => {
    const one = all.find((there) => !untracked(there));
    if (!one) return;
    one.set(true);
    frame = requestAnimationFrame(next);
  };
  // Two frames on: the page itself is to be painted first.
  frame = requestAnimationFrame(() => (frame = requestAnimationFrame(next)));
  cleanup(() => cancelAnimationFrame(frame));
  return (i: number) => all[i]();
}

// On a tablet the buttons lie under what they are about instead of far below it. The room
// kept for it holds most questions with their answers, so the buttons stay where they are.
export const near = () => handheld() && !compact();
// A new page fades in where it stands. Nothing slides under the reader's eyes.
export function Arrive(props: { children: JSX.Element; snug?: boolean }) {
  const opacity = createAnimatedValue(reduced() ? 1 : 0);
  if (!reduced()) void opacity.timing(1, reveal(true));
  return (
    <View class={props.snug ? "" : "flex-1"} style={{ opacity, ...(props.snug ? { flexShrink: 1, minHeight: Math.min(t.window.short, windowSize().height / 2) } : {}) }}>
      {props.children}
    </View>
  );
}

export function Bar(props: {
  line?: boolean;
  title?: string;
  // Where a title without a button before it begins.
  lead?: number;
  left?: JSX.Element;
  right?: JSX.Element;
  children?: JSX.Element;
}) {
  return (
    <View
      testID="flow-bar"
      class="flex-row items-center"
      style={{
        minHeight: t.component.toolbar.height,
        paddingVertical: t.space[8],
        paddingLeft: props.lead ?? t.space[8],
        paddingRight: t.space[8],
        gap: t.gap.inline,
      }}
    >
      {props.left}
      <View class="flex-1 justify-center">
        <If when={!!props.title}>
          <Text style={{ ...t.type.control, color: ink("title"), numberOfLines: 1 }}>{props.title}</Text>
        </If>
        {props.children}
      </View>
      {props.right}
      <View
        accessible={false}
        class="absolute left-0 right-0 bottom-0"
        style={{
          height: t.optical.step,
          pointerEvents: "none",
          backgroundColor: props.line ? tint("divider") : "transparent",
          transitionProperty: "background-color",
          transitionDuration: respond(),
        }}
      />
    </View>
  );
}

// Mounted only while no panel lies over the page. Otherwise one Escape would
// close the panel and leave the page behind it as well.
export function Keys(props: { map: Record<string, () => void> }) {
  keymap.bind(props.map, { when: "notEditing" });
  // The system's back does what the button at the top left does.
  BackHandler.on("press", () => {
    props.map.escape?.();
    return !!props.map.escape;
  });
  return <></>;
}

// Inside the column, the glyph and not its hit area starts on the line of the text, as far as the edge allows.
export function Flush(props: { children: JSX.Element }) {
  return <View style={{ marginLeft: -t.space[16], marginRight: -t.space[8] }}>{props.children}</View>;
}

export function Title(props: { children: JSX.Element }) {
  return (
    <Text role="header" style={{ ...type().title, color: ink("title") }}>
      {props.children}
    </Text>
  );
}
export function Caption(props: { children: JSX.Element }) {
  return <Text style={{ ...t.type.nav, color: ink("secondary") }}>{props.children}</Text>;
}

// One thing to set, its name on the left and all it can be on the right.
export function Choices(props: { id: string; label: string; items: string[]; index: number; select: (i: number) => void }) {
  return (
    <View class="flex-row items-center justify-between flex-wrap" style={{ gap: t.gap.inline }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
      <Segmented id={props.id} label={props.label} labels={props.items} value={props.index} choose={props.select} />
    </View>
  );
}

// From the bottom on a phone, from the side where there is room.
export function Panel(props: { open: boolean; title: string; side?: "left"; close: () => void; children: JSX.Element }) {
  return (
    <Sheet open={props.open} title={props.title} low={!wide() && !(props.side && !compact())} from={props.side} close={props.close}>
      {props.children}
    </Sheet>
  );
}

// The one button that moves the reader on never leaves this place.
export function Foot(props: { children: JSX.Element }) {
  return (
    // It rides on the keyboard while something is typed.
    <Column top={t.space[12]} bottom={Math.max(lift(), keyboardFrame().height + t.space[8])} id="foot">
      <View class="flex-row items-center justify-end" style={{ gap: t.gap.action }}>
        {props.children}
      </View>
    </Column>
  );
}
// The way out sits at the start of the row, its words on the line of the text. Its button is `snug`.
export function Side(props: { children: JSX.Element }) {
  return (
    <View class={compact() ? "" : "flex-1 items-start"} style={{ marginLeft: compact() ? -t.space[8] : -t.component.primary.padX }}>
      {props.children}
    </View>
  );
}
// On a phone the main button takes the width that is left.
export function Main(props: { children: JSX.Element }) {
  return (
    <View class={compact() ? "flex-1" : ""} style={{ minWidth: t.space[48] * 3, alignItems: "stretch" }}>
      {props.children}
    </View>
  );
}

export function Progress(props: { filled: number; total: number; label: string; count?: string }) {
  const width = signal(0);
  const x = createAnimatedValue(0);
  let shown = 0;
  effect(() => {
    const to = -width() * (1 - props.filled / props.total);
    // A resize goes straight to place. Only an answer moves the bar.
    if (shown !== width()) x.set(to);
    else void glide(x, to);
    shown = width();
  });
  return (
    <View class="flex-row items-center" style={{ gap: t.gap.intro }}>
      <View
        class="flex-1"
        accessible
        role="progressbar"
        onLayout={(e) => width.set(e.bounds.size.width)}
        accessibilityLabel={joined(props.label, tr("design.progress", { done: props.filled, all: props.total }))}
        style={{
          height: t.space[8],
          borderRadius: t.radius.small,
          borderCurve: "continuous",
          backgroundColor: tint("well"),
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: "100%",
            transform: [{ translateX: x }],
            borderRadius: t.radius.small,
            borderCurve: "continuous",
            backgroundColor: ink("action"),
          }}
        />
      </View>
      <If when={!!props.count}>
        <Text style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>{props.count}</Text>
      </If>
    </View>
  );
}
