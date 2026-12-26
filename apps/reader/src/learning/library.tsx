import { completion } from "./drill-state";
import {
  View,
  Text,
  windowSize,
  fontScale,
  inputModality,
  linkedSignal,
  cleanup,
  effect,
  computed,
  type ViewRef,
} from "nsh";
import { Jacket, Shortcut } from "../ui/design/launch";
import { type Book, type Lecture } from "./content";
import { secondary, editionHint } from "../desktop/model";
import { type Session } from "./state";
import { Line, Lines, Selector, Lead, Label, inset } from "../ui/design/library";
import { Heading, Note, Paragraph } from "../ui/design/type";
import { Action } from "../ui/design/button";
import { ink, t, compact, type } from "../ui/design/theme";

function jacket(s: Session, book: Book) {
  return s.desktop ? secondary(s.desktop.key, s.desktop.catalog()) : book !== s.books[0];
}
function sectionLabel(lecture: Lecture, anchor?: string) {
  const part = lecture.sections.find((sec) => sec.anchor === anchor);
  return part === lecture.sections[0] ? lecture.headline : part?.title;
}
function current(s: Session, b: Book) {
  const p = s.state().progress[b.id];
  return b.lectures.find((l) => l.id === p.main?.lecture);
}
function status(s: Session, book: Book) {
  const lecture = current(s, book);
  return s.state().progress[book.id].drafts.length
    ? "有练习待继续"
    : lecture
      ? "上次读到《" + lecture.title + "》"
      : "";
}
export function Shelf(props: { s: Session; books: () => void }) {
  const s = props.s;
  const book = s.book();
  const draft = s.draft();
  const last = current(s, book);
  const lecture = last ?? book.lectures[0];
  const resume = () => (last ? s.go("lesson", { tab: "read", fromMap: false }) : s.start(lecture.id));
  const action = draft
    ? draft.summary
      ? "查看小结"
      : draft.exam
        ? "继续考试"
        : "继续练习"
    : last
      ? "继续阅读"
      : "开始阅读";
  const squeeze = () =>
    windowSize().height / fontScale() < t.window.short || windowSize().width / fontScale() < 300;
  const tight = () => windowSize().width / fontScale() < 340;
  const section = lecture.sections.find((p) => p.anchor === s.progress().main?.section);
  const showJacket = () =>
    !squeeze() &&
    (!tight() || book.title.length < 13) &&
    (!compact() || !/[^\s\u3000-\u9fff]{13}/u.test(book.title));
  const hint = () => {
    const edition = s.desktop;
    if (!edition) return "";
    const index = edition.catalog();
    const here = index.books.find((v) => v.key === edition.key);
    return here && index.books.some((v) => v.title === book.title && v.key !== here.key)
      ? editionHint(here, index)
      : "";
  };

  return (
    <View testID="shelf" style={{ gap: t.gap.block }}>
      <View style={{ gap: t.gap.block }}>
        <View style={{ gap: t.gap.inline }}>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: t.gap.paragraph }}>
            <If when={showJacket()}>
              <Jacket secondary={jacket(s, book)} />
            </If>
            <View class="flex-1" style={{ gap: t.gap.inline }}>
              <Label>
                {book.lectures.length +
                  " 节讲义" +
                  (tight() ? "" : "，" + book.concepts.length + " 个知识点")}
              </Label>
              <Text
                role="header"
                style={{ ...type().title, color: ink("title"), numberOfLines: squeeze() ? 2 : 3 }}
              >
                {book.title}
              </Text>
              <If when={!tight() && !squeeze()}>
                <Note>{book.subtitle}</Note>
              </If>
            </View>
          </View>
          <If when={!!hint()}>
            <Label>{hint()}</Label>
          </If>
        </View>
        <View style={{ gap: t.gap.intro, alignItems: compact() ? "stretch" : "flex-start" }}>
          <Text style={{ ...t.type.control, color: ink("body"), numberOfLines: squeeze() ? 1 : 2 }}>
            {draft
              ? draft.plan.title +
                "　" +
                (draft.mode === "exam" ? "独立考试" : draft.mode === "free" ? "自由练习" : "日常练习") +
                "　" +
                completion(draft)
              : "第 " + (book.lectures.indexOf(lecture) + 1) + " 节　" + lecture.title}
          </Text>
          <If when={section && !draft && !squeeze()}>
            <Note>{"上次读到「" + sectionLabel(lecture, section?.anchor) + "」"}</Note>
          </If>
          <Action
            id="learn-now"
            variant="primary"
            icon="next"
            label={action}
            accessibilityLabel={action + "，" + (draft?.plan.title ?? lecture.title)}
            onPress={() => (draft ? s.go("drill") : resume())}
          />
        </View>
        <View class="flex-row" style={{ gap: t.gap.inline }}>
          <If when={!s.desktop?.preview}>
            <Shortcut
              id="home-library"
              title={s.desktop ? "教材库" : "换教材"}
              icon="library"
              onPress={props.books}
            />
          </If>
          <Shortcut
            id="home-map"
            title={tight() ? "地图" : "学习地图"}
            label="学习地图"
            icon="path"
            onPress={() => s.tab("map")}
          />
          <Shortcut
            id="home-search"
            title={tight() ? "查词" : "查知识点"}
            label="查找知识点"
            icon="search"
            onPress={s.find}
          />
          <If when={book.questions.some((q) => q.scope === "standalone")}>
            <Shortcut id="home-practice" title="练习" icon="quiz" onPress={() => s.tab("practice")} />
          </If>
        </View>
      </View>
      <View style={{ gap: t.gap.label }}>
        <View class="flex-row items-center justify-between">
          <Lead>讲义</Lead>
          <Action
            id={"book-" + s.books.indexOf(book)}
            label="详细目录"
            icon="next"
            accessibilityLabel={book.title + "，详细目录"}
            onPress={() => s.tab("read")}
          />
        </View>
        <Directory s={s} preview />
      </View>
    </View>
  );
}
function revealCurrent(node: ViewRef) {
  requestAnimationFrame(() => node.reveal({ vertical: "nearest", animated: false }));
}
export function BookMenu(props: { s: Session; close: () => void; rail?: boolean }) {
  const s = props.s;
  const desktop = s.desktop;
  const sameScroll = props.rail && desktop?.rail?.pending === desktop?.key;
  if (desktop)
    return (
      <Lines>
        <Each of={desktop.catalog().books.filter((v) => !v.archived)} key={(b) => b.key}>
          {(b, i) => (
            <Line
              id={(props.rail ? "shelf-switch-" : "switch-") + i()}
              title={b().title}
              condensed={!!props.rail}
              hint={editionHint(b(), desktop.catalog(), !!props.rail)}
              prominent={!props.rail}
              cover={secondary(b().key, desktop.catalog())}
              selected={b().key === desktop.key}
              buttonRef={!sameScroll && b().key === desktop.key ? revealCurrent : undefined}
              right={!props.rail && b().key === desktop.key ? "当前教材" : undefined}
              onPress={() => {
                props.close();
                if (props.rail && desktop.rail && desktop.key !== b().key) desktop.rail.pending = b().key;
                if (desktop.key !== b().key) desktop.switchTo(b(), !!props.rail || s.route() === "shelf");
                else if (props.rail) s.go("shelf");
              }}
            />
          )}
        </Each>
        <If when={!desktop.preview}>
          <Line
            id="add-book"
            title="添加教材"
            icon="add"
            onPress={() => {
              props.close();
              desktop.add();
            }}
          />
          <Line
            id="manage-books"
            title="管理教材"
            icon="library"
            onPress={() => {
              props.close();
              desktop.manage();
            }}
          />
        </If>
      </Lines>
    );
  return (
    <Lines>
      {s.books.map((b, i) => (
        <Line
          id={(props.rail ? "shelf-switch-" : "switch-") + i}
          title={b.title}
          prominent={!props.rail}
          cover={jacket(s, b)}
          selected={b === s.book()}
          right={!props.rail && b === s.book() ? "当前教材" : undefined}
          hint={status(s, b) || b.subtitle}
          onPress={() => {
            props.close();
            if (props.rail || s.route() === "shelf") s.go("shelf", undefined, b.id);
            else if (b !== s.book()) s.open(b);
          }}
        />
      ))}
    </Lines>
  );
}
export function Directory(props: { s: Session; rail?: boolean; preview?: boolean; close?: () => void }) {
  const s = props.s;
  const b = s.book();
  const current = computed(() => s.address()?.lecture);
  const chapterRefs = new Map<string, ViewRef>();
  const stop = linkedSignal(() =>
    Math.max(
      0,
      b.lectures.findIndex((l) => l.id === current()),
    ),
  );
  function move(key: string) {
    let i = stop();
    if (key === "ArrowDown") i++;
    else if (key === "ArrowUp") i--;
    else if (key === "Home") i = 0;
    else if (key === "End") i = b.lectures.length - 1;
    else return;
    const l = b.lectures[i];
    if (!l) return;
    stop.set(i);
    requestAnimationFrame(() => {
      const ref = chapterRefs.get(l.id);
      ref?.focus();
      ref?.reveal({ vertical: "nearest", animated: false });
    });
  }
  if (!props.preview && (props.rail || props.close))
    effect(() => {
      const id = current();
      // Typography reflows every preceding chapter. A saved pixel offset
      // no longer identifies the visible selection after this change.
      fontScale();
      windowSize();
      if (!id) return;
      // Initial window sizing may replace a desktop rail with a compact
      // directory. Never reveal a row from the discarded layout.
      let pending = requestAnimationFrame(() => {
        pending = requestAnimationFrame(() => {
          if (current() === id) chapterRefs.get(id)?.reveal({ vertical: "center", animated: false });
        });
      });
      cleanup(() => cancelAnimationFrame(pending));
    });
  const start = props.preview
    ? Math.max(
        0,
        Math.min(b.lectures.length - 4, b.lectures.findIndex((l) => l.id === s.progress().main?.lecture) - 1),
      )
    : 0;
  const rows = () =>
    b.lectures.slice(start, props.preview ? start + 4 : undefined).map((l, i) => (
      <Line
        id={(props.rail ? "rail-" : props.preview ? "open-" : "lecture-") + l.id}
        title={l.title}
        number={start + i}
        buttonRef={(node) => chapterRefs.set(l.id, node)}
        focusable={props.rail ? i === stop() : undefined}
        prominent={!props.rail}
        trailing={!props.rail}
        selected={!!props.rail && l.id === s.address()?.lecture && s.route() === "lesson"}
        right={
          props.rail
            ? undefined
            : s.progress().read.includes(l.id)
              ? "已读"
              : l.id === s.progress().main?.lecture
                ? "在读"
                : undefined
        }
        onPress={() => {
          props.close?.();
          if (s.progress().main?.lecture === l.id) s.go("lesson", { tab: "read", fromMap: false });
          else s.start(l.id);
        }}
      />
    ));
  if (props.rail)
    return (
      <View captureKeys={["down", "up", "home", "end"]} onKeyDown={(e) => move(e.key)}>
        <Lines>{rows()}</Lines>
      </View>
    );
  return <Lines>{rows()}</Lines>;
}
// Keep the resume action outside the scrollable chapter list. A previous
// keyboard target can then never slide behind it during reverse navigation.
export function ReadingPlace(props: { s: Session }) {
  const s = props.s,
    b = s.book();
  return (
    <If when={s.progress().main}>
      <View
        class="w-full flex-row items-center"
        style={{
          maxWidth: t.reader.measure + 2 * inset(),
          alignSelf: "center",
          paddingHorizontal: inset(),
          backgroundColor: ink("canvas"),
          paddingVertical: t.space[8],
          gap: t.gap.inline,
        }}
      >
        <View class="flex-1" style={{ gap: t.gap.label }}>
          <Label>{"第 " + (b.lectures.indexOf(current(s, b)!) + 1) + " 节"}</Label>
          <Text style={{ ...t.type.navSelected, color: ink("title"), numberOfLines: 2 }}>
            {sectionLabel(current(s, b)!, s.progress().main?.section)}
          </Text>
        </View>
        <Action
          id="continue"
          label="继续阅读"
          variant="primary"
          accessibilityLabel={"继续阅读《" + current(s, b)?.title + "》"}
          onPress={() => s.go("lesson", { fromMap: false })}
        />
      </View>
    </If>
  );
}
export function Home(props: { s: Session; info: () => void; offsets?: Map<number, number> }) {
  const s = props.s;
  const b = s.book();
  const target = s.takeDirectoryReturn();
  // Restoring the outer scroll offset runs in its layout callback. Move
  // keyboard focus only after that restoration and the target's own layout.
  let button: ViewRef | undefined;
  const restore = (node: ViewRef) => {
    button = node;
  };
  let positioned = false;
  function restoreRow(id: string) {
    if (!target || target.lecture !== id || positioned) return;
    positioned = true;
    requestAnimationFrame(() => {
      if (s.route() !== "read" || !button) return;
      button.reveal({ vertical: target.fromList ? "nearest" : "center", animated: false });
      if (inputModality() === "keyboard")
        requestAnimationFrame(() => {
          if (s.route() === "read" && inputModality() === "keyboard") button?.focus();
        });
    });
  }
  return (
    <View testID="book-home" style={{ gap: t.gap.block }}>
      <View class="flex-row items-center justify-between">
        <Lead>讲义目录</Lead>
        <Action id="book-info" label="教材信息" icon="next" onPress={props.info} popup />
      </View>
      <View class="self-start" style={{ marginLeft: -t.space[12] }}>
        <Action id="directory-search" label="查知识点" icon="stack" onPress={s.find} />
      </View>
      {b.lectures.map((l, i) => (
        <View
          onLayout={(e) => {
            props.offsets?.set(i, e.bounds.origin.y);
            restoreRow(l.id);
          }}
          style={{ gap: t.gap.label }}
        >
          <Lines>
            <Line
              id={"lecture-" + l.id}
              buttonRef={(node) => {
                if (target?.lecture === l.id && !target.anchor) restore(node);
              }}
              title={l.title}
              prominent
              number={i}
              trailing
              right={
                s.progress().read.includes(l.id)
                  ? "已读"
                  : s.progress().main?.lecture === l.id
                    ? "在读"
                    : undefined
              }
              onPress={() => s.start(l.id)}
            />
          </Lines>
          <View style={{ paddingLeft: t.space[32] }}>
            <Lines>
              {l.sections.map((sec) => (
                <Line
                  id={"anchor-" + l.id + "-" + sec.anchor}
                  buttonRef={(node) => {
                    if (target?.lecture === l.id && target.anchor === sec.anchor) restore(node);
                  }}
                  title={sec.title}
                  onPress={() => s.start(l.id, sec.anchor)}
                />
              ))}
            </Lines>
          </View>
        </View>
      ))}
    </View>
  );
}
export function Settings(props: { s: Session; reading?: boolean }) {
  const s = props.s;
  const modes = ["system", "light", "dark"] as const;
  const scales = [1, 1.15, 1.35] as const;
  return (
    <View testID="settings" style={{ gap: t.gap.section }}>
      <If when={!props.reading}>
        <Heading title="设置" />
      </If>
      <Selector
        label="外观"
        id="theme"
        items={["跟随系统", "浅色", "深色"]}
        index={modes.indexOf(s.state().appearance)}
        select={(i) => s.update({ appearance: modes[i] })}
      />
      <View style={{ gap: t.gap.paragraph }}>
        <Selector
          label="文字大小"
          id="scale"
          items={["标准", "较大", "特大"]}
          index={scales.indexOf(s.state().scale)}
          select={(i) => s.update({ scale: scales[i] })}
        />
        <View style={{ gap: t.gap.label }}>
          <Paragraph
            prose
            markdown={
              s.desktop ? "在 Lectio 阅读讲义，在练习中检验理解。" : "读到已有的页就命中。FIFO 只看装入顺序。"
            }
          />
          <Text style={{ ...t.type.caption, color: ink("secondary") }}>思源黑体与 Geist</Text>
        </View>
      </View>
      <If when={!props.reading}>
        <Selector
          label="动态效果"
          id="motion"
          items={["跟随系统", "减少动态"]}
          index={Number(s.state().quiet)}
          select={(i) => s.update({ quiet: !!i })}
        />
        <Selector
          label="讲义教具"
          id="experiment"
          items={["交互推演", "静态讲解"]}
          index={Number(!s.state().interactive)}
          select={(i) => s.update({ interactive: !i })}
        />
      </If>
      <If when={s.desktop && !s.desktop.preview && !props.reading}>
        <View style={{ gap: t.gap.inline }}>
          <Lead>我的数据</Lead>
          <View selectable>
            <Note>{s.desktop?.root ?? ""}</Note>
          </View>
          <Note>备份时先关闭 Lectio。Library 保存教材副本，Vault 保存学习记录和偏好。</Note>
          <View class="self-start">
            <Action
              id="manage-data"
              variant="secondary"
              label="管理教材"
              buttonRef={(node) => {
                const rail = s.desktop?.rail;
                if (rail?.settingsFocus) {
                  rail.settingsFocus = false;
                  requestAnimationFrame(() => {
                    node.focus();
                    node.reveal({ vertical: "nearest", animated: false });
                  });
                }
              }}
              onPress={() => {
                if (s.desktop?.rail) s.desktop.rail.settingsFocus = true;
                s.desktop?.manage();
              }}
            />
          </View>
        </View>
      </If>
    </View>
  );
}
