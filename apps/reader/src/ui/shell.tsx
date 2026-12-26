import {
  Image,
  Scroll,
  Text,
  View,
  reduceMotion,
  signal,
  token,
  setColorScheme,
  windowSize,
  type ViewRef,
  type JSX,
} from "nsh";
import { Button, Radio, RadioGroup, Sheet } from "nsh/base";
import { compact, layout, material, motion, space, type as fonts, type Scale } from "./theme";
import { Icon, type Glyph } from "./icons";
import { Action } from "./controls";
import mark from "./mark.svg";
import cover from "./cover.svg";

const toc = [
  { id: "top", name: "页框越多，缺页越少吗？" },
  { id: "demo", name: "FIFO 推演" },
  { id: "four", name: "第四个页框的影响" },
  { id: "compare", name: "对比 FIFO 与 LRU" },
  { id: "belady", name: "Belady 异常" },
  { id: "quiz", name: "课后自测" },
] as const;
export type Section = (typeof toc)[number]["id"];
type Side = "left" | "right";
const sizes = [
  { value: -1, title: "较小" },
  { value: 0, title: "标准" },
  { value: 1, title: "较大" },
] as const;
const appearances = [
  { value: "system", title: "跟随系统", icon: "monitor" },
  { value: "light", title: "浅色", icon: "sun" },
  { value: "dark", title: "深色", icon: "moon" },
] as const;
type Appearance = (typeof appearances)[number]["value"];

export function readerSettings() {
  const scale = signal<Scale>(0);
  const appearance = signal<Appearance>("system");
  function change(value: Appearance) {
    setColorScheme(value);
    appearance.set(value);
  }
  return { scale, appearance, change };
}

function Preference<T extends string | number>(props: {
  id: string;
  label: string;
  selected: T;
  choices: readonly { value: T; title: string; icon?: Glyph }[];
  change: (value: T) => void;
}) {
  return (
    <View class="gap-2">
      <Text class="text-muted-foreground px-3 font-medium" style={{ fontSize: fonts.small }}>
        {props.label}
      </Text>
      <RadioGroup accessibilityLabel={props.label} axis="vertical" class="gap-1">
        {props.choices.map((choice) => (
          <Radio
            testID={props.id + "-" + choice.value}
            accessibilityLabel={choice.title}
            checked={choice.value === props.selected}
            onChange={(e) => {
              if (e.checked) props.change(choice.value);
            }}
            class="flex-row items-center gap-3 px-3 rounded-lg border-2 border-transparent focus-visible:border-ring hover:bg-muted active:bg-border transition"
            style={{
              minHeight: compact() ? 48 : 40,
              transitionDuration: reduceMotion() ? 0 : motion.fast,
            }}
          >
            <If when={choice.icon}>
              <Icon name={choice.icon!} size={18} ink="muted-foreground" />
            </If>
            <Text
              class="flex-1 text-foreground"
              style={{
                fontSize: typeof choice.value === "number" ? fonts.body(0) + choice.value * 2 - 1 : fonts.ui,
                fontWeight: choice.value === props.selected ? "600" : "400",
              }}
            >
              {choice.title}
            </Text>
            <If when={choice.value === props.selected}>
              <Icon name="check" size={18} ink="primary" />
            </If>
          </Radio>
        ))}
      </RadioGroup>
    </View>
  );
}

