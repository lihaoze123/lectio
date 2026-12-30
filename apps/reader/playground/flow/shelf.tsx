// The books of the reader, one to a line. The one being read stays on top.
import { Image, Scroll, Text, View, colorScheme, createAnimatedValue, cleanup, signal } from "nsh";
import { Row, Rows, pad } from "../../src/ui/design/row";
import { Ask, Menu, type Item, type Question } from "../../src/ui/design/floating";
import { IconTap, Tap } from "../../src/ui/design/tap";
import { Action } from "../../src/ui/design/button";
import { press, reveal } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, hit, ink, reduced, t, tint, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import type { Book } from "./outline";
import { covered } from "./dock";
import { Caption, Column, Panel, Title, inset, nav, panelPad, tail, top, wide } from "./parts";
import { Settings } from "./settings";

// A book without a picture keeps one color for good.
const papers = Object.values(t.fifo.pages);
const paperOf = (book: Book) => papers[[...book.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0) % papers.length];

// Its name stands beside it, so the cover drawn by the app carries only the first letter.
function Cover(props: { book: Book; small?: boolean }) {
  const { book } = props;
  const paper = paperOf(book);
  const dark = () => colorScheme() === "dark";
  const width = () => (props.small ? t.space[48] : compact() ? t.space[24] * 3 : t.space[32] * 3);
  const face = () => ({
    width: width(),
    height: (width() * 4) / 3,
    borderRadius: t.radius.control,
    borderCurve: "continuous" as const,
  });
  return (
    <View accessible={false} style={{ ...face(), overflow: "hidden" }}>
      <If
        when={!!book.cover}
        else={
          <View class="flex-1 flex-row" style={{ backgroundColor: dark() ? paper.darkPaper : paper.paper }}>
            <View style={{ width: t.space[8], backgroundColor: tint("divider") }} />
            <View class="flex-1 items-center justify-center">
              <Text style={{ ...(props.small ? type().heading : tool.digit), color: dark() ? paper.darkInk : paper.ink }}>{[...book.title][0]}</Text>
            </View>
          </View>
        }
      >
        <Image src={book.cover!} accessible={false} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </If>
      <View
        class="absolute left-0 top-0"
        style={{ ...face(), pointerEvents: "none", boxShadow: "inset 0 0 0 " + t.optical.step + "px " + tint("divider") }}
      />
    </View>
  );
}

// One book, drawn the same on the shelf and where another one is picked.
function BookButton(props: { flow: Flow; book: Book; id: string; small?: boolean; onPress: () => void }) {
  const { flow, book } = props;
  const note = () => flow.place(book) ?? "还没开始";
  const now = () => flow.book() === book;
  return (
    <Tap
      id={props.id + "-" + book.id}
      label={[book.title, now() ? "正在学" : "", note()].filter(Boolean).join("，")}
      onPress={props.onPress}
      corner={t.radius.panel}
      class="flex-row items-center"
      style={{
        padding: props.small ? t.space[8] : pad(),
        // Room for what lies at the end of the line.
        paddingRight: props.small ? t.space[12] : hit(t.component.button.height) + 2 * pad(),
        gap: t.space[16],
      }}
    >
      <Cover book={book} small={props.small} />
      <View class="flex-1" style={{ gap: t.gap.label }}>
        <View class="flex-row flex-wrap items-center" style={{ columnGap: t.space[12] }}>
          <Text style={{ ...tool.prompt, color: ink("title") }}>{book.title}</Text>
          <If when={now()}>
            <Text style={{ ...t.type.nav, color: ink("onSelected") }}>正在学</Text>
          </If>
        </View>
        <Caption>{note()}</Caption>
      </View>
    </Tap>
  );
}

