import { LocalPath } from "../desktop/location";
import {
  View,
  Clipboard,
  Scroll,
  Text,
  signal,
  keymap,
  effect,
  setColorScheme,
  setFontScale,
  windowSize,
  keyboardFrame,
  colorScheme,
  safeArea,
  type JSX,
  type ScrollRef,
  type ViewRef,
  inputModality,
  untracked,
} from "nsh";
import { Button, Sheet } from "nsh/base";
import { Action } from "../ui/design/button";
import { Brand, Label, Lead, Line, Lines, inset, motion, wide } from "../ui/design/library";
import { Heading, Note } from "../ui/design/type";
import { ink, quietMotion, ring, t } from "../ui/design/theme";
import { SymbolIcon } from "../ui/design/symbols";
import { createSession, type MapPoint, type Storage, type Session, type Tab } from "./state";
import { Home, ReadingPlace, BookMenu, Shelf, Settings, Directory } from "./library";
import { PracticeBuilder, PracticeHome, DrillScreen } from "./drill";
import { Path, Detail } from "./path";
import { secondary } from "../desktop/model";
import type { Book } from "./content";
import { Reading } from "./reading";

const tabs = [
  { id: "read", title: "阅读", icon: "book" },
  { id: "map", title: "地图", icon: "path" },
  { id: "practice", title: "练习", icon: "quiz" },
] as const;
type Panel =
  | { id: string; source: "citation" }
  | "books"
  | "info"
  | "appearance"
  | "topics"
  | "directory"
  | {
      id: string;
      source: "map" | "ref";
      lecture?: string;
      via?: MapPoint[];
      section?: string;
      sourceLink?: string;
    };
export type ShowPanel = (value: Panel) => void;

function destinations(s: Session) {
  return s.book().questions.some((q) => q.scope === "standalone") ? tabs : tabs.slice(0, 2);
}
function Navigation(props: { s: Session; bottom?: boolean }) {
  const s = props.s;
  if (props.bottom)
    return (
      <View
        testID="bottom-tabs"
        class="flex-row"
        style={{
          backgroundColor: ink("sidebar"),
          paddingVertical: t.space[4],
          paddingHorizontal: t.space[8],
        }}
      >
        {destinations(s).map((tab) => (
          <Button
            class="items-center justify-center flex-1"
            testID={"tab-" + tab.id}
            onPress={() => s.tab(tab.id)}
            selected={s.progress().tab === tab.id}
            accessibilityLabel={tab.title}
            style={{ ...motion(), gap: t.gap.label, minHeight: t.hit.touch, paddingVertical: t.space[4] }}
            hoverStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <SymbolIcon name={tab.icon} active={s.progress().tab === tab.id} />
            <Text
              style={{
                ...t.type.caption,
                color: ink(s.progress().tab === tab.id ? "onSelected" : "secondary"),
                fontWeight: s.progress().tab === tab.id ? t.weight.strong : t.weight.regular,
              }}
            >
              {tab.title}
            </Text>
          </Button>
        ))}
      </View>
    );
  return (
    <Lines>
      {destinations(s).map((tab) => (
        <Line
          id={"tab-" + tab.id}
          title={tab.title}
          icon={tab.icon}
          selected={s.progress().tab === tab.id}
          onPress={() => s.tab(tab.id)}
        />
      ))}
    </Lines>
  );
}

function discriminator(s: Session) {
  const b = s.book(),
    desktop = s.desktop;
  const matches = desktop
    ?.catalog()
    .books.filter((v) => !v.archived && v.title === b.title && v.key !== desktop.key);
  if (!matches?.length) return "";
  const same = matches.filter((v) => v.version === b.version);
  if (!same.length) return b.version;
  const parts = b.id.split(".");
  for (let i = 1; i <= parts.length; i++) {
    const tail = parts.slice(-i).join(".");
    if (!same.some((v) => v.id.split(".").slice(-i).join(".") === tail)) return tail;
  }
  return b.id;
}
function edition(s: Session) {
  const marker = discriminator(s);
  if (!marker) return s.book().title;
  return marker + "　" + s.book().title + (marker !== s.book().version ? "　" + s.book().version : "");
}

