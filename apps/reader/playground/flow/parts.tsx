// What every screen of the flow shares: the column, the top bar, a list row, a panel.
import { Text, View, createAnimatedValue, effect, fontScale, inputModality, keyboardFrame, keymap, safeArea, signal, windowSize, type JSX, type ViewRef } from "nsh";
import { Button, Sheet } from "nsh/base";
import { BackHandler } from "nsh/mobile";
import { Action } from "../../src/ui/design/button";
import { glide, press, pressing, respond, reveal } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { Stage } from "../stage";
import { compact, depth, handheld, hit, ink, reduced, ring, roomy, t, tint, tool, type } from "../../src/ui/design/theme";

export const wide = () => roomy() && windowSize().height >= t.window.short;
// Where the way around the app lies: a side bar for a pointer, a dock under the thumb,
// and on a tablet held wide a narrow rail at its left edge.
export const nav = (): "side" | "rail" | "dock" => {
  const { width, height } = windowSize();
  if (!handheld()) return wide() ? "side" : "dock";
  return width > height && width >= t.window.expanded && height >= t.window.short ? "rail" : "dock";
};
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
// Whatever can light up keeps 8 from the edge of the window and from what it lies in.
export const pad = () => (compact() ? t.space[8] : t.space[12]);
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

export function Row(props: {
  id: string;
  title: string;
  hint?: string;
  right?: string;
  icon?: SymbolName;
  selected?: boolean;
  trailing?: boolean;
  // Drawn under the title, and what a reader who cannot see it hears instead.
  below?: JSX.Element;
  spoken?: string;
  // Set on a row that opens what lies under it.
  expanded?: boolean;
  dense?: boolean;
  tone?: "error";
  buttonRef?: (node: ViewRef) => void;
  onPress: () => void;
}) {
  const tap = pressing();
  return (
    <Button
      ref={(node) => props.buttonRef?.(node)}
      testID={props.id}
      selected={props.selected}
      expanded={props.expanded}
      accessibilityLabel={[props.title, props.hint, props.spoken, props.right].filter(Boolean).join("，")}
      {...tap.on}
      onPress={props.onPress}
      class="flex-row items-center"
      style={{
        minHeight: hit(props.dense ? t.component.nav.height : t.hit.touch),
        paddingHorizontal: pad(),
        paddingVertical: props.dense ? t.space[4] : t.space[12],
        gap: t.gap.intro,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        backgroundColor: tap.down() ? ink("pressed") : props.selected ? tint("hover") : "transparent",
        transitionProperty: "background-color",
        transitionDuration: press(tap.down()),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <If when={!!props.icon}>
        <SymbolIcon name={props.icon!} active={props.selected} />
      </If>
      <View class="flex-1" style={{ gap: t.gap.label }}>
        <View class="flex-row items-center" style={{ gap: t.gap.intro }}>
          <Text
            style={{
              ...(props.dense ? (compact() ? t.type.control : t.type.nav) : tool.content),
              fontWeight: t.weight.regular,
              color: ink(props.tone ?? (props.selected || !props.dense ? "title" : "body")),
              flex: 1,
            }}
          >
            {props.title}
          </Text>
          {/* What is drawn below keeps its width, whatever is said beside the title. */}
          <If when={!!props.below && !!props.right}>
            <Text style={{ ...t.type.nav, color: ink("secondary") }}>{props.right}</Text>
          </If>
        </View>
        <If when={!!props.hint}>
          <Text style={{ ...t.type.nav, color: ink("secondary") }}>{props.hint}</Text>
        </If>
        {props.below}
      </View>
      <If when={!!props.right && !props.below}>
        <Text style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>{props.right}</Text>
      </If>
      <If when={props.trailing}>
        <SymbolIcon name="right" size={t.component.icon.inline} />
      </If>
      <If when={props.expanded !== undefined}>
        <SymbolIcon name={props.expanded ? "down" : "right"} size={t.component.icon.inline} />
      </If>
    </Button>
  );
}
// A lone picture to press, its hit area around it.
export function Glyph(props: { id: string; name: SymbolName; label: string; popup?: boolean; onPress: () => void }) {
  const tap = pressing();
  return (
    <Button
      testID={props.id}
      hasPopup={props.popup}
      accessibilityLabel={props.label}
      {...tap.on}
      onPress={props.onPress}
      class="items-center justify-center"
      style={{
        width: hit(t.component.button.height),
        height: hit(t.component.button.height),
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        backgroundColor: tap.down() ? ink("pressed") : "transparent",
        transitionProperty: "background-color",
        transitionDuration: press(tap.down()),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <SymbolIcon name={props.name} />
    </Button>
  );
}
// Text in a row starts on the same line as the text above it. A slit keeps two washes apart,
// too narrow to loosen the list.
export function Rows(props: { children: JSX.Element }) {
  return <View style={{ marginHorizontal: -pad(), gap: t.space[4] }}>{props.children}</View>;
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

// From the bottom on a phone, from the side where there is room.
export function Panel(props: {
  open: boolean;
  title: string;
  side?: "left";
  close: () => void;
  children: JSX.Element;
}) {
  const low = () => !wide() && !(props.side && !compact());
  const limit = () => windowSize().height - safeArea().top - t.space[24];
  return (
    <Sheet
      open={props.open}
      side={low() ? "bottom" : (props.side ?? "right")}
      closeOnSwipe={low()}
      autoFocus={inputModality() === "keyboard"}
      accessibilityLabel={props.title}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      backdropStyle={{ backgroundColor: tint("scrim") }}
      popupStyle={{
        backgroundColor: ink("floating"),
        boxShadow: depth("float"),
        ...(low()
          ? {
              maxHeight: limit(),
              borderTopLeftRadius: t.radius.panel,
              borderTopRightRadius: t.radius.panel,
              borderCurve: "continuous" as const,
            }
          : { width: props.side ? t.reader.side : t.window.short }),
      }}
    >
      <View
        testID="flow-panel"
        class={low() ? "" : "flex-1"}
        style={{ maxHeight: low() ? limit() : undefined, paddingTop: low() ? 0 : safeArea().top, paddingBottom: safeArea().bottom }}
      >
        <View
          class="flex-row items-center justify-between"
          style={{ minHeight: t.component.toolbar.height, paddingVertical: t.space[8], paddingLeft: t.space[24], paddingRight: t.space[8] }}
        >
          <Text role="header" style={{ ...t.type.control, color: ink("title") }}>
            {props.title}
          </Text>
          <Action id="panel-close" shell icon="close" iconOnly label="关闭" onPress={props.close} />
        </View>
        {props.children}
      </View>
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
    else glide(x, to);
    shown = width();
  });
  return (
    <View class="flex-row items-center" style={{ gap: t.gap.intro }}>
      <View
        class="flex-1"
        accessible
        role="progressbar"
        onLayout={(e) => width.set(e.bounds.size.width)}
        accessibilityLabel={props.label + "，" + props.filled + " / " + props.total}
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