// Another book, or a new one, without leaving the map.
export function PickBook(props: { flow: Flow; busy: boolean; bring: () => void; close: () => void }) {
  const { flow } = props;
  return (
    <View style={{ padding: t.space[8], gap: t.space[4] }}>
      <Each of={flow.shelf()} key={(b) => b.id}>
        {(b) => (
          <BookButton
            small
            id="book"
            flow={flow}
            book={b()}
            onPress={() => {
              const to = b();
              props.close();
              if (to !== flow.book()) flow.switchTo(to);
            }}
          />
        )}
      </Each>
      <Tap
        id="import"
        label={props.busy ? "正在导入" : "导入教材"}
        disabled={props.busy}
        onPress={props.bring}
        corner={t.radius.panel}
        class="flex-row items-center"
        style={{
          minHeight: t.hit.touch,
          // Not one of the books: further from them than they are from each other.
          marginTop: t.space[8],
          paddingHorizontal: t.space[8],
          gap: t.space[16],
        }}
      >
        <View class="items-center" style={{ width: t.space[48] }}>
          <SymbolIcon name="add" />
        </View>
        <Text style={{ ...tool.content, color: ink(props.busy ? "secondary" : "title") }}>{props.busy ? "正在导入" : "导入教材"}</Text>
      </Tap>
    </View>
  );
}

function BookLine(props: { flow: Flow; book: Book; fresh: boolean; more: () => void; deeds: Item[][] }) {
  const { flow, book } = props;
  const shown = createAnimatedValue(props.fresh && !reduced() ? 0 : 1);
  if (props.fresh && !reduced()) void shown.timing(1, reveal(true));
  const dots = (press: () => void) => (
    <IconTap popup id={"more-" + book.id} name="more" label={"《" + book.title + "》的更多操作"} onPress={press} />
  );
  return (
    <View testID={"line-" + book.id} style={{ opacity: shown }}>
      <BookButton id="open" flow={flow} book={book} onPress={() => flow.switchTo(book)} />
      <View class="absolute top-0 bottom-0 justify-center" style={{ right: pad(), pointerEvents: "box-none" }}>
        <If when={wide()} else={dots(props.more)}>
          <Menu align="end" minWidth={t.space[48] * 4} trigger={dots(() => {})} groups={props.deeds} />
        </If>
      </View>
    </View>
  );
}

const lost = "进度、做题和复习记录都会清空，不能恢复。";
const slow = 2500;
// Every place that brings a book in says the same while it waits, and when it fails.
export function importer(flow: Flow) {
  const question = signal<Question | undefined>(undefined);
  const open = signal(false);
  const fresh = signal<Book | undefined>(undefined);
  const busy = signal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  function take() {
    busy.set(false);
    fresh.set(flow.bring());
    if (!fresh()) say({ title: "没有更多教材了", body: "正式的应用会打开系统的选文件窗口。样张只备了三本书，都在书架上了。" });
  }
  function bring() {
    if (busy()) return;
    if (flow.files() === "bad")
      return say({ title: "这本教材打不开", body: "文件不完整，可能没有下载完。请重新下载，或请作者再发一次。", act: "换一个文件", run: () => {} });
    if (flow.files() === "fine") return take();
    busy.set(true);
    timer = setTimeout(take, slow);
  }
  return { fresh, bring, busy, Notice: () => <Ask open={open()} question={question()} close={() => open.set(false)} /> };
}

// Without a book there is nothing to learn from yet.
export function NoBooks(props: { flow: Flow }) {
  const { bring, busy, Notice } = importer(props.flow);
  return (
    <View class="flex-1 items-center justify-center" testID="no-books" style={{ padding: inset(), gap: t.space[24] }}>
      <View class="items-center" style={{ gap: t.space[8] }}>
        <Title>还没有教材</Title>
        <Caption>导入一本 .lectio 教材就可以开始学。</Caption>
      </View>
      <Action id="import-first" variant="primary" disabled={busy()} label={busy() ? "正在导入" : "导入教材"} onPress={bring} />
      <Notice />
    </View>
  );
}