function Rail(props: {
  s: Session;
  show: ShowPanel;
  inside: boolean;
  toggle: () => void;
  buttonRef: (v: ViewRef) => void;
}) {
  const s = props.s;
  const rail = s.desktop?.rail;
  const restore = rail && rail.pending === s.desktop?.key ? rail.y : undefined;
  let ready = false;
  let menu: ScrollRef;
  return (
    <View testID="rail" style={{ backgroundColor: ink("sidebar"), width: t.reader.side }}>
      <View
        class="flex-row items-center justify-between"
        style={{
          minHeight: t.component.toolbar.height,
          marginTop: t.space[8],
          paddingLeft: t.space[24],
          paddingRight: t.space[16],
        }}
      >
        <Brand />
        <Action
          id="nav-hide"
          icon="panel"
          iconOnly
          label="收起侧栏"
          hint="收起侧栏  Ctrl+B"
          shell
          onPress={props.toggle}
          buttonRef={props.buttonRef}
        />
      </View>
      <Scroll
        style={{
          maxHeight: props.inside
            ? windowSize().height - t.component.toolbar.height - t.hit.touch * 2
            : windowSize().height * 0.32,
          flexShrink: 1,
        }}
        contentStyle={{
          paddingHorizontal: t.space[24],
          paddingVertical: windowSize().height <= t.window.short ? t.space[8] : t.space[16],
          gap: windowSize().height <= t.window.short ? t.gap.inline : t.gap.block,
        }}
      >
        <If when={!props.inside}>
          <Lines>
            <Line
              id="to-shelf"
              title="首页"
              icon="library"
              selected={s.route() === "shelf"}
              onPress={() => s.go("shelf")}
            />
            <Line
              id="to-settings"
              title="设置"
              icon="settings"
              selected={s.route() === "settings"}
              onPress={() => s.go("settings")}
            />
          </Lines>
        </If>
        <If when={props.inside}>
          <Lines>
            <Line id="to-shelf" title="回到首页" icon="back" onPress={() => s.go("shelf")} />
            <If when={!s.desktop?.preview}>
              <Line
                id="book-menu"
                title={s.book().title}
                hint={discriminator(s) || "切换教材"}
                badge
                cover={s.desktop ? secondary(s.desktop.key, s.desktop.catalog()) : s.book() !== s.books[0]}
                trailing
                onPress={() => props.show("books")}
              />
            </If>
          </Lines>
          <Navigation s={s} />
        </If>
      </Scroll>
      <Scroll
        testID="rail-scroll"
        ref={(node) => {
          menu = node;
        }}
        onLayout={() => {
          if (ready || props.inside || !rail) return;
          ready = true;
          if (restore !== undefined) {
            rail.pending = undefined;
            menu.scrollTo({ y: restore, animated: false });
          }
        }}
        onScrollEnd={(e) => {
          if (!props.inside && rail && !rail.pending) rail.y = Math.max(0, e.offset.y);
        }}
        class="flex-1"
        contentStyle={{ paddingHorizontal: t.space[24], paddingTop: t.space[8], paddingBottom: t.space[24] }}
      >
        <If when={!props.inside}>
          <View style={{ gap: t.gap.intro }}>
            <Label>我的教材</Label>
            <BookMenu s={s} rail close={() => {}} />
          </View>
        </If>
        <If when={props.inside}>
          <If when={s.route() === "lesson"}>
            <View style={{ gap: t.gap.inline }}>
              <Label>目录</Label>
              <Directory s={s} rail />
            </View>
          </If>
        </If>
      </Scroll>
    </View>
  );
}