function Outline(props: { current: Section; go: (name: Section) => void }) {
  return (
    <View testID="outline">
      <View class="flex-row items-center gap-3 mx-3">
        <Image src={cover} accessible={false} style={{ width: 44, height: 56 }} />
        <View class="gap-1">
          <Text class="font-bold text-foreground" style={{ fontSize: fonts.label }}>
            虚拟内存
          </Text>
          <Text class="text-muted-foreground" style={{ fontSize: fonts.small }}>
            操作系统
          </Text>
        </View>
      </View>
      <View class="mx-3 mt-6 mb-6 border-t border-sidebar-border" />
      <Text class="text-muted-foreground mx-3" style={{ fontSize: fonts.small }}>
        第 3 节
      </Text>
      <Text class="text-foreground font-semibold mx-3 mt-1 mb-3" style={{ fontSize: fonts.label }}>
        页面置换算法
      </Text>
      <View class="gap-1">
        {toc.map((item) => (
          <Button
            testID={item.id}
            selected={props.current === item.id}
            accessibilityLabel={item.name}
            onPress={() => props.go(item.id)}
            class="flex-row gap-3 items-center rounded-lg px-3 border-2 border-transparent focus-visible:border-ring hover:bg-muted active:bg-border selected:bg-sidebar-accent transition-colors"
            style={{
              minHeight: compact() ? 48 : 40,
              transitionDuration: reduceMotion() ? 0 : motion.fast,
            }}
          >
            <View
              class="rounded-full"
              style={{
                width: 3,
                height: 16,
                backgroundColor: props.current === item.id ? token("primary") : "transparent",
              }}
            />
            <Text
              style={{
                fontSize: fonts.ui,
                fontWeight: props.current === item.id ? "600" : "400",
                color: token(props.current === item.id ? "accent-foreground" : "sidebar-foreground"),
              }}
            >
              {item.name}
            </Text>
          </Button>
        ))}
      </View>
    </View>
  );
}

function Brand() {
  return (
    <View class="flex-row items-center gap-2">
      <Image src={mark} accessible={false} style={{ width: 28, height: 28, tintColor: token("primary") }} />
      <Text
        class="text-foreground"
        style={{ fontSize: fonts.brand, fontFamily: fonts.latin, letterSpacing: -0.8, fontWeight: "700" }}
      >
        Lectio
      </Text>
    </View>
  );
}

