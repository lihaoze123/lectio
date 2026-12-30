// What comes to lie over the page: a bubble at what was pressed, a menu, a panel from
// an edge, a question in the middle. One surface, one way to come and go.
import { Scroll, Text, View, inputModality, linkedSignal, safeArea, windowSize, type JSX } from "nsh";
import { Dialog, Menu as BaseMenu, MenuItem, MenuSeparator, Popover, Sheet } from "nsh/base";
import { Action } from "./button";
import { Check } from "./check";
import { menuMotion, menuSurface } from "./motion";
import { SymbolIcon, type SymbolName } from "./symbols";
import { depth, hit, ink, reduced, t, tint, tool, type } from "./theme";
import { tr } from "../words";

type Origin = "top" | "top left" | "top right";
const card = () => ({
  borderRadius: t.radius.panel,
  borderCurve: "continuous" as const,
  backgroundColor: ink("floating"),
  boxShadow: depth("float"),
});
const scrim = () => ({ backgroundColor: tint("scrim") });

/** More about what was pressed, right below it. */
export function Bubble(props: {
  open: boolean;
  change: (open: boolean) => void;
  /** What it belongs to. It opens and closes it by itself. */
  trigger: JSX.Element;
  width: number;
  maxHeight?: number;
  align?: "start" | "center" | "end";
  origin?: Origin;
  margin?: number;
  padding?: number;
  /** Where the trigger stands. */
  class?: string;
  style?: { alignSelf?: "flex-start" | "flex-end"; marginLeft?: number; marginRight?: number; maxWidth?: number };
  children: JSX.Element;
}) {
  return (
    <Popover
      class={props.class}
      style={props.style}
      open={props.open}
      onOpenChange={(e) => props.change(e.open)}
      placement="bottom"
      align={props.align ?? "start"}
      offset={t.space[4]}
      margin={props.margin ?? t.space[16]}
      popupStyle={{ ...card(), width: props.width, maxHeight: props.maxHeight, padding: props.padding, ...menuSurface(props.origin ?? "top") }}
      {...menuMotion()}
      trigger={props.trigger}
    >
      {props.children}
    </Popover>
  );
}

export type Item = {
  id: string;
  title: string;
  label?: string;
  icon?: SymbolName;
  /** Given for one of several to choose from. Exactly one of them is `on`. */
  on?: boolean;
  run: () => void;
};
/** A few things to do or to choose from. Groups are set apart by a line. */
export function Menu(props: {
  trigger: JSX.Element;
  groups: readonly (readonly Item[])[];
  align?: "start" | "end";
  minWidth?: number;
  /** Where the keyboard goes once it has closed. */
  onOpenChange?: (e: { open: boolean; reason: string }) => void;
  onClose?: () => void;
}) {
  return (
    <BaseMenu
      align={props.align ?? "start"}
      offset={t.space[4]}
      margin={t.space[12]}
      onOpenChange={(e) => props.onOpenChange?.(e)}
      onClose={() => props.onClose?.()}
      popupStyle={{ ...card(), minWidth: props.minWidth, padding: t.space[4], ...menuSurface(props.align === "end" ? "top right" : "top left") }}
      {...menuMotion()}
      trigger={props.trigger}
    >
      {props.groups.map((group, i) => (
        <>
          <If when={i > 0}>
            <MenuSeparator style={{ height: t.optical.step, marginVertical: t.space[4], backgroundColor: tint("divider") }} />
          </If>
          {group.map((item) => (
            <MenuItem
              testID={item.id}
              role={item.on === undefined ? undefined : "menuitemradio"}
              checked={item.on}
              accessibilityLabel={item.label ?? item.title}
              onSelect={item.run}
              class="flex-row items-center"
              style={{
                minHeight: hit(t.component.button.height),
                paddingHorizontal: t.space[12],
                gap: t.gap.intro,
                borderRadius: t.radius.control,
                borderCurve: "continuous",
              }}
              focusStyle={{ backgroundColor: ink("hover") }}
              activeStyle={{ backgroundColor: ink("pressed") }}
            >
              <If when={item.icon}>
                <SymbolIcon name={item.icon!} active={item.on} />
              </If>
              <Text style={{ ...t.type.control, fontWeight: t.weight.regular, fontVariant: "tabular-nums", flexGrow: 1, color: ink("title") }}>{item.title}</Text>
              <If when={item.on !== undefined}>
                <View class="items-center justify-center" style={{ width: t.component.icon.size }}>
                  <If when={item.on}>
                    <SymbolIcon name="check" active size={t.component.icon.inline} />
                  </If>
                </View>
              </If>
            </MenuItem>
          ))}
        </>
      ))}
    </BaseMenu>
  );
}

type Edge = { open: boolean; title: string; close: () => void; onClose?: () => void; children: JSX.Element };
/** From an edge of the window, as high as it is. It brings its own head. */
export function Drawer(props: Edge & { from: "left" | "right"; width: number; ground?: string }) {
  return (
    <Sheet
      open={props.open}
      onClose={() => props.onClose?.()}
      side={props.from}
      autoFocus={inputModality() === "keyboard"}
      accessibilityLabel={props.title}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      backdropStyle={scrim()}
      popupStyle={{ width: props.width, backgroundColor: props.ground ?? ink("floating"), boxShadow: depth("float") }}
    >
      {props.children}
    </Sheet>
  );
}