function PanelBody(props: {
  s: Session;
  panel: Panel;
  close: () => void;
  show: ShowPanel;
  firstAction: (node: ViewRef) => void;
}) {
  const { s, panel } = props;
  const b = s.book();
  if (panel === "books") return <BookMenu s={s} close={props.close} />;
  if (panel === "appearance") return <Settings s={s} reading />;
  if (panel === "directory") return <Directory s={s} close={props.close} />;
  if (panel === "topics")
    return (
      <View style={{ gap: t.gap.block }}>
        <If when={s.address()}>
          <Lines>
            {b.lectures
              .find((l) => l.id === s.address()?.lecture)
              ?.sections.flatMap((a) => a.teaches)
              .filter((id, i, ids) => ids.indexOf(id) === i)
              .map((id) => (
                <Line
                  id={"ref-" + id}
                  title={b.concepts.find((c) => c.id === id)!.title}
                  trailing
                  onPress={() => props.show({ id, source: "ref" })}
                />
              ))}
          </Lines>
        </If>
      </View>
    );
  if (panel === "info")
    return (
      <View style={{ gap: t.gap.paragraph }}>
        <Heading title={b.title} />
        <Note>{b.subtitle}</Note>
        <Note>{b.author + " 编写"}</Note>
        <If when={s.desktop?.source.license}>
          <Note>{s.desktop?.source.license}</Note>
        </If>
        <If when={s.desktop?.source.repository}>
          <View selectable>
            <Note>{"源码　" + s.desktop?.source.repository}</Note>
          </View>
        </If>
        <If when={s.desktop?.source.homepage}>
          <View selectable>
            <Note>{s.desktop?.source.homepage}</Note>
          </View>
        </If>
        <Note>{"版本 " + b.version}</Note>
        <Note>{b.lectures.length + " 节讲义，" + b.concepts.length + " 个知识点"}</Note>
      </View>
    );
  if (panel.source === "citation") {
    const cite = b.citations?.find((c) => c.id === panel.id);
    if (!cite) return <Note>未找到这条出处。</Note>;
    const copied = signal("");
    return (
      <View selectable style={{ gap: t.gap.intro }}>
        <Lead>{cite.title}</Lead>
        <If when={!!cite.locator}>
          <Note>{cite.locator}</Note>
        </If>
        <If when={!!cite.url}>
          <Note>{cite.url}</Note>
          <View class="self-start">
            <Action
              id="copy-source"
              buttonRef={props.firstAction}
              label={copied() === "已复制链接" ? "已复制链接" : "复制链接"}
              variant="secondary"
              onPress={async () => {
                const status = await Clipboard.writeText(cite.url!).catch(() => "failed");
                copied.set(status === "failed" ? "请选中上方链接手动复制" : "已复制链接");
              }}
            />
          </View>
          <If when={copied() && copied() !== "已复制链接"}>
            <Note>{copied()}</Note>
          </If>
        </If>
      </View>
    );
  }
  return (
    <Detail
      s={s}
      section={panel.section}
      lecture={panel.lecture}
      via={panel.via}
      sourceLink={panel.sourceLink}
      firstAction={props.firstAction}
      id={panel.id}
      source={panel.source}
      close={props.close}
      show={props.show}
    />
  );
}

