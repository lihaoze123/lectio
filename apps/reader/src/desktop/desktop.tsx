import { LocalPath } from "./location";
import {
  View,
  Scroll,
  Text,
  signal,
  batch,
  keymap,
  safeArea,
  windowSize,
  inputModality,
  setColorScheme,
  setFontScale,
  type JSX,
} from "nsh";
import { FileDialog } from "nsh/desktop";
import { Input } from "nsh/base";
import { Desktop } from "reader-native";
import { Action } from "../ui/design/button";
import { Brand, Line, Lines, Label, Lead, inset, wide, motion } from "../ui/design/library";
import { Heading, Note } from "../ui/design/type";
import { Jacket } from "../ui/design/launch";
import { SearchBox } from "../ui/design/search";
import { compact, ink, quietMotion, ring, t, type } from "../ui/design/theme";
import { Library } from "../learning/shell";
import { activate } from "./runtime";
import {
  fileFromDrop,
  secondary,
  editionHint,
  localPath,
  describeError,
  type Edition,
  type Index,
  type Preview,
  type Volume,
} from "./model";

type Page =
  | "sources"
  | "loading"
  | "intro"
  | "books"
  | "active"
  | "preview"
  | "info"
  | "loose"
  | "included"
  | "data"
  | "path"
  | "error";
type Location = "resume" | "shelf" | "tab";

function Frame(props: {
  back?: () => void;
  backLabel?: string;
  tools?: JSX.Element;
  children: JSX.Element;
  center?: boolean;
}) {
  return (
    <View
      class="flex-1"
      style={{
        paddingTop: safeArea().top,
        paddingLeft: safeArea().left,
        paddingRight: safeArea().right,
        paddingBottom: safeArea().bottom,
      }}
    >
      <View
        class="flex-row items-center justify-between"
        style={{
          minHeight: t.component.toolbar.height,
          marginTop: wide() ? t.space[8] : t.space[4],
          paddingHorizontal: props.back ? t.space[8] : inset(),
        }}
      >
        <If when={props.back} else={<Brand />}>
          <Action
            id="catalog-back"
            shell
            icon="back"
            label={props.backLabel ?? "返回"}
            onPress={() => props.back?.()}
          />
        </If>
        {props.tools}
      </View>
      <Scroll
        testID="catalog-page"
        class="flex-1"
        contentStyle={{ flexGrow: 1, justifyContent: props.center ? "center" : "flex-start" }}
      >
        <View
          class="self-center w-full"
          style={{
            gap: t.gap.block,
            paddingHorizontal: inset(),
            maxWidth: t.reader.measure + 2 * inset(),
            paddingTop: wide() ? t.space[48] : t.space[16],
            paddingBottom: t.space[48],
          }}
        >
          {props.children}
        </View>
      </Scroll>
    </View>
  );
}

