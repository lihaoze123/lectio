import {
  Scroll,
  Storage,
  keymap,
  inputModality,
  effect,
  Text,
  View,
  signal,
  windowSize,
  safeArea,
  type ScrollRef,
  type ViewRef,
} from "nsh";
import { compact, ink, isSmall, narrowPreview, roomy, shellHit, t, tint } from "../src/ui/design/theme";
import { Rail, TemporaryRail, MenuTrigger, shortcut } from "../src/ui/design/navigation";
import { respond } from "../src/ui/design/motion";
import { PreviewTools } from "../src/ui/design/toolbar";
import { Action } from "../src/ui/design/button";
import { Lesson } from "./lesson";
import { Foundations } from "./foundations";
import { Controls } from "./controls";
import { Interactions } from "./interactions";
import { Primitive, primitives } from "./primitives";
import { Skeleton } from "./skeleton";
import { Room } from "./stage";
import { Content } from "./content";
import { Allotment, Charted, Demand, Drawn, Linked, Moves, Moving, Own, Paging, Pictured, Ready, Whole } from "./compose";
import { LearningFlow } from "./flow";

const lecture = { id: "lesson", title: "交互讲义", book: "虚拟内存", icon: "book" } as const;
const groups = [
  {
    label: "样式示例",
    items: [
      { id: "type", title: "字体排版", icon: "type" },
      { id: "colors", title: "色彩", icon: "palette" },
      { id: "space", title: "间距与圆角", icon: "shape" },
      { id: "icons", title: "图标", icon: "tiles" },
    ],
  },
  {
    label: "组件示例",
    items: [
      { id: "actions", title: "按钮", icon: "cursor" },
      { id: "choice", title: "选择与反馈", icon: "quiz" },
      { id: "skeleton", title: "页面骨架", icon: "panel" },
      { id: "motion", title: "动效", icon: "motion" },
      { id: "controls", title: "控件", icon: "tiles" },
    ],
  },
  { label: "内容示例", items: [{ id: "content", title: "讲义内容", icon: "book" }] },
  {
    label: "内容与行为",
    items: [
      { id: "ready", title: "直接用", icon: "marker" },
      { id: "linked", title: "自由组合", icon: "match" },
      { id: "drawn", title: "作者画的图", icon: "path" },
      { id: "moving", title: "会动的图", icon: "motion" },
      { id: "charted", title: "数据图", icon: "sort" },
      { id: "pictured", title: "图片", icon: "shape" },
      { id: "moves", title: "动手的题", icon: "cursor" },
      { id: "own", title: "自己写教具", icon: "assemble" },
    ],
  },
  { label: "完整讲义", items: [{ id: "paging", title: "分页", icon: "book" }, { id: "demand", title: "请求分页", icon: "book" }, { id: "whole", title: "3.4 页面置换", icon: "book" }, { id: "allotment", title: "页框分配与抖动", icon: "book" }] },
  { label: "完整流程", items: [{ id: "flow", title: "从地图学到结果", icon: "path" }] },
  { label: "交互原语", items: primitives },
] as const;
const entries = [lecture, ...groups.flatMap((group) => [...group.items])];

export function Playground() {
  // The flow is an app of its own size. It takes the whole window until the reader leaves it.
  const flowing = signal(false);
  return (
    <If when={flowing()} else={<Samples openFlow={() => flowing.set(true)} />}>
      <LearningFlow exit={() => flowing.set(false)} />
    </If>
  );
}