export function ReaderShell(props: {
  current: Section;
  go: (section: Section) => void;
  settings: ReturnType<typeof readerSettings>;
  children: JSX.Element;
}) {
  // Ordered by recency. A width change never mounts a duplicate reading surface.
  const opened = signal<Side[]>([]);
  const current = () => opened().at(-1);
  const visible = (side: Side) => (layout.both() ? opened().includes(side) : current() === side);

  let pending: Section | undefined;
  const closers: Partial<Record<Side, ViewRef>> = {};
  const triggers: Partial<Record<Side, ViewRef>> = {};
  function close(side: Side) {
    // A sheet can be dismissed before the first layout event after a resize.
    // Closing the only visible panel must not reveal a stale, hidden sibling.
    if (!layout.both() && current() === side) opened.set([]);
    else opened.update((s) => s.filter((p) => p !== side));
    if (layout.dock()) triggers[side]?.focus();
  }
  function toggle(side: Side) {
    if (visible(side)) close(side);
    else {
      // Open a sheet from its own trigger so focus restoration cannot
      // scroll a previously focused experiment back into view.
      if (!layout.dock()) triggers[side]?.focus();
      opened.set(layout.both() ? [...opened(), side] : [side]);
      if (layout.dock())
        requestAnimationFrame(() => {
          if (visible(side)) closers[side]?.focus();
        });
    }
  }
  const heading = (side: Side) => (side === "left" ? "讲义目录" : "阅读设置");
  function contents(side: Side) {
    return (
      <View class="flex-1 bg-sidebar">
        <View class="flex-row items-center justify-between pl-6 pr-3 py-3">
          <Text class="text-foreground font-semibold" style={{ fontSize: fonts.ui }}>
            {heading(side)}
          </Text>
          <Action
            buttonRef={(v) => {
              closers[side] = v;
            }}
            id={"close-" + side}
            icon="close"
            label={"关闭" + heading(side)}
            action={() => close(side)}
          />
        </View>
        <Scroll class="flex-1" contentClass="px-3 pt-2 pb-8">
          {side === "left" ? (
            <Outline
              current={props.current}
              go={(id) => {
                if (layout.dock()) props.go(id);
                else {
                  pending = id;
                  close(side);
                }
              }}
            />
          ) : (
            <View class="gap-6" testID="preferences">
              <Preference<Scale>
                id="size"
                label="正文字号"
                selected={props.settings.scale()}
                choices={sizes}
                change={props.settings.scale.set}
              />
              <Preference<Appearance>
                id="scheme"
                label="外观"
                selected={props.settings.appearance()}
                choices={appearances}
                change={props.settings.change}
              />
            </View>
          )}
        </Scroll>
      </View>
    );
  }
  function pane(side: Side) {
    return (
      <If
        when={layout.dock()}
        else={
          <Sheet
            open={visible(side)}
            side={side}
            onClose={() => {
              if (side === "left" && pending) {
                const section = pending;
                pending = undefined;
                requestAnimationFrame(() => props.go(section));
              }
            }}
            onOpenChange={(e) => {
              if (!e.open) close(side);
            }}
            accessibilityLabel={heading(side)}
            popupStyle={{ width: Math.min(layout.pane, windowSize().width - 32) }}
            backdropStyle={{ backgroundColor: material.shade }}
            popupClass="bg-sidebar"
          >
            {contents(side)}
          </Sheet>
        }
      >
        <If when={visible(side)}>
          <View
            class="border-sidebar-border"
            style={{
              width: layout.pane,
              borderRightWidth: side === "left" ? 1 : 0,
              borderLeftWidth: side === "right" ? 1 : 0,
            }}
          >
            {contents(side)}
          </View>
        </If>
      </If>
    );
  }

  return (
    <View
      testID="reader"
      class="flex-1 bg-background"
      onLayout={() => {
        if (!layout.both() && opened().length > 1) opened.set(opened().slice(-1));
      }}
      onKeyDown={(e) => {
        const panel = current();
        if (e.key === "Escape" && panel && layout.dock()) close(panel);
      }}
    >
      <View
        testID="bar"
        class="flex-row items-center border-b border-sidebar-border bg-background"
        style={{
          height: compact() ? 56 : 60,
          paddingHorizontal: space(compact() ? 2 : 6),
        }}
      >
        <View class="flex-row items-center gap-4" style={{ flex: compact() ? undefined : 1 }}>
          <If when={windowSize().width >= 720}>
            <Brand />
            <View class="w-px h-5 bg-border" />
          </If>
          <Action
            id="outline-toggle"
            label={heading("left")}
            icon="panel"
            text={windowSize().width >= 860 ? "目录" : undefined}
            action={() => toggle("left")}
            buttonRef={(v) => {
              triggers.left = v;
            }}
            expanded={visible("left")}
            popup={!layout.dock()}
          />
        </View>
        <View
          class="flex-row items-center gap-2"
          style={{
            flexGrow: compact() ? 1 : 0,
            justifyContent: compact() ? "flex-start" : "center",
            paddingHorizontal: space(compact() ? 2 : 0),
          }}
        >
          <If when={!compact()}>
            <Text class="text-muted-foreground text-sm">操作系统</Text>
            <Icon name="right" size={14} ink="muted-foreground" />
          </If>
          <Text class="text-foreground font-semibold text-sm">虚拟内存</Text>
        </View>
        <View
          class="flex-row items-center justify-end"
          style={{ flex: compact() ? undefined : 1, gap: space(compact() ? 0 : 3) }}
        >
          <Action
            id="settings-toggle"
            label={heading("right")}
            icon="type"
            action={() => toggle("right")}
            buttonRef={(v) => {
              triggers.right = v;
            }}
            expanded={visible("right")}
            popup={!layout.dock()}
          />
          <If when={!compact()}>
            <View class="w-px h-5 bg-border" />
          </If>
          <Action
            id="jump-quiz"
            icon="quiz"
            text={compact() ? undefined : "课后自测"}
            label="前往课后自测"
            action={() => props.go("quiz")}
          />
        </View>
      </View>
      <View class="flex-1 flex-row">
        {pane("left")}
        {props.children}
        {pane("right")}
      </View>
    </View>
  );
}