/** With a title and a way to close it: from the bottom where `low`, else from a side. */
export function Panel(props: Edge & { low: boolean; from?: "left" | "right" }) {
  const limit = () => windowSize().height - safeArea().top - t.space[24];
  const body = (): JSX.Element => (
    <View
      testID="flow-panel"
      class={props.low ? "" : "flex-1"}
      style={{ maxHeight: props.low ? limit() : undefined, paddingTop: props.low ? 0 : safeArea().top, paddingBottom: safeArea().bottom }}
    >
      <View
        class="flex-row items-center justify-between"
        style={{ minHeight: t.component.toolbar.height, paddingVertical: t.space[8], paddingLeft: t.space[24], paddingRight: t.space[8] }}
      >
        <Text role="header" style={{ ...t.type.control, color: ink("title") }}>
          {props.title}
        </Text>
        <Action id="panel-close" shell icon="close" iconOnly label={tr("design.close")} onPress={props.close} />
      </View>
      {props.children}
    </View>
  );
  return (
    <If
      when={props.low}
      else={
        <Drawer open={props.open} title={props.title} close={props.close} from={props.from ?? "right"} width={props.from === "left" ? t.reader.side : t.window.short}>
          {body()}
        </Drawer>
      }
    >
      <Sheet
        open={props.open}
        side="bottom"
        closeOnSwipe
        autoFocus={inputModality() === "keyboard"}
        accessibilityLabel={props.title}
        onOpenChange={(e) => {
          if (!e.open) props.close();
        }}
        backdropStyle={scrim()}
        popupStyle={{
          ...card(),
          borderRadius: undefined,
          borderTopLeftRadius: t.radius.panel,
          borderTopRightRadius: t.radius.panel,
          maxHeight: limit(),
        }}
      >
        {body()}
      </Sheet>
    </If>
  );
}

export type Question = {
  title: string;
  body: string;
  /** What the main button does. Without one there is only something to know. */
  act?: string;
  danger?: boolean;
  /** Something more to do along with it, which cannot be undone, and what is said once it is ticked. */
  also?: { title: string; warning: string };
  run?: (also: boolean) => void;
  /** It goes on by itself. All one can do is stop it. */
  wait?: boolean;
};
/** Stops the reader before something that cannot be undone, or says why it did not work. */
export function Ask(props: { open: boolean; question?: Question; close: () => void }) {
  const said = () => props.question;
  // Empty again each time it opens.
  const also = linkedSignal<boolean>(() => props.open && false);
  const body = () => (also() ? said()?.also?.warning : said()?.body);
  return (
    <Dialog
      testID="ask"
      open={props.open}
      animation={reduced() ? "none" : "fade"}
      role={said()?.act ? "alertdialog" : "dialog"}
      accessibilityLabel={said()?.title}
      accessibilityDescription={body()}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      backdropStyle={scrim()}
      style={{
        ...card(),
        margin: "auto",
        width: Math.min(t.window.short - t.space[48] * 2, windowSize().width - 2 * t.space[24]),
        padding: t.space[24],
        gap: t.space[24],
      }}
    >
      <View style={{ gap: t.space[8] }}>
        <Text role="header" style={{ ...type().heading, color: ink("title") }}>{said()?.title}</Text>
        <Text style={{ ...tool.content, color: ink("body") }}>{body()}</Text>
      </View>
      <If when={!!said()?.also}>
        <View style={{ marginVertical: -t.space[12] }}>
          <Check id="ask-also" label={said()?.also?.title ?? ""} on={also()} change={(on) => also.set(on)} />
        </View>
      </If>
      <View class="flex-row justify-end" style={{ gap: t.gap.action }}>
        <Action id="ask-no" size="large" label={tr(said()?.act || said()?.wait ? "design.cancel" : "design.fine")} onPress={props.close} />
        <If when={!!said()?.act}>
          <Action
            id="ask-yes"
            variant="primary"
            danger={said()?.danger || also()}
            label={said()?.act ?? ""}
            onPress={() => {
              said()?.run?.(also());
              props.close();
            }}
          />
        </If>
      </View>
    </Dialog>
  );
}

/** A small window with something to read and what to do about it. What is long scrolls between the two. */
export function Note(props: { open: boolean; title: string; close: () => void; children: JSX.Element; foot: JSX.Element }) {
  return (
    <Dialog
      testID="note"
      open={props.open}
      animation={reduced() ? "none" : "fade"}
      accessibilityLabel={props.title}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      backdropStyle={scrim()}
      style={{
        ...card(),
        margin: "auto",
        width: Math.min(t.window.short - t.space[48], windowSize().width - 2 * t.space[24]),
        maxHeight: Math.min(t.window.short, windowSize().height - safeArea().top - safeArea().bottom - 2 * t.space[24]),
      }}
    >
      <View class="flex-row items-center justify-between" style={{ paddingTop: t.space[12], paddingLeft: t.space[24], paddingRight: t.space[12] }}>
        <Text role="header" style={{ ...type().heading, color: ink("title") }}>{props.title}</Text>
        <Action id="note-close" shell icon="close" iconOnly label={tr("design.close")} onPress={props.close} />
      </View>
      <Scroll style={{ flexShrink: 1 }}>
        <View style={{ paddingHorizontal: t.space[24], paddingTop: t.space[8], gap: t.space[24] }}>{props.children}</View>
      </Scroll>
      <View style={{ padding: t.space[24], gap: t.space[16] }}>{props.foot}</View>
    </Dialog>
  );
}

/** The whole window for one thing to look at. It brings its own way out. */
export function Full(props: { id: string; open: boolean; label: string; close: () => void; children: JSX.Element }) {
  return (
    <Dialog
      testID={props.id}
      open={props.open}
      animation={reduced() ? "none" : "fade"}
      accessibilityLabel={props.label}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      style={{ margin: 0, width: windowSize().width, height: windowSize().height, paddingTop: safeArea().top, paddingBottom: safeArea().bottom, backgroundColor: ink("canvas") }}
    >
      {props.children}
    </Dialog>
  );
}