function PanelScroll(props: { s: Session; panel: Panel; close: () => void; show: ShowPanel }) {
  let first: ViewRef | undefined;
  let pos = 0,
    height = 0;
  let scroll: ScrollRef;
  const article =
    typeof props.panel === "object" && (props.panel.source === "ref" || props.panel.source === "citation");
  if (article)
    keymap.bind(
      {
        pageup: () => scroll.scrollTo({ y: Math.max(0, pos - height + t.space[32]), animated: false }),
        pagedown: () =>
          scroll.scrollTo({ y: pos + Math.max(height - t.space[32], t.space[48]), animated: false }),
        end: () => scroll.scrollToEnd({ animated: false }),
        home: () => scroll.scrollTo({ y: 0, animated: false }),
      },
      { when: "notEditing", repeat: true },
    );
  function firstAction(node: ViewRef) {
    first ??= node;
  }
  return (
    <Scroll
      ref={(node) => {
        scroll = node;
      }}
      testID="panel-scroll"
      focusable={article}
      accessibilityLabel={article ? "讲解内容" : undefined}
      onScroll={(e) => {
        pos = e.offset.y;
      }}
      onLayout={(e) => {
        height = e.bounds.size.height;
      }}
      onFocus={() => {
        if (inputModality() === "keyboard" && first) {
          requestAnimationFrame(() => {
            first?.focus();
            requestAnimationFrame(() => first?.reveal({ vertical: "center", animated: false }));
          });
        }
      }}
      style={{ flexShrink: 1 }}
      contentStyle={{ padding: t.space[12], paddingBottom: t.space[32] }}
    >
      <PanelBody {...props} firstAction={firstAction} />
    </Scroll>
  );
}
function Overlay(props: {
  s: Session;
  panel: Panel;
  open: boolean;
  previous: boolean;
  back: () => void;
  close: () => void;
  show: ShowPanel;
}) {
  const title = () =>
    props.panel === "topics"
      ? "本节知识点"
      : props.panel === "books"
        ? "切换教材"
        : props.panel === "info"
          ? "教材信息"
          : props.panel === "appearance"
            ? "阅读外观"
            : props.panel === "directory"
              ? "讲义目录"
              : typeof props.panel === "object" && props.panel.source === "ref"
                ? "知识点"
                : typeof props.panel === "object" && props.panel.source === "citation"
                  ? "引用来源"
                  : "学习地图";
  const height = () => windowSize().height - safeArea().top - safeArea().bottom;
  return (
    <Sheet
      open={props.open}
      side={wide() ? "right" : "bottom"}
      accessibilityLabel={title()}
      closeOnSwipe={!wide()}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      backdropStyle={{ backgroundColor: t.component.nav.scrim }}
      popupStyle={{
        backgroundColor: ink("floating"),
        boxShadow: t.shadow[colorScheme()].sheet,
        ...(wide()
          ? { width: t.window.short }
          : {
              maxHeight: height() - t.space[24],
              borderTopLeftRadius: t.radius.experiment,
              borderTopRightRadius: t.radius.experiment,
              borderCurve: "continuous" as const,
            }),
      }}
    >
      <View
        style={{
          paddingHorizontal: inset(),
          paddingTop: t.space[8],
          paddingBottom: safeArea().bottom,
          maxHeight: height() - t.space[24],
        }}
      >
        <View class="flex-row items-center justify-between" style={{ minHeight: t.component.toolbar.height }}>
          <If when={props.previous} else={<Label>{title()}</Label>}>
            <Action id="panel-up" icon="back" label="上一级" shell onPress={props.back} />
          </If>
          <Action id="panel-close" icon="close" iconOnly label="关闭" onPress={props.close} />
        </View>
        <If when={props.panel === "directory"}>
          <View class="flex-row items-center flex-wrap" style={{ gap: t.space[4] }}>
            <Action
              id="chapter-topics"
              variant="secondary"
              label="本节知识点"
              onPress={() => props.show("topics")}
            />
            <Action
              id="restart-lecture"
              label="从头读"
              onPress={() => {
                props.close();
                props.s.restartLecture();
              }}
            />
          </View>
        </If>
        <Each of={[props.panel]}>
          {(item) => <PanelScroll s={props.s} panel={item()} close={props.close} show={props.show} />}
        </Each>
      </View>
    </Sheet>
  );
}
function Page(props: { s: Session; tab?: Tab; offsets?: Map<number, number>; children: JSX.Element }) {
  const s = props.s;
  const tab = props.tab;
  const key = s.book().id;
  let scroll: ScrollRef;
  const y = tab ? s.progress().scroll[tab] : 0;
  const initial = props.offsets && s.progress().directory;
  let width = 0;
  let height = 0;
  let bottom = false;
  let refPoint: { row: number; within: number } | undefined;
  const header = () => (wide() ? t.space[48] : t.space[16]);
  function capture(top: number, end: boolean) {
    if (!props.offsets) return;
    bottom = end;
    let first = -1;
    const offset = top - header();
    for (const [index, pos] of props.offsets) if (pos <= offset && index > first) first = index;
    refPoint = first < 0 ? undefined : { row: first, within: offset - props.offsets.get(first)! };
  }
  let ready = false;
  return (
    <Scroll
      testID="page-scroll"
      keyboardShouldPersistTaps="handled"
      class="flex-1"
      ref={(ref) => {
        scroll = ref;
      }}
      onLayout={(e) => {
        const size = e.bounds.size;
        if (ready && props.offsets && (size.width !== width || size.height !== height)) {
          const anchor = refPoint,
            end = bottom;
          requestAnimationFrame(() => {
            if (end) scroll.scrollToEnd({ animated: false });
            else if (anchor)
              scroll.scrollTo({
                y: (props.offsets!.get(anchor.row) ?? 0) + header() + anchor.within,
                animated: false,
              });
          });
        }
        width = size.width;
        height = size.height;
        if (ready) return;
        ready = true;
        if (initial && !s.locate()) {
          requestAnimationFrame(() => {
            if (s.route() !== tab || s.book().id !== key) return;
            const pos = props.offsets?.get(initial.row);
            if (initial.end) scroll.scrollToEnd({ animated: false });
            else
              scroll.scrollTo({
                y: pos === undefined ? y : pos + header() + initial.within,
                animated: false,
              });
          });
        } else if (y > 0 && !s.locate()) scroll.scrollTo({ y, animated: false });
      }}
      onScroll={(e) =>
        capture(
          e.offset.y,
          e.contentSize.height > e.size.height && e.offset.y + e.size.height >= e.contentSize.height - 1,
        )
      }
      onScrollEnd={(e) => {
        if (tab && s.book().id === key && tab === s.route() && e.offset.y !== s.progress().scroll[tab])
          s.update(
            {},
            {
              ...(props.offsets ? { directory: refPoint ? { ...refPoint, end: bottom } : undefined } : {}),
              scroll: { ...s.progress().scroll, [tab]: Math.max(0, e.offset.y) },
            },
          );
      }}
    >
      <View
        class="self-center w-full"
        style={{
          paddingHorizontal: inset(),
          maxWidth: t.reader.measure + 2 * inset(),
          paddingTop: wide() ? t.space[48] : t.space[16],
          paddingBottom: t.space[48],
        }}
      >
        {props.children}
      </View>
    </Scroll>
  );
}
function BookPages(props: { s: Session; show: ShowPanel; panel: boolean }) {
  const offsets = new Map<number, number>();
  const s = props.s;
  const book = s.book();
  return (
    <>
      <If when={s.route() === "read"}>
        <ReadingPlace s={s} />
        <Page s={s} tab="read" offsets={offsets}>
          <Home s={s} offsets={offsets} info={() => props.show("info")} />
        </Page>
      </If>
      <If when={s.route() === "map" && !s.review()}>
        <Path s={s} show={props.show} />
      </If>
      <If when={s.route() === "practice"}>
        <If
          when={s.choosePractice()}
          else={
            <Page s={s} tab="practice">
              <PracticeHome
                history={s
                  .progress()
                  .freeHistory?.filter(
                    (h) => !s.progress().drafts.some((d) => d.drill.id === h.id || d.previous?.id === h.id),
                  )}
                reviewFree={s.reopenFree}
                latestDaily={s.latestDaily()}
                reviewDaily={s.reopenDaily}
                revise={s.reviseRubric}
                reopen={s.reopenExam}
                abandon={s.abandonExam}
                book={book}
                drafts={s.progress().drafts.map((d) => d.drill)}
                filter={s.progress().filter}
                evidence={s.events().filter((e) => e.book === book.id)}
                start={s.startPractice}
                customize={s.beginSetup}
                onFilter={(filter) => s.update({}, { filter })}
              />
            </Page>
          }
        >
          <Page s={s}>
            <PracticeBuilder
              restore={s.progress().setup}
              remember={s.rememberSetup}
              book={book}
              drafts={s.progress().drafts.map((d) => d.drill)}
              evidence={s.events().filter((e) => e.book === book.id)}
              start={s.startPractice}
            />
          </Page>
        </If>
      </If>
      <If when={s.route() === "lesson" || s.review()}>
        <Each of={s.address() ? [s.address()!.lecture] : []} key={(id) => id + ":" + s.reviewDepth()}>
          {(id) => (
            <Reading
              panel={props.panel}
              s={s}
              lecture={book.lectures.find((l) => l.id === id())!}
              show={props.show}
            />
          )}
        </Each>
      </If>
    </>
  );
}
export function Library(props: { storage: Storage; books: Book[]; dismissPreview?: () => boolean }) {
  const s = createSession(props.storage, props.books, (prefs) => {
    if (quietMotion() !== prefs.quiet) quietMotion.set(prefs.quiet);
  });
  const inside = () => s.route() !== "shelf" && s.route() !== "settings";
  const reading = () => s.route() === "lesson" || !!s.review();
  const task = () => s.immersive() || s.route() === "drill";
  const finding = () =>
    s.route() === "map" &&
    s.mapLayer() !== "path" &&
    (keyboardFrame().height > 0 || windowSize().height < t.window.short);
  const dock = () => wide() && s.state().expanded && !task();
  const panel = signal<Panel>("books");
  const opened = signal(false);
  const ancestors = signal<Panel[]>([]);
  const close = () => {
    opened.set(false);
    ancestors.set([]);
  };
  const up = () => {
    const list = ancestors();
    if (!list.length) return close();
    panel.set(list[list.length - 1]);
    ancestors.set(list.slice(0, -1));
  };
  const show: ShowPanel = (p) => {
    if (opened()) {
      const path = [...ancestors(), panel()];
      const before = path.findIndex((v) =>
        typeof v === "object" && typeof p === "object" ? v.id === p.id && v.source === p.source : v === p,
      );
      ancestors.set(before >= 0 ? path.slice(0, before) : path);
    }
    panel.set(p);
    opened.set(true);
  };
  let focusToggle = false;
  function toggle() {
    if (!wide() || task()) return;
    focusToggle = inputModality() === "keyboard";
    s.update({ expanded: !s.state().expanded });
  }
  function buttonRef(node: ViewRef) {
    if (focusToggle) {
      node.focus();
      focusToggle = false;
    }
  }
  const exit = () => {
    if (props.dismissPreview?.()) return;
    if (s.error() && s.desktop && !s.desktop.preview && s.positionOnly()) s.leaveStore();
    else if (s.error() && s.preferenceOnly()) s.cancelPreference();
    else if (opened()) up();
    else if (!s.error()) s.back();
  };
  keymap.bind("escape", exit, { when: "always", overFocused: true });
  keymap.bind("alt+left", exit, { when: "notEditing", overFocused: true });
  keymap.bind(
    "mod+k",
    () => {
      if (s.route() !== "settings" && !opened() && !task() && !reading()) s.find();
    },
    { when: "notEditing" },
  );
  keymap.bind("mod+b", () => {
    if (!opened()) toggle();
  });
  tabs.forEach((tab, i) =>
    keymap.bind("mod+" + (i + 1), () => {
      if (inside() && !opened() && !task() && destinations(s).some((t) => t.id === tab.id)) s.tab(tab.id);
    }),
  );
  effect(() => {
    const m = s.state().appearance;
    untracked(() => setColorScheme(m));
  });
  effect(() => {
    const scale = s.state().scale;
    untracked(() => setFontScale(scale === 1 ? "system" : scale));
  });

  const backLabel = () =>
    s.choosePractice()
      ? "返回练习"
      : s.route() === "map" && !s.review() && s.mapLayer() !== "path"
        ? "返回地图"
        : s.route() === "map" && !s.review() && s.mapLayer() === "path" && !!s.progress().mapTrail?.length
          ? "上一级"
          : s.route() === "map" && !s.review() && !!s.mapSource() && s.mapLayer() === "path"
            ? s.mapSource()?.visits.length
              ? "返回回顾"
              : "返回原文"
            : s.immersive()
              ? "收起推演"
              : s.passage()
                ? "回到原段"
                : s.reviewDepth() > 1
                  ? "上一级"
                  : s.review()
                    ? s.route() === "drill"
                      ? s.draft()?.summary
                        ? "返回小结"
                        : "返回第 " + ((s.draft()?.index ?? 0) + 1) + " 题"
                      : s.route() === "map"
                        ? "返回地图"
                        : "返回原文"
                    : s.route() === "lesson"
                      ? s.progress().fromMap
                        ? "返回地图"
                        : "返回目录"
                      : "首页";
  const destination = () => s.book().lectures.find((l) => l.id === s.address()?.lecture);
  const showTitle = () =>
    s.review()
      ? (destination()?.sections.find((sec) => sec.anchor === s.reviewTarget())?.title ??
        destination()?.title)
      : wide() && !dock()
        ? s.book().title
        : "";
  return (
    <View testID="learning" class="flex-1" style={{ backgroundColor: ink("canvas") }}>
      <If
        when={s.error()}
        else={
          <If
            when={s.route() === "drill" && !s.review()}
            else={
              <View
                class="flex-1 flex-row"
                style={{
                  paddingTop: safeArea().top,
                  paddingBottom: safeArea().bottom,
                  paddingLeft: safeArea().left,
                  paddingRight: safeArea().right,
                }}
              >
                <If when={dock()}>
                  <Rail s={s} show={show} inside={inside()} toggle={toggle} buttonRef={buttonRef} />
                </If>
                <View class="flex-1">
                  <If when={(!dock() || reading()) && !finding()}>
                    <View
                      class="flex-row items-center justify-between"
                      style={{
                        paddingHorizontal: wide() ? t.space[24] : t.space[8],
                        marginTop: wide() ? t.space[8] : t.space[4],
                        minHeight: t.component.toolbar.height,
                        gap: t.gap.inline,
                      }}
                    >
                      <View class="flex-row items-center flex-1" style={{ gap: t.gap.inline }}>
                        <If when={wide() && !dock() && !task()}>
                          <Action
                            id="nav-open"
                            shell
                            icon="panelOpen"
                            iconOnly
                            label="展开侧栏"
                            onPress={toggle}
                            buttonRef={buttonRef}
                          />
                        </If>
                        <If when={s.route() === "shelf"}>
                          <View style={{ paddingLeft: t.space[8] }}>
                            <Brand />
                          </View>
                        </If>
                        <If when={s.route() !== "shelf"}>
                          <Action id="back" shell icon="back" label={backLabel()} onPress={exit} />
                        </If>
                        <If when={inside() && !reading() && !s.desktop?.preview}>
                          <Action
                            id="book-menu"
                            truncate
                            shell
                            label={edition(s)}
                            accessibilityLabel={"切换教材，当前为" + edition(s)}
                            icon="swap"
                            popup
                            onPress={() => show("books")}
                          />
                        </If>
                        <If when={s.immersive() && windowSize().height < t.window.short}>
                          <Label>队首在左</Label>
                        </If>
                        <If when={reading() && !s.immersive()}>
                          <Text
                            style={{
                              ...t.type.control,
                              color: ink("secondary"),
                              flexShrink: 1,
                              numberOfLines: 1,
                            }}
                          >
                            {discriminator(s) && !s.review()
                              ? discriminator(s) + (showTitle() ? "　" + showTitle() : "")
                              : showTitle()}
                          </Text>
                        </If>
                      </View>
                      <If when={s.route() === "shelf"}>
                        <If when={s.desktop && !s.desktop.preview}>
                          <Action id="add-book" label="添加教材" shell onPress={() => s.desktop?.add()} />
                        </If>
                        <Action id="to-settings" label="设置" shell onPress={() => s.go("settings")} />
                      </If>
                      <If when={s.reviewDepth() > 1 && !s.immersive()}>
                        <Action
                          id="review-origin"
                          shell
                          label={
                            s.route() === "drill" ? "返回练习" : s.route() === "map" ? "返回地图" : "返回原文"
                          }
                          onPress={s.returnToSource}
                        />
                      </If>
                      <If when={reading() && !task() && !s.review()}>
                        <Action
                          id="reading-settings"
                          shell
                          icon="type"
                          label="阅读外观"
                          hint="阅读外观"
                          iconOnly
                          popup
                          onPress={() => show("appearance")}
                        />
                        <Action
                          id="directory"
                          shell
                          icon="stack"
                          label="讲义目录"
                          iconOnly
                          popup
                          onPress={() => show("directory")}
                        />
                      </If>
                    </View>
                  </If>
                  <If when={s.route() === "shelf"}>
                    <Page s={s}>
                      <Each of={[s.book()]} key={(b) => b.id}>
                        {() => <Shelf s={s} books={s.desktop?.manage ?? (() => show("books"))} />}
                      </Each>
                    </Page>
                  </If>
                  <If when={s.route() === "settings"}>
                    <Page s={s}>
                      <Settings s={s} />
                    </Page>
                  </If>
                  <Each of={inside() ? [s.book()] : []}>
                    {() => <BookPages panel={opened()} s={s} show={show} />}
                  </Each>
                  <If when={!dock() && inside() && !reading() && !finding()}>
                    <Navigation s={s} bottom />
                  </If>
                </View>
              </View>
            }
          >
            <DrillScreen
              book={s.book()}
              draft={s.draft()!}
              drafts={s.progress().drafts.map((d) => d.drill)}
              revise={s.reviseRubric}
              change={s.saveDrill}
              temporary={s.desktop?.temporary}
              disclosure={s.disclosure}
              exposureNote={s.exposureNote}
              evidence={s.events()}
              corrections={s.corrections()?.questions.length}
              correctMistakes={s.correctMistakes}
              continueHelp={s.continueHelp}
              review={s.explore}
              takeFocus={s.takeFocus}
              finish={s.finish}
              pause={s.back}
              returnLabel={
                s.progress().drafts[0]?.previous
                  ? "返回原小结"
                  : s.rubricReturn()
                    ? s.rubricReturn()?.drill.summary
                      ? "返回原小结"
                      : "返回原练习"
                    : s.origin() === "map"
                      ? "返回地图"
                      : s.origin() === "lesson"
                        ? "回到上次阅读处"
                        : "返回练习"
              }
            />
          </If>
        }
      >
        <Scroll testID="store-error" class="flex-1">
          <View
            class="w-full self-center"
            style={{ maxWidth: t.container.compare, padding: t.space[24], gap: t.gap.action }}
          >
            <Note>{s.error()}</Note>
            <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
              <Action id="retry-store" variant="primary" label="重试" onPress={s.retry} />
              <If when={s.canUseMemory()}>
                <Action id="temporary-store" label="继续临时阅读" onPress={s.continueTemporary} />
              </If>
              <If when={s.desktop && !s.desktop.preview && s.canLeaveStore()}>
                <Action id="leave-store" label="打开教材库" onPress={s.leaveStore} />
              </If>
              <If when={s.preferenceOnly()}>
                <Action
                  id="cancel-preference"
                  label="取消这次更改"
                  icon="back"
                  onPress={s.cancelPreference}
                />
              </If>
            </View>
            <If when={!!s.desktop?.reveal && !s.desktop?.preview}>
              <Label>本册学习记录</Label>
              <LocalPath
                nested
                root={s.desktop!.root + "/Vault/packages/" + s.desktop!.key}
                reveal={s.desktop!.reveal!}
              />
            </If>
          </View>
        </Scroll>
      </If>
      <Overlay
        s={s}
        previous={ancestors().length > 0}
        back={up}
        panel={panel()}
        open={opened() && !s.error()}
        close={close}
        show={show}
      />
    </View>
  );
}