export function ShelfTab(props: { flow: Flow; exit?: () => void }) {
  const { flow } = props;
  const chosen = signal<Book | undefined>(undefined);
  const listed = signal(false);
  const asking = signal(false);
  const question = signal<Question | undefined>(undefined);
  const { fresh, bring, busy, Notice } = importer(flow);
  const ask = (q: Question) => {
    listed.set(false);
    question.set(q);
    asking.set(true);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const write = (book: Book, file: string) => () => {
    const done = () => ask({ title: "导出《" + book.title + "》", body: "正式的应用会让你选存到哪里，然后写出" + file + "。样张不写文件。" });
    if (flow.files() === "fine") return done();
    if (flow.files() === "bad")
      return ask({ title: "没能导出《" + book.title + "》", body: "存放的位置空间不够。腾出一些空间，或换个位置再试。", act: "换个位置", run: () => {} });
    ask({ title: "正在导出《" + book.title + "》", body: "书越大，等得越久。", wait: true });
    timer = setTimeout(done, slow);
  };
  const begun = (book: Book) => flow.place(book) !== undefined;
  const deeds = (book: Book): Item[][] => [
    [
      { id: "export-lectio", title: "导出 .lectio", run: write(book, "一个 .lectio 文件") },
      { id: "export-page", title: "导出网页", run: write(book, "一个网页文件") },
      { id: "export-pdf", title: "导出 PDF", run: write(book, " PDF") },
    ],
    [
      ...(begun(book) ? [{
        id: "clear",
        title: "清除学习记录",
        run: () =>
          ask({
            title: "清除《" + book.title + "》的学习记录？",
            body: lost,
            act: "清除记录",
            danger: true,
            run: () => flow.clear(book),
          }),
      }] : []),
      {
        id: "remove",
        title: "移除这本书",
        run: () =>
          ask({
            title: "移除《" + book.title + "》？",
            body: begun(book) ? "学习记录会留着，再导入就能继续学。" : "以后想学，可以再导入。",
            act: "移除",
            also: begun(book) ? { title: "同时清除学习记录", warning: lost } : undefined,
            run: (also) => {
              if (also) flow.clear(book);
              flow.remove(book);
            },
          }),
      },
    ],
  ];
  // The buttons are taller than the title, and must not push it down.
  const slack = () => -t.space[8];
  return (
    <View class="flex-1">
      <Scroll class="flex-1" testID="shelf">
        <Column top={top()} bottom={tail(covered())}>
          <View style={{ gap: t.space[16] }}>
            <View class="flex-row items-center justify-between">
              <Title>{nav() === "side" ? "书架" : "我的"}</Title>
              <View class="flex-row items-center" style={{ marginVertical: slack(), gap: t.gap.inline }}>
                <If when={flow.shelf().length > 0}>
                  <Action id="import" variant="secondary" disabled={busy()} label={busy() ? "正在导入" : "导入教材"} onPress={bring} />
                </If>
              </View>
            </View>
            <If
              when={flow.shelf().length > 0}
              else={
                <View class="items-start" style={{ gap: t.space[24] }}>
                  <Text style={{ ...tool.content, color: ink("body") }}>还没有教材。导入一本 .lectio 教材就可以开始学。</Text>
                  <Action id="import" variant="primary" disabled={busy()} label={busy() ? "正在导入" : "导入教材"} onPress={bring} />
                </View>
              }
            >
              <Rows>
                <Each of={flow.shelf()} key={(b) => b.id}>
                  {(b) => (
                    <BookLine
                      flow={flow}
                      book={b()}
                      fresh={b() === fresh()}
                      deeds={deeds(b())}
                      more={() => {
                        chosen.set(b());
                        listed.set(true);
                      }}
                    />
                  )}
                </Each>
              </Rows>
            </If>
          </View>
          <If when={nav() !== "side"}>
            <View testID="settings-part" style={{ marginTop: t.space[48], gap: t.space[24] }}>
              <Text role="header" style={{ ...type().heading, color: ink("title") }}>设置</Text>
              <Settings flow={flow} exit={props.exit} />
            </View>
          </If>
        </Column>
      </Scroll>
      <Panel open={listed()} title={chosen()?.title ?? ""} close={() => listed.set(false)}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24] }}>
            <If when={!!chosen()}>
              {deeds(chosen()!).map((group, i) => (
                <>
                  <If when={i > 0}>
                    <View style={{ height: t.optical.step, margin: t.space[12], backgroundColor: tint("divider") }} />
                  </If>
                  <View style={{ gap: t.space[4] }}>
                    {group.map((deed) => (
                      <Row id={deed.id} title={deed.title} onPress={deed.run} />
                    ))}
                  </View>
                </>
              ))}
            </If>
          </View>
        </Scroll>
      </Panel>
      <Ask open={asking()} question={question()} close={() => { clearTimeout(timer); asking.set(false); }} />
      <Notice />
    </View>
  );
}