function Welcome(props: {
  recover: () => void;
  choose: () => void;
  path: () => void;
  library?: () => void;
  loose: () => void;
  index: Index;
  browse: () => void;
  inspect: (file: string) => void;
}) {
  const archived = props.index.books.length;
  const loose = props.index.looseCopies?.length ?? 0;
  const included = props.index.included ?? [];
  const bundled = () => (included.length === 1 ? props.inspect(included[0]) : props.browse());
  const short = () => windowSize().height < t.window.short;
  return (
    <Frame
      center
      tools={
        <If when={props.library}>
          <Action id="library" label="教材库" onPress={() => props.library?.()} />
        </If>
      }
    >
      <View
        testID="welcome"
        style={{
          gap: t.gap.section,
          flexDirection: compact() ? "column" : "row",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <If when={!short()}>
          <Jacket secondary={false} />
        </If>
        <View
          style={{
            gap: t.gap.block,
            alignItems: compact() ? "center" : "flex-start",
            maxWidth: "100%",
            flexShrink: 1,
          }}
        >
          <View style={{ gap: t.gap.inline, alignItems: compact() ? "center" : "flex-start" }}>
            <Heading
              title={
                archived
                  ? "在读列表为空"
                  : loose
                    ? "找回本机教材"
                    : props.index.extraCopies
                      ? "选择教材原件"
                      : "添加第一本教材"
              }
            />
            <Text
              style={{ ...t.type.control, color: ink("secondary"), textAlign: compact() ? "center" : "left" }}
            >
              {archived
                ? "已归档的教材和学习记录仍在本机。"
                : loose
                  ? "本机还有教材副本，但没有找到对应的学习记录。"
                  : props.index.extraCopies
                    ? "核对通过后，将保留旧副本并找回对应的学习记录。"
                    : included.length
                      ? "从老师或作者那里获取 .lectio 文件，或打开随附教材。"
                      : compact()
                        ? "请向老师或作者索取 .lectio 文件，保存到本机后打开。"
                        : "将老师或作者发来的 .lectio 文件拖到这里，也可以从电脑中选择。"}
            </Text>
          </View>
          <View
            style={{
              gap: t.gap.inline,
              alignItems: compact() ? "center" : "flex-start",
              flexDirection: compact() ? "column" : "row",
              flexWrap: "wrap",
            }}
          >
            <If when={archived > 0}>
              <Action
                id="restore-list"
                label={"查看已归档的 " + archived + " 本教材"}
                variant="primary"
                onPress={props.browse}
              />
            </If>
            <If when={loose}>
              <Action
                id="browse-loose"
                label={"查看 " + loose + " 份副本"}
                variant={archived ? "secondary" : "primary"}
                onPress={props.loose}
              />
            </If>
            <Action
              id="add-book"
              label="选择教材文件"
              variant={archived || loose ? "quiet" : "primary"}
              onPress={props.choose}
            />
            <If
              when={!archived && included.length > 0}
              else={<Action id="path-import" label="粘贴文件路径" onPress={props.path} />}
            >
              <Action
                id="included"
                variant="secondary"
                label={
                  included.length === 1
                    ? "打开《" + filename(included[0]).slice(0, -7) + "》"
                    : "浏览随附教材"
                }
                onPress={bundled}
              />
            </If>
          </View>
          <If when={!!props.index.extraCopies}>
            <RecoverCopies recover={props.recover} />
          </If>
          <If when={!archived && included.length > 0}>
            <Action id="path-import" label="粘贴文件路径" onPress={props.path} />
          </If>
        </View>
      </View>
    </Frame>
  );
}

function filename(value: string) {
  return value.split("/").at(-1) ?? value;
}
function Summary(props: { entry: Edition; index: Index }) {
  const b = props.entry;
  return (
    <View style={{ gap: t.gap.block }}>
      <View class="flex-row items-center" style={{ gap: t.gap.action }}>
        <View class="flex-1" style={{ gap: t.gap.inline }}>
          <Heading title={b.title} />
          <If when={!!b.subtitle}>
            <Note>{b.subtitle}</Note>
          </If>
          <Label>{editionHint(b, props.index)}</Label>
        </View>
        <If when={!compact()}>
          <Jacket secondary={secondary(b.key, props.index)} />
        </If>
      </View>
      <Text style={{ ...type().body, color: ink("body") }}>
        {b.lectures +
          " 节讲义，" +
          b.concepts +
          " 个知识点" +
          (b.questions ? "，" + b.questions + " 道题" : "")}
      </Text>
      <If when={b.limited > 0}>
        <Note>{b.limited + " 处扩展无法在此设备上运行，将显示静态讲解。"}</Note>
      </If>
    </View>
  );
}

function DataFolder(props: { root: string; back: () => void }) {
  return (
    <Frame back={props.back} backLabel="教材库">
      <Heading title="本机数据" />
      <LocalPath reveal={() => Desktop.revealLibrary()} root={props.root} />
      <View style={{ gap: t.gap.inline }}>
        <Lead>教材文件</Lead>
        <Note>Library 存放已添加的 .lectio 副本，包括已归档的教材。</Note>
      </View>
      <View style={{ gap: t.gap.inline }}>
        <Lead>个人学习记录</Lead>
        <Note>Vault 存放进度、作答、草稿与偏好。备份前请关闭 Lectio，将两个文件夹一起复制。</Note>
      </View>
    </Frame>
  );
}

function RecoverCopies(props: { recover: () => void }) {
  const explain = signal(false);
  return (
    <View style={{ gap: t.gap.inline }}>
      <If
        when={explain()}
        else={
          <View class="self-start">
            <Action
              id="locate-missing"
              label="找回未登记的本机教材"
              variant="secondary"
              onPress={() => explain.set(true)}
            />
          </View>
        }
      >
        <Note>将核对本机副本，把验证通过的教材补回书库。原有教材和学习记录会保留。</Note>
        <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
          <Action id="add-missing" label="核对并补回" variant="primary" onPress={props.recover} />
          <Action id="skip-missing" label="取消" onPress={() => explain.set(false)} />
        </View>
      </If>
    </View>
  );
}

function Manager(props: {
  loose: () => void;
  notice: string;
  recover: () => void;
  index: Index;
  choose: () => void;
  path: () => void;
  open: (e: Edition) => void;
  details: (e: Edition) => void;
  close?: () => void;
  showFiles: () => void;
  browse: () => void;
  archived: boolean;
  selectArchived: (v: boolean) => void;
  filterText: string;
  onFilter: (v: string) => void;
}) {
  const query = () => props.filterText;
  const rows = () =>
    props.index.books.filter(
      (b) =>
        b.archived === props.archived &&
        [b.title, b.author, b.subtitle, b.version, b.id]
          .join(" ")
          .toLowerCase()
          .includes(query().trim().toLowerCase()),
    );
  const archive = () => props.index.books.some((v) => v.archived);
  return (
    <Frame
      back={props.close}
      tools={<Action id="add-book" label="添加教材" variant="secondary" onPress={props.choose} />}
    >
      <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
        <Heading title={props.archived ? "已归档" : "教材库"} />
        <If when={archive() || props.archived}>
          <Action
            id="show-archive"
            label={props.archived ? "在读教材" : "已归档"}
            onPress={() => {
              props.onFilter("");
              props.selectArchived(!props.archived);
            }}
          />
        </If>
      </View>
      <If when={!!props.notice}>
        <View accessibilityLiveRegion="polite">
          <Note>{props.notice}</Note>
        </View>
      </If>
      <If when={!!props.index.extraCopies}>
        <RecoverCopies recover={props.recover} />
      </If>
      <If when={!props.archived && props.index.looseCopies?.length}>
        <View class="self-start">
          <Action
            id="browse-loose"
            label={"查看本机未登记的 " + props.index.looseCopies?.length + " 份副本"}
            onPress={props.loose}
          />
        </View>
      </If>
      <If when={props.index.books.length > 4}>
        <View class="flex-row">
          <SearchBox
            id="filter-books"
            value={query()}
            change={(v) => props.onFilter(v)}
            placeholder="书名、作者、版本或标识"
            label="查找教材"
            ready={() => {}}
            submit={() => {
              if (rows().length === 1) props.open(rows()[0]);
            }}
          />
        </View>
      </If>
      <If when={!rows().length}>
        <Note>
          {query()
            ? "没有匹配的教材。"
            : props.archived
              ? "暂无归档教材。"
              : "从本机添加一本教材，或从归档中恢复。"}
        </Note>
      </If>
      <Lines>
        <Each of={rows()} key={(b) => b.key}>
          {(item, i) => (
            <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
              <View class="flex-1">
                <Line
                  id={"volume-" + i()}
                  title={item().title}
                  hint={editionHint(item(), props.index)}
                  cover={secondary(item().key, props.index)}
                  prominent
                  selected={props.index.selected === item().key}
                  onPress={() => props.open(item())}
                />
              </View>
              <Action
                id={"manage-" + i()}
                label="管理"
                accessibilityLabel={"管理《" + item().title + "》"}
                onPress={() => props.details(item())}
              />
            </View>
          )}
        </Each>
      </Lines>
      <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
        <Action id="path-import" label="粘贴文件路径" onPress={props.path} />
        <If when={!!props.index.included?.length}>
          <Action id="browse-included" label="随附教材" onPress={props.browse} />
        </If>
        <Action id="show-files" label="本机数据" onPress={props.showFiles} />
      </View>
    </Frame>
  );
}

export function DesktopApp() {
  const rail = { y: 0 };
  const catalog = signal<Index>({ books: [], root: "", selected: null, preferences: null });
  const volume = signal<Volume | null>(null);
  const inMemory = signal(false);
  const page = signal<Page>("loading");
  const busy = signal("正在打开教材库…");
  const preview = signal<Preview | null>(null);
  const edition = signal<Edition | null>(null);
  const path = signal("");
  const failure = signal("");
  const opening = signal<Edition | null>(null);
  const repair = signal<Edition | null>(null);
  const collision = signal<Edition | null>(null);
  const unlisted = signal(false);
  const recovery = signal(false);
  const recovered = signal("");
  const unavailable = () => recovery() || (!catalog().root && writing());
  // Only the native store's edition path is eligible for one-click copy.
  const recordPath = () => /\n(Vault\/packages\/[0-9a-f]{64})$/.exec(failure())?.[1];
  const writing = () => /^(书库副本|书库索引|学习记录|学习目录)/.test(failure()) && !repair();
  let retry: (() => void) | undefined;
  // A second release at the same place must not activate the first chapter
  // of the new volume. Do not block clicking other controls or typing.
  let pointer: { x: number; y: number } | undefined;
  const guard = signal<{ x: number; y: number } | undefined>(undefined);
  function protect() {
    if (!pointer || inputModality() !== "pointer") return;
    const here = pointer;
    guard.set(here);
    setTimeout(() => {
      if (guard() === here) guard.set(undefined);
    }, 2 * t.motion.normal);
  }
  function resetTarget() {
    opening.set(null);
    repair.set(null);
    retry = undefined;
  }

  const errorDetails = signal(false);
  const priorVersions = () => {
    const p = preview();
    const index = catalog();
    if (p?.action !== "add") return [];
    const candidates = index.books.filter(
      (b) => b.id === p.entry.id && b.version !== p.entry.version && !b.archived,
    );
    const current = volume()?.key ?? index.selected;
    return candidates.sort((a, b) => Number(b.key === current) - Number(a.key === current));
  };
  const priorVersion = () => priorVersions()[0];
  const distinguish = () => {
    const b = preview()?.entry;
    return b && catalog().books.some((other) => other.title === b.title && other.id !== b.id);
  };
  let looseOrigin: Page = "intro";
  function browseLoose() {
    looseOrigin = page();
    page.set("loose");
  }
  let includedOrigin: Page = "intro";
  function offerSources() {
    if (!catalog().included?.length) {
      void choose();
      return;
    }
    resetTarget();
    page.set("sources");
  }
  function browseIncluded() {
    includedOrigin = page();
    page.set("included");
  }
  const archived = signal(false);
  const filterText = signal("");
  const drag = signal(false);
  let origin: Page = "intro";
  const hasBooks = () => catalog().books.some((e) => !e.archived);
  const base = (): Page => (volume() ? "active" : hasBooks() ? "books" : "intro");
  const notice = signal("");
  function manage() {
    notice.set("");
    filterText.set("");
    resetTarget();
    archived.set(false);
    page.set("books");
  }
  function back() {
    if (page() === "loading" || page() === "active" || (page() === "error" && unavailable())) return;
    resetTarget();
    if (page() === "sources") page.set(base());
    else if (page() === "loose") page.set(looseOrigin);
    else if (page() === "included") page.set(includedOrigin);
    else if (page() === "info" || page() === "data") page.set("books");
    else if (page() === "books") page.set(base());
    else page.set(origin);
  }
  function fail(e: unknown) {
    errorDetails.set(false);
    const message = (e instanceof Error ? e.message : String(e)).replace(/^Error: /, "");
    if (/^书库副本已损坏|教材与书库登记不符/.test(message) && opening()) repair.set(opening());
    if (/^书库索引(损坏|缺失)/.test(message)) recovery.set(true);
    const marker = /^EDITION_CONFLICT ([a-f0-9]{64})\n/.exec(message);
    collision.set(marker ? (catalog().books.find((b) => b.key === marker[1]) ?? null) : null);
    const pendingCopy = /^UNREGISTERED_CONFLICT ([a-f0-9]{64})\n/.exec(message);
    unlisted.set(!!pendingCopy);
    failure.set(message.slice((pendingCopy ?? marker)?.[0].length ?? 0));
    page.set("error");
  }
  async function run(label: string, work: () => Promise<void>) {
    if (busy()) return;
    batch(() => {
      busy.set(label);
      page.set("loading");
    });
    try {
      await work();
    } catch (e) {
      fail(e);
    } finally {
      busy.set("");
    }
  }
  function switchTo(b: Edition, home: boolean) {
    open(b.key, home ? "shelf" : "tab");
  }
  async function load(k: string, position: Location, temporary = false) {
    opening.set(catalog().books.find((b) => b.key === k) ?? null);
    retry = () => open(k, position);
    const active = await activate(
      k,
      {
        root: catalog().root,
        catalog,
        manage,
        add: offerSources,
        switchTo,
        onTemporary: () => inMemory.set(true),
        rail,
        reveal: () => Desktop.revealLibrary(),
      },
      position,
      temporary,
    );
    batch(() => {
      resetTarget();
      inMemory.set(temporary);
      volume.set(active);
      if (!temporary) catalog.set({ ...catalog(), selected: k });
      page.set("active");
    });
  }
  function open(k: string, position: Location) {
    protect();
    resetTarget();
    origin = "books";
    path.set("");
    void run("正在打开教材…", () => load(k, position));
  }
  function restoreLibrary() {
    void run("正在核对本机教材…", async () => {
      const result = await Desktop.restoreLibrary();
      if (!recovery()) {
        const index = JSON.parse(await Desktop.catalog()) as Index;
        batch(() => {
          catalog.set(index);
          manage();
          notice.set(result);
        });
        return;
      }
      recovered.set(result);
      page.set("error");
    });
  }
  function start() {
    recovery.set(false);
    recovered.set("");
    resetTarget();
    retry = start;
    origin = "intro";
    void run("正在打开教材库…", async () => {
      const index = JSON.parse(await Desktop.catalog()) as Index;
      catalog.set(index);
      const prefs = index.preferences;
      if (prefs) {
        setColorScheme(prefs.appearance);
        setFontScale(prefs.scale === 1 ? "system" : prefs.scale);
        quietMotion.set(prefs.quiet);
      }
      if (index.selected && index.books.some((e) => e.key === index.selected && !e.archived)) {
        origin = "books";
        await load(index.selected, "resume");
      } else page.set(base());
    });
  }
  function enterPath() {
    if (page() !== "error") {
      origin = page();
      path.set("");
    }
    page.set("path");
  }
  function inspect(file: string, expected?: string) {
    if (page() !== "error" && page() !== "path" && page() !== "preview") origin = page();
    path.set(file);
    void run("正在检查教材…", async () => {
      retry = () => inspect(file, expected);
      const local = localPath(file);
      const data = JSON.parse(await Desktop.inspectFile(local)) as Preview;
      if (expected && data.entry.key !== expected) throw Error("本机副本有变动。请返回教材库重新核对。");
      if (repair() && (data.entry.key !== repair()!.key || data.action !== "repair"))
        throw Error("这不是要修复的原件。请选择对应版次的原文件，或返回教材库打开其他教材。");
      preview.set({ ...data, file: local });
      page.set("preview");
    });
  }
  let choosing = false;
  async function choose() {
    if (choosing || busy()) return;
    choosing = true;
    try {
      const file = await FileDialog.openFile({
        title: repair() ? "选择教材原件" : "添加教材",
        buttonLabel: "查看教材",
        filters: [{ name: "Lectio 教材", extensions: ["lectio"] }],
      });
      if (file) inspect(file);
    } catch (e) {
      if (page() !== "error") origin = page();
      fail(e);
    } finally {
      choosing = false;
    }
  }
  function confirm(p: Preview) {
    if (repair() && (p.action !== "repair" || p.entry.key !== repair()!.key)) return;
    protect();
    retry = () => confirm(p);
    void run("正在添加教材…", async () => {
      opening.set(catalog().books.find((b) => b.key === p.entry.key) ?? null);
      catalog.set(JSON.parse(await Desktop.addFile(p.file, p.entry.key, p.confirmation ?? p.action)));
      origin = "books";
      await load(p.entry.key, "shelf");
    });
  }
  function toggleArchive(entry: Edition) {
    retry = () => toggleArchive(entry);
    origin = "books";
    void run("正在更新教材库…", async () => {
      catalog.set(JSON.parse(await Desktop.archiveBook(entry.key, !entry.archived)));
      if (volume()?.key === entry.key && !entry.archived) volume.set(null);
      archived.set(false);
      page.set("books");
    });
  }
  function drop(uris: string[]) {
    drag.set(false);
    if (
      busy() ||
      choosing ||
      (page() === "error" && unavailable()) ||
      volume()?.storage.canSwitch?.() === false
    )
      return;
    try {
      inspect(fileFromDrop(uris));
    } catch (e) {
      if (page() !== "error" && page() !== "preview") origin = page();
      path.set("");
      fail(e);
    }
  }
  busy.set("");
  start();

  return (
    <View
      testID="desktop"
      class="flex-1"
      style={{ backgroundColor: ink("canvas") }}
      onMouseMove={(e) => {
        pointer = e.pagePosition;
      }}
      onMouseUp={(e) => {
        pointer = e.pagePosition;
      }}
      onFileDrop={(e) => drop(e.uris)}
      onFileDragEnter={() => drag.set(true)}
      onFileDragLeave={() => drag.set(false)}
    >
      <If when={page() !== "active"}>
        {() => {
          keymap.bind("escape", back, { when: "always", overFocused: true });
          return <></>;
        }}
      </If>
      <If when={page() === "active" && !!volume()}>
        <If when={inMemory()}>
          <View
            class="flex-row items-center justify-between"
            style={{ backgroundColor: ink("selected"), paddingHorizontal: t.space[16], gap: t.gap.inline }}
          >
            <Text style={{ ...t.type.control, flexShrink: 1, color: ink("title") }}>
              临时阅读，本次不保存
            </Text>
            <Action
              id="stop-temporary"
              label="退出"
              onPress={() => {
                manage();
                volume.set(null);
              }}
            />
          </View>
        </If>
        <Library books={[volume()!.book]} storage={volume()!.storage} />
      </If>
      <If when={page() === "loading"}>
        <View class="flex-1 items-center justify-center">
          <Label>{busy()}</Label>
        </View>
      </If>
      <If when={page() === "intro"}>
        <Welcome
          loose={browseLoose}
          recover={restoreLibrary}
          choose={choose}
          path={enterPath}
          index={catalog()}
          library={catalog().books.length ? manage : undefined}
          inspect={inspect}
          browse={() => {
            if (catalog().books.length) {
              archived.set(true);
              page.set("books");
            } else browseIncluded();
          }}
        />
      </If>
      <If when={page() === "sources"}>
        <Frame back={back}>
          <Heading title="添加教材" />
          <View class="items-start">
            <Action id="choose-file" label="选择教材文件" variant="primary" onPress={choose} />
            <Action id="path-import" label="粘贴文件路径" onPress={enterPath} />
          </View>
          <View style={{ gap: t.gap.label }}>
            <Lead>随附教材</Lead>
            <Lines>
              {catalog().included?.map((file, i) => (
                <Line id={"included-" + i} title={filename(file)} trailing onPress={() => inspect(file)} />
              ))}
            </Lines>
          </View>
        </Frame>
      </If>
      <If when={page() === "loose"}>
        <Frame back={back}>
          <Heading title="本机教材副本" />
          <Note>
            没有找到这些教材的学习目录。若要保留进度，请先关闭应用，从备份恢复
            Vault。也可以选择一本教材从头开始。
          </Note>
          <Lines>
            {catalog().looseCopies?.map(({ entry, file }, i) => (
              <Line
                id={"copy-" + i}
                title={entry.title}
                hint={entry.author + "　" + entry.version + "　" + entry.key.slice(0, 12)}
                trailing
                onPress={() => inspect(file, entry.key)}
              />
            ))}
          </Lines>
          <LocalPath reveal={() => Desktop.revealLibrary()} root={catalog().root} />
        </Frame>
      </If>
      <If when={page() === "included"}>
        <Frame back={back}>
          <Heading title="随附教材" />
          <Lines>
            {catalog().included?.map((file, i) => (
              <Line id={"included-" + i} title={filename(file)} trailing onPress={() => inspect(file)} />
            ))}
          </Lines>
        </Frame>
      </If>
      <If when={page() === "books"}>
        <Manager
          loose={browseLoose}
          notice={notice()}
          recover={restoreLibrary}
          browse={browseIncluded}
          index={catalog()}
          choose={choose}
          path={enterPath}
          close={volume() || !hasBooks() ? back : undefined}
          archived={archived()}
          filterText={filterText()}
          onFilter={(v) => filterText.set(v)}
          selectArchived={(v) => archived.set(v)}
          open={(b) => {
            if (b.archived) {
              edition.set(b);
              page.set("info");
            } else {
              open(b.key, "shelf");
            }
          }}
          details={(b) => {
            edition.set(b);
            page.set("info");
          }}
          showFiles={() => page.set("data")}
        />
      </If>
      <If when={page() === "data"}>
        <DataFolder root={catalog().root} back={back} />
      </If>
      <If when={page() === "path"}>
        <Frame back={back}>
          <Heading title="从路径添加" />
          <View
            style={{ ...motion(), paddingHorizontal: t.space[12], backgroundColor: ink("experiment") }}
            focusWithinStyle={{ boxShadow: ring() }}
          >
            <Input
              testID="file-path"
              value={path()}
              accessibilityLabel="教材文件绝对路径"
              placeholder="/…/教材.lectio"
              autoFocus
              onChange={(e) => path.set(e.value)}
              onSubmit={() => {
                if (path().trim()) inspect(path().trim());
              }}
              style={{
                ...t.type.nav,
                color: ink("title"),
                minHeight: t.hit.touch,
                placeholderColor: ink("secondary"),
                caretColor: ink("action"),
              }}
            />
          </View>
          <View class="self-start">
            <Action
              id="inspect-path"
              label="查看教材"
              variant="primary"
              disabled={!path().trim()}
              onPress={() => inspect(path().trim())}
            />
          </View>
        </Frame>
      </If>
      <If when={page() === "preview" && !!preview()}>
        <Frame back={back} backLabel="取消">
          <Label>
            {
              {
                open: "已在教材库",
                restore: "已在归档中",
                add: "添加教材",
                repair: "修复教材副本",
                recover: "切换本机副本",
                recoverRepair: "修复并切换本机副本",
              }[preview()!.action]
            }
          </Label>
          <Summary index={catalog()} entry={preview()!.entry} />
          <If when={distinguish() && !!priorVersion()}>
            <Label>{"教材标识　" + preview()!.entry.id}</Label>
          </If>
          <Note>
            {
              {
                open: "打开时会核对本机学习记录。原文件不会被替换。",
                restore: "恢复后沿用原来的学习记录。",
                add: preview()!.copyOnly
                  ? "本机有相同的教材副本，但没有找到学习记录。如果以前学过，请先取消并检查 Vault 备份。"
                  : priorVersion()
                    ? "将添加 " +
                      preview()!.entry.version +
                      "。若本机已有这个版本的记录，会接着学。其他版本和记录都会保留。"
                    : "教材会复制到本机，原文件保持不变。",
                repair: "将重新复制原文件，保留之前的副本和学习记录。",
                recover: "同一版有两份不同的文件。切换后打开所选副本自己的记录，两份记录都保留，互不合并。",
                recoverRepair: "所选副本需要修复。确认后会从原件修复并切换。保留两份教材各自的学习记录。",
              }[preview()!.action]
            }
          </Note>
          <If when={preview()!.previous}>
            {(old) => (
              <View style={{ gap: t.gap.label }}>
                <Label>
                  {"当前文件指纹　" + old().key.slice(0, 12) + (old().archived ? "（已归档）" : "")}
                </Label>
                <Label>{"所选文件指纹　" + preview()!.entry.key.slice(0, 12)}</Label>
                <Note>要切换回来，重新添加当前指纹对应的原件。</Note>
              </View>
            )}
          </If>
          <View style={{ alignItems: compact() ? "stretch" : "flex-start" }}>
            <Action
              id="confirm-import"
              variant="primary"
              label={
                {
                  add: preview()!.copyOnly ? "从头开始" : "添加并打开",
                  restore: "恢复并打开",
                  repair: "修复并打开",
                  recover: "切换并打开",
                  recoverRepair: "修复并切换",
                  open: "打开教材",
                }[preview()!.action]
              }
              onPress={() => confirm(preview()!)}
            />
            <Each of={priorVersions().slice(0, 3)} key={(b) => b.key}>
              {(old, i) => (
                <Action
                  id={i() === 0 ? "prior-version" : "prior-version-" + i()}
                  label={"继续使用 " + old().version}
                  onPress={() => open(old().key, "resume")}
                />
              )}
            </Each>
            <If when={priorVersions().length > 3}>
              <Action
                id="older-versions"
                label="查看所有版本"
                onPress={() => {
                  filterText.set(preview()!.entry.id);
                  archived.set(false);
                  page.set("books");
                }}
              />
            </If>
          </View>
        </Frame>
      </If>
      <If when={page() === "info" && !!edition()}>
        <Frame back={back}>
          <Summary index={catalog()} entry={edition()!} />
          <View style={{ gap: t.gap.inline }}>
            <Label>教材标识</Label>
            <View selectable>
              <Note>{edition()!.id}</Note>
            </View>
          </View>
          <Note>
            {edition()!.archived
              ? "恢复到教材库后，可以从原位置继续学习。"
              : "归档后从在读列表移出，教材文件和学习记录都会保留。"}
          </Note>
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <If when={!edition()!.archived}>
              <Action
                id="activate-book"
                variant="primary"
                label="打开教材"
                onPress={() => open(edition()!.key, "shelf")}
              />
            </If>
            <Action
              id="archive-book"
              variant="secondary"
              label={edition()!.archived ? "移回教材库" : "归档教材"}
              onPress={() => toggleArchive(edition()!)}
            />
          </View>
        </Frame>
      </If>
      <If when={page() === "error" && unavailable()}>
        <Frame>
          <Heading
            title={recovered() ? "教材库已恢复" : recovery() ? "需要恢复教材库" : "暂时无法打开教材库"}
          />
          <View style={{ gap: t.gap.inline }}>
            <Note>{recovered() || describeError(failure())}</Note>
            <If when={recovery() && !recovered()}>
              <Note>恢复只会更新书库索引，教材和学习记录保持原样。</Note>
            </If>
          </View>
          <View class="flex-row flex-wrap" style={{ gap: t.gap.action }}>
            <If when={recovery() && !recovered()}>
              <Action id="recover-library" label="恢复教材库" variant="primary" onPress={restoreLibrary} />
            </If>
            <Action
              id="retry-write"
              label={recovered() ? "继续" : "重试"}
              variant={recovery() && !recovered() ? "secondary" : "primary"}
              onPress={start}
            />
          </View>
          <If when={!recovered()}>
            <View style={{ gap: t.gap.inline }}>
              <Lead>本机数据</Lead>
              {() => {
                try {
                  return <LocalPath reveal={() => Desktop.revealLibrary()} root={Desktop.dataPath()} />;
                } catch {
                  return <Note>请检查应用数据目录的读写权限。</Note>;
                }
              }}
            </View>
          </If>
        </Frame>
      </If>
      <If when={page() === "error" && !unavailable()}>
        <Frame back={back}>
          <Heading title={repair() ? "需要教材原件" : writing() ? "操作未完成" : "无法打开"} />
          <If when={opening()}>
            {(b) => (
              <View style={{ gap: t.gap.inline }}>
                <Lead>{b().title}</Lead>
                <Label>{b().version + "　" + b().id}</Label>
              </View>
            )}
          </If>
          <View style={{ gap: t.gap.inline }}>
            <If when={!!path()}>
              <Label>{filename(path())}</Label>
            </If>
            <View selectable>
              <Note>{describeError(failure())}</Note>
            </View>
          </View>
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <If when={unlisted()}>
              <Action id="resolve-unlisted" label="核对并补回" variant="primary" onPress={restoreLibrary} />
            </If>
            <If when={!!collision()}>
              <Action
                id="open-existing"
                label={collision()?.archived ? "查看归档原书" : "打开原书"}
                variant="primary"
                onPress={() => {
                  const b = collision();
                  if (!b) return;
                  if (b.archived) {
                    edition.set(b);
                    archived.set(true);
                    page.set("info");
                  } else open(b.key, "resume");
                }}
              />
            </If>
            <If
              when={writing() && !!retry}
              else={
                <>
                  <Action
                    id="retry-picker"
                    label={repair() ? "选择原件" : "重新选择"}
                    variant={collision() ? "secondary" : "primary"}
                    onPress={choose}
                  />
                  <Action id="path-import" label={path() ? "修改路径" : "粘贴路径"} onPress={enterPath} />
                </>
              }
            >
              <Action id="retry-write" label="重试" variant="primary" onPress={() => retry?.()} />
            </If>
            <If when={repair() && !!catalog().included?.length}>
              <Action id="repair-included" label="从随附教材中选择" onPress={browseIncluded} />
            </If>
            <Action id="go-books" label="教材库" onPress={manage} />
          </View>
          <If
            when={
              !!recordPath() &&
              !!opening() &&
              !opening()?.archived &&
              recordPath() === "Vault/packages/" + opening()?.key
            }
          >
            <View style={{ gap: t.gap.label }} class="items-start">
              <Note>可先打开完好的教材。本次进度和答题只保留到离开，不写入个人记录。</Note>
              <Action
                id="temporary-read"
                label="临时阅读"
                variant="secondary"
                onPress={() => {
                  const b = opening();
                  if (!b) return;
                  origin = "books";
                  void run("正在核验教材…", () => load(b.key, "shelf", true));
                }}
              />
            </View>
          </If>
          <If when={writing() && !!catalog().root}>
            <LocalPath
              nested={!!recordPath()}
              root={catalog().root + (recordPath() ? "/" + recordPath() : "")}
              reveal={() => Desktop.revealLibrary()}
            />
          </If>
          <If when={!recordPath() && describeError(failure()) !== failure()}>
            <View style={{ gap: t.gap.inline, alignItems: "flex-start" }}>
              <Action
                id="error-details"
                expanded={errorDetails()}
                label={errorDetails() ? "收起详情" : "错误详情"}
                onPress={() => errorDetails.set(!errorDetails())}
              />
              <If when={errorDetails()}>
                <View selectable>
                  <Note>{failure()}</Note>
                </View>
              </If>
            </View>
          </If>
        </Frame>
      </If>
      <If when={guard() && page() === "active"}>
        <View
          accessible={false}
          focusable={false}
          onPress={() => {}}
          style={{
            position: "absolute",
            width: t.space[32],
            height: t.space[32],
            left: (guard()?.x ?? 0) - t.space[16],
            top: (guard()?.y ?? 0) - t.space[16],
          }}
        />
      </If>
      <If when={drag()}>
        <View
          class="absolute inset-0 items-center justify-center"
          style={{ backgroundColor: ink("selected") }}
        >
          <Lead>松开以查看教材</Lead>
        </View>
      </If>
    </View>
  );
}
