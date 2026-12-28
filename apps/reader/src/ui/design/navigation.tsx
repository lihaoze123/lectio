import {
  colorScheme,
  windowSize,
  safeArea,
  Image,
  Scroll,
  Text,
  View,
  effect,
  signal,
  inputModality,
  platform,
  type ViewRef,
} from "nsh";
import { Button, Sheet } from "nsh/base";
import mark from "../mark.svg";
import cover from "../cover.svg";
import menu from "./icons/menu.svg";
import { Action } from "./button";
import { SymbolIcon, type SymbolName } from "./symbols";
import { respond } from "./motion";
import { depth, Ground, ink, isSmall, pilot, ring, shellHit, t, tint } from "./theme";

type Entry = { id: string; title: string; book?: string; icon: SymbolName };
type Group = { label: string; items: readonly Entry[] };
type RailProps = {
  lecture: Entry;
  groups: readonly Group[];
  current: string;
  onSelect: (id: string) => void;
  onHide: () => void;
  closeRef?: (ref: ViewRef) => void;
  overlay: boolean;
};
export const shortcut = (key: string) => (platform.os === "macos" ? "⌘" : "Ctrl+") + key;

export function MenuTrigger(props: {
  open: boolean;
  close?: boolean;
  buttonRef?: (ref: ViewRef) => void;
  onPress: () => void;
}) {
  return (
    <Button
      ref={(node) => props.buttonRef?.(node)}
      testID={props.close ? "nav-hide" : "nav-open"}
      accessibilityLabel={props.close ? "关闭目录" : "打开目录"}
      expanded={props.close ? undefined : props.open}
      hasPopup={!props.close}
      onPress={props.onPress}
      class="items-center justify-center"
      style={{
        minWidth: t.hit.touch,
        minHeight: t.hit.touch,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <If
        when={props.close}
        else={
          <Image
            accessible={false}
            src={menu}
            style={{ width: t.component.icon.size, height: t.component.icon.size, tintColor: ink("title") }}
          />
        }
      >
        <SymbolIcon name="close" />
      </If>
    </Button>
  );
}

function Destination(props: {
  item: Entry;
  active: boolean;
  overlay: boolean;
  command: string;
  tight: boolean;
  inHeader: boolean;
  pointed: string;
  point: (id: string) => void;
  onPress: () => void;
  buttonRef: (node: ViewRef) => void;
}) {
  const { item } = props;

  const focus = signal(false);
  const showShortcut = () =>
    !props.overlay &&
    platform.desktop &&
    (props.pointed ? props.pointed === item.id : focus() && inputModality() === "keyboard");
  const selectedFill = () => props.active && !item.book;
  const chosenFill = () => (pilot() ? tint("hover") : ink("selected"));
  return (
    <Button
      ref={props.buttonRef}
      testID={"nav-" + item.id}
      accessibilityLabel={item.book ? item.title + "，" + item.book : item.title}
      selected={props.active}
      onPress={props.onPress}
      onMouseEnter={() => props.point(item.id)}
      onMouseLeave={() => {
        if (props.pointed === item.id) props.point("");
      }}
      onFocusIn={() => focus.set(true)}
      onFocusOut={() => focus.set(false)}
      class="flex-row items-center"
      style={{
        minHeight: props.overlay
          ? t.hit.touch
          : pilot() && !item.book && !isSmall()
            ? t.pilot.nav.height
            : shellHit(t.component.nav.height),
        paddingHorizontal: t.space[12],
        paddingVertical:
          props.inHeader || (pilot() && !item.book)
            ? t.space[4]
            : item.book && !props.tight
              ? t.space[12]
              : t.space[8],
        gap: t.gap.intro,
        borderRadius: t.component.nav.corner,
        borderCurve: "continuous",
        backgroundColor: selectedFill() ? chosenFill() : "transparent",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      focusVisibleStyle={{ boxShadow: ring() }}
      hoverStyle={{ backgroundColor: selectedFill() ? chosenFill() : ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
    >
      <If when={!!item.book} else={<SymbolIcon name={item.icon} active={props.active} />}>
        <Image
          accessible={false}
          src={cover}
          style={{
            width: t.component.nav.coverWidth,
            height: t.component.nav.coverHeight,
            objectFit: "contain",
          }}
        />
      </If>
      <View class="flex-1">
        <Text
          style={{
            ...(item.book || (props.active && !pilot())
              ? t.type.navSelected
              : pilot() && !props.overlay && !isSmall()
                ? t.pilot.type.nav
                : t.type.nav),
            fontWeight:
              pilot() && (props.active || !!item.book)
                ? t.weight.medium
                : item.book || props.active
                  ? t.weight.strong
                  : t.weight.regular,
            color: ink(pilot() ? (props.active ? "title" : "secondary") : props.active ? "onSelected" : "body"),
          }}
        >
          {item.book ?? item.title}
        </Text>
        <If when={!!item.book}>
          <Text style={{ ...t.type.caption, color: ink("secondary") }}>{item.title}</Text>
        </If>
      </View>
      <If when={!!item.book && !props.active && !showShortcut()}>
        <SymbolIcon name="right" size={t.component.icon.inline} />
      </If>
      <If when={showShortcut()}>
        <Text
          accessible={false}
          style={{ ...t.type.caption, color: ink("secondary"), fontVariant: "tabular-nums" }}
        >
          {props.command}
        </Text>
      </If>
    </Button>
  );
}

export function Rail(props: RailProps) {
  const nodes = new Map<string, ViewRef>();
  const pointed = signal("");
  const short = () => windowSize().height < t.window.short;
  const tight = () =>
    props.overlay
      ? windowSize().height < t.window.medium
      : windowSize().height < t.window.short + t.space[48];
  const order = [props.lecture, ...props.groups.flatMap((group) => group.items)];
  // Refs can arrive before the first native layout. Only reveal a mounted
  // list item once the viewport has a height. The short header stays fixed.
  const viewportHeight = signal(0);
  effect(() => {
    if (!viewportHeight() || (short() && props.current === props.lecture.id)) return;
    nodes.get(props.current)?.reveal({ vertical: short() ? "center" : "nearest", animated: false });
  });
  function entry(item: Entry) {
    return (
      <Destination
        item={item}
        tight={tight()}
        inHeader={short() && !!item.book}
        pointed={pointed()}
        point={(id) => pointed.set(id)}
        overlay={props.overlay}
        active={item.id === props.current}
        command={order.indexOf(item) < 7 ? shortcut(String(order.indexOf(item) + 1)) : ""}
        buttonRef={(node) => {
          nodes.set(item.id, node);
        }}
        onPress={() => props.onSelect(item.id)}
      />
    );
  }
  return (
    <Ground.Provider value="sidebar">
      <View testID="design-nav" class="flex-1" style={{ backgroundColor: ink("sidebar"), paddingTop: safeArea().top }}>
        <View
          class="items-center justify-between"
          style={{
            flexDirection: "row-reverse",
            gap: t.gap.intro,
            paddingLeft: short() ? t.space[12] : t.space[24],
            paddingRight: props.overlay ? t.space[12] : t.space[16],
            paddingVertical: short() ? t.space[4] : 0,
            minHeight: props.overlay && tight() ? t.hit.touch : t.component.toolbar.height,
            marginTop: pilot() || (props.overlay && tight()) ? 0 : t.space[8],
          }}
        >
          <If
            when={props.overlay}
            else={
              <Action
                id="nav-hide"
                shell
                label="收起侧栏"
                hint={"收起侧栏  " + shortcut("B")}
                icon="panel"
                expanded
                iconOnly
                onPress={props.onHide}
                buttonRef={(node) => props.closeRef?.(node)}
              />
            }
          >
            <MenuTrigger open close onPress={props.onHide} />
          </If>
          <If
            when={short()}
            else={
              <View testID="nav-brand" class="flex-row items-center" style={{ gap: t.gap.inline }}>
                <Image
                  src={mark}
                  accessible={false}
                  style={{ width: t.space[24], height: t.space[24], tintColor: ink("action") }}
                />
                <Text style={{ ...t.type.compact.heading, ...(pilot() ? { fontWeight: t.weight.strong } : {}), fontFamily: t.font.latin, color: ink("title") }}>
                  Lectio
                </Text>
              </View>
            }
          >
            <View class="flex-1">{entry(props.lecture)}</View>
          </If>
        </View>
        <Scroll
          testID="nav-scroll"
          onLayout={(e) => viewportHeight.set(e.bounds.size.height)}
          class="flex-1"
          contentStyle={{
            gap: short() ? t.gap.inline : tight() ? t.gap.intro : t.gap.block,
            paddingHorizontal: t.space[12],
            paddingTop: short() ? t.space[4] : tight() ? t.space[8] : t.space[12],
            paddingBottom: (short() ? t.space[4] : tight() ? t.space[8] : t.space[32]) + safeArea().bottom,
          }}
        >
          <If when={!short()}>{entry(props.lecture)}</If>
          {props.groups.map((group) => (
            <View style={{ gap: tight() ? 0 : t.gap.label }}>
              <Text
                style={{
                  ...t.type.caption,
                  fontWeight: t.weight.medium,
                  color: ink("secondary"),
                  marginLeft: t.space[12],
                  marginBottom: short() ? 0 : t.space[4],
                }}
              >
                {group.label}
              </Text>
              {group.items.map(entry)}
            </View>
          ))}
        </Scroll>
      </View>
    </Ground.Provider>
  );
}

export function TemporaryRail(props: RailProps & { open: boolean; width: number; afterClose: () => void }) {
  return (
    <Sheet
      open={props.open}
      onClose={props.afterClose}
      side="left"
      accessibilityLabel="样例目录"
      onOpenChange={(e) => {
        if (!e.open) props.onHide();
      }}
      popupStyle={{
        width: props.width,
        backgroundColor: ink("sidebar"),
        boxShadow: pilot() ? depth("float") : t.shadow[colorScheme()].sheet,
      }}
      backdropStyle={{ backgroundColor: pilot() ? tint("scrim") : t.component.nav.scrim }}
    >
      <Rail {...props} />
    </Sheet>
  );
}