function Samples(props: { openFlow: () => void }) {
  const active = signal("lesson");
  const expanded = signal(true);
  const overlay = signal(false);
  const toolsFocused = signal(false);
  const wide = () => roomy() && windowSize().height >= t.window.short;
  // Resize events may be coalesced before the next layout callback.
  // A docked window must discard its temporary narrow-window drawer.
  effect(()=>{if(wide() && overlay()) overlay.set(false);});
  const dock = () => wide() && expanded();
  const location = () =>
    active() === lecture.id ? lecture.book : entries.find((item) => item.id === active())?.title;
  const key = "lectio.playground.sidebar";
  let changed = false;
  let openButton: ViewRef | undefined;
  let restoreToggle = false;
  let scroll!: ScrollRef;
  const scrolled = signal(false);
  const room = () => (narrowPreview() && !isSmall() ? 390 : windowSize().width - (dock() ? t.reader.side : 0));
  void Storage.getItem(key)
    .then((value) => {
      if (!changed && value === "collapsed") expanded.set(false);
    })
    .catch(() => {});
  // A keyboard ring can outlive a pointer press elsewhere on GTK.
  let restored: ViewRef | undefined;
  effect(() => {
    if (inputModality() === "pointer") {
      openButton?.blur();
      restored?.blur();
      restored = undefined;
    }
  });

  function focusTrigger() {
    if (overlay() || wide() || inputModality() !== "keyboard") return;
    openButton?.focus();
  }

  // The opposite control does not exist until the dock has changed.
  // Hand focus to its new native node, never to a detached previous ref.
  function desktopToggle(node: ViewRef) {
    if (!restoreToggle) return;
    restoreToggle = false;
    restored = node;
    node.focus();
  }

  function rail(open: boolean, shortcut = false) {
    if (!wide()) {
      overlay.set(open);
      return;
    }
    changed = true;
    restoreToggle = shortcut || inputModality() === "keyboard";
    expanded.set(open);
    void Storage.setItem(key, open ? "expanded" : "collapsed").catch(() => {});
  }
  function select(id: string) {
    if (id === "flow") return props.openFlow();
    if (id !== active()) {
      active.set(id);
      scrolled.set(false);
      scroll.scrollTo({ y: 0, animated: false });
    }
    if (overlay()) rail(false);
  }
  keymap.bind("mod+b", () => rail(!(dock() || overlay()), true));
  // Digits stop at the original seven pages. A half-numbered group reads as a bug.
  entries.slice(0, 7).forEach((entry, index) => {
    keymap.bind("mod+" + (index + 1), () => select(entry.id));
  });
  const inset = () =>
    compact()
      ? t.reader.compactInset
      : roomy()
        ? t.reader.wideInset
        : t.grid.medium.margin;
  const top = () => t.pilot.page.top[compact() ? "compact" : roomy() ? "wide" : "medium"];
  return (
    <View
      testID="playground"
      class="flex-1 flex-row"
      style={{ backgroundColor: ink("canvas"), paddingLeft: safeArea().left, paddingRight: safeArea().right }}
    >
      <If when={dock()}>
        <View style={{ width: t.reader.side }}>
          <Rail
            lecture={lecture}
            groups={groups}
            current={active()}
            onSelect={select}
            onHide={() => rail(false)}
            closeRef={desktopToggle}
            overlay={false}
          />
        </View>
      </If>
      <View class="flex-1" style={{ paddingTop: safeArea().top }}>
        <View
          testID="design-toolbar"
          class="flex-row items-center justify-between"
          style={{
            minHeight: t.component.toolbar.height,
            paddingVertical: isSmall() ? t.space[8] : 0,
            gap: t.gap.action,
            paddingLeft: !wide() ? t.space[8] : dock() ? t.reader.wideInset : t.space[16],
            paddingRight: isSmall() ? t.space[8] : t.space[24],
          }}
        >
          <View class="flex-row items-center flex-1" style={{ gap: t.gap.inline }}>
            <If when={!wide()}>
              <MenuTrigger
                open={overlay()}
                buttonRef={(node) => {
                  openButton = node;
                }}
                onPress={() => rail(true)}
              />
            </If>
            <If when={wide() && !dock()}>
              <Action
                id="nav-open"
                shell
                icon="panelOpen"
                label="展开侧栏"
                hint={"展开侧栏  " + shortcut("B")}
                iconOnly
                expanded={false}
                buttonRef={desktopToggle}
                onPress={() => rail(true)}
              />
            </If>
            <If when={!dock()}>
              <Text
                testID="design-location"
                style={{
                  ...t.type.control,
                  color: ink("body"),
                  numberOfLines: 1,
                  flexShrink: 1,
                }}
              >
                {location()}
              </Text>
            </If>
          </View>
          <View onFocusIn={() => toolsFocused.set(true)} onFocusOut={() => toolsFocused.set(false)}>
            <PreviewTools />
          </View>
          <View
            testID="toolbar-line"
            accessible={false}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 1,
              pointerEvents: "none",
              backgroundColor: scrolled() ? tint("divider") : "transparent",
              transitionProperty: "background-color",
              transitionDuration: respond(),
            }}
          />
        </View>
        <Scroll
          testID="specimen-scroll"
          onScroll={(e) => scrolled.set(e.offset.y > 0)}
          class="flex-1"
          ref={(node) => {
            scroll = node;
          }}
          style={{ backgroundColor: narrowPreview() && !isSmall() ? ink("sidebar") : ink("canvas") }}
        >
          <View
            testID="specimen"
            class="w-full self-center"
            style={{
              backgroundColor: ink("canvas"),
              maxWidth: compact() && !isSmall() ? 390 : t.reader.measure + 2 * inset(),
              minHeight: windowSize().height - safeArea().top - Math.max(t.component.toolbar.height, shellHit(t.component.button.height) + t.gap.action),
              paddingHorizontal: inset(),
              paddingTop: top(),
              paddingBottom: t.pilot.page.end + safeArea().bottom,
            }}
          >
            <Room.Provider value={room}>
            <If when={active() === "lesson"}>
              <Lesson menuOpen={overlay()} />
            </If>
            <If when={groups[0].items.some((item) => item.id === active())}>
              <Foundations page={active()} />
            </If>
            <If when={active() === "controls"}>
              <Controls />
            </If>
            <If when={["actions", "motion", "choice"].includes(active())}>
              <Interactions page={active()} shortcuts={!overlay() && !toolsFocused()} />
            </If>
            <If when={primitives.some((item) => item.id === active())}>
              <Primitive page={active()} />
            </If>
            <If when={active() === "skeleton"}>
              <Skeleton />
            </If>
            <If when={active() === "content"}>
              <Content />
            </If>
            <If when={active() === "ready"}>
              <Ready />
            </If>
            <If when={active() === "linked"}>
              <Linked />
            </If>
            <If when={active() === "moving"}>
              <Moving />
            </If>
            <If when={active() === "charted"}>
              <Charted />
            </If>
            <If when={active() === "pictured"}>
              <Pictured />
            </If>
            <If when={active() === "moves"}>
              <Moves />
            </If>
            <If when={active() === "drawn"}>
              <Drawn />
            </If>
            <If when={active() === "paging"}>
              <Paging />
            </If>
            <If when={active() === "demand"}>
              <Demand />
            </If>
            <If when={active() === "whole"}>
              <Whole />
            </If>
            <If when={active() === "allotment"}>
              <Allotment />
            </If>
            <If when={active() === "own"}>
              <Own />
            </If>
            </Room.Provider>
          </View>
        </Scroll>
      </View>
      <If when={!wide()}>
        <TemporaryRail
          lecture={lecture}
          groups={groups}
          current={active()}
          onSelect={select}
          open={overlay()}
          afterClose={focusTrigger}
          overlay
          width={Math.min(t.reader.side, windowSize().width - t.space[32])}
          onHide={() => rail(false)}
        />
      </If>
    </View>
  );
}
