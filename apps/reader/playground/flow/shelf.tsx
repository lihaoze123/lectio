// The books of the reader, one to a line. The one being read stays on top.
import { Image, Scroll, Text, View, colorScheme, createAnimatedValue, linkedSignal, signal, windowSize } from "nsh";
import { Button, Checkbox, Dialog, Menu, MenuItem, MenuSeparator } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { menuMotion, menuSurface, respond, reveal } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, depth, hit, ink, reduced, ring, t, tint, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import type { Book } from "./outline";
import { Caption, Column, Glyph, Panel, Row, Rows, Title, inset, panelPad, pad, top, wide } from "./parts";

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
    <Button
      testID={props.id + "-" + book.id}
      accessibilityLabel={[book.title, now() ? "正在学" : "", note()].filter(Boolean).join("，")}
      onPress={props.onPress}
      class="flex-row items-center"
      style={{
        padding: props.small ? t.space[8] : pad(),
        // Room for what lies at the end of the line.
        paddingRight: props.small ? t.space[12] : hit(t.component.button.height) + 2 * pad(),
        gap: t.space[16],
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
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
    </Button>
  );
}

// Another book, or a new one, without leaving the map.
export function PickBook(props: { flow: Flow; bring: () => void; close: () => void }) {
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
      <Button
        testID="import"
        accessibilityLabel="导入教材"
        onPress={props.bring}
        class="flex-row items-center"
        style={{
          minHeight: t.hit.touch,
          // Not one of the books: further from them than they are from each other.
          marginTop: t.space[8],
          paddingHorizontal: t.space[8],
          gap: t.space[16],
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          transitionProperty: "background-color",
          transitionDuration: respond(),
        }}
        hoverStyle={{ backgroundColor: ink("hover") }}
        activeStyle={{ backgroundColor: ink("pressed") }}
        focusVisibleStyle={{ boxShadow: ring() }}
      >
        <View class="items-center" style={{ width: t.space[48] }}>
          <SymbolIcon name="add" />
        </View>
        <Text style={{ ...tool.content, color: ink("title") }}>导入教材</Text>
      </Button>
    </View>
  );
}

type Deed = { id: string; title: string; run: () => void };
type Question = {
  title: string;
  body: string;
  act?: string;
  danger?: boolean;
  // Something more to do along with it, which cannot be undone.
  also?: string;
  run?: (also: boolean) => void;
};

function BookLine(props: { flow: Flow; book: Book; fresh: boolean; more: () => void; deeds: Deed[][] }) {
  const { flow, book } = props;
  const shown = createAnimatedValue(props.fresh && !reduced() ? 0 : 1);
  if (props.fresh && !reduced()) void shown.timing(1, reveal(true));
  const dots = (press: () => void) => (
    <Glyph popup id={"more-" + book.id} name="more" label={"《" + book.title + "》的更多操作"} onPress={press} />
  );
  return (
    <View testID={"line-" + book.id} style={{ opacity: shown }}>
      <BookButton id="open" flow={flow} book={book} onPress={() => flow.switchTo(book)} />
      <View class="absolute top-0 bottom-0 justify-center" style={{ right: pad(), pointerEvents: "box-none" }}>
        <If when={wide()} else={dots(props.more)}>
          <Menu
            align="end"
            offset={t.space[4]}
            margin={t.space[12]}
            popupStyle={{
              minWidth: t.space[48] * 4,
              padding: t.space[4],
              borderRadius: t.radius.panel,
              borderCurve: "continuous",
              backgroundColor: ink("floating"),
              boxShadow: depth("float"),
              ...menuSurface("top right"),
            }}
            {...menuMotion()}
            trigger={dots(() => {})}
          >
            {props.deeds.map((group, i) => (
              <>
                <If when={i > 0}>
                  <MenuSeparator
                    style={{ height: t.optical.step, marginVertical: t.space[4], backgroundColor: tint("divider") }}
                  />
                </If>
                {group.map((deed) => (
                  <MenuItem
                    testID={deed.id}
                    accessibilityLabel={deed.title}
                    onSelect={deed.run}
                    class="justify-center"
                    style={{
                      minHeight: t.component.primary.height,
                      paddingHorizontal: t.space[12],
                      borderRadius: t.radius.control,
                      borderCurve: "continuous",
                    }}
                    focusStyle={{ backgroundColor: ink("hover") }}
                    activeStyle={{ backgroundColor: ink("pressed") }}
                  >
                    <Text style={{ ...t.type.control, fontWeight: t.weight.regular, color: ink("title") }}>{deed.title}</Text>
                  </MenuItem>
                ))}
              </>
            ))}
          </Menu>
        </If>
      </View>
    </View>
  );
}

const lost = "进度、做题和复习记录都会清空，不能恢复。";
function Ask(props: { open: boolean; question?: Question; close: () => void }) {
  const said = () => props.question;
  // Empty again each time it opens.
  const also = linkedSignal<boolean>(() => props.open && false);
  const body = () => (also() ? lost : said()?.body);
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
      backdropStyle={{ backgroundColor: tint("scrim") }}
      style={{
        margin: "auto",
        width: Math.min(t.window.short - t.space[48] * 2, windowSize().width - 2 * t.space[24]),
        padding: t.space[24],
        gap: t.space[24],
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: ink("floating"),
        boxShadow: depth("float"),
      }}
    >
      <View style={{ gap: t.space[8] }}>
        <Text role="header" style={{ ...type().heading, color: ink("title") }}>{said()?.title}</Text>
        <Text style={{ ...tool.content, color: ink("body") }}>{body()}</Text>
      </View>
      <If when={!!said()?.also}>
        <Checkbox
          testID="ask-also"
          accessibilityLabel={said()?.also}
          checked={also()}
          onChange={(e) => also.set(e.checked)}
          class="flex-row items-center"
          style={{
            minHeight: t.hit.touch,
            marginVertical: -t.space[12],
            marginHorizontal: -t.space[8],
            paddingHorizontal: t.space[8],
            gap: t.space[12],
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
          hoverStyle={{ backgroundColor: ink("hover") }}
          activeStyle={{ backgroundColor: ink("pressed") }}
          focusVisibleStyle={{ boxShadow: ring() }}
          indicator={
            <View
              class="items-center justify-center"
              style={{
                width: t.component.icon.size,
                height: t.component.icon.size,
                borderRadius: t.radius.small,
                borderCurve: "continuous",
                backgroundColor: also() ? ink("action") : "transparent",
                boxShadow: "inset 0 0 0 " + t.optical.step + "px " + ink(also() ? "action" : "outline"),
                transitionProperty: "background-color, box-shadow",
                transitionDuration: respond(),
              }}
            >
              <If when={also()}>
                <SymbolIcon on name="check" size={t.component.icon.inline} />
              </If>
            </View>
          }
        >
          <Text style={{ ...tool.content, color: ink("title") }}>{said()?.also}</Text>
        </Checkbox>
      </If>
      <View class="flex-row justify-end" style={{ gap: t.gap.action }}>
        <Action id="ask-no" size="large" label={said()?.act ? "取消" : "知道了"} onPress={props.close} />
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

// Every place that brings a book in says the same when there is none left.
export function importer(flow: Flow) {
  const none = signal(false);
  const fresh = signal<Book | undefined>(undefined);
  return {
    fresh,
    bring: () => {
      fresh.set(flow.bring());
      if (!fresh()) none.set(true);
    },
    Notice: () => (
      <Ask
        open={none()}
        question={{ title: "没有更多教材了", body: "正式的应用会打开系统的选文件窗口。样张只备了三本书，都在书架上了。" }}
        close={() => none.set(false)}
      />
    ),
  };
}

// Without a book there is nothing to learn from yet.
export function NoBooks(props: { flow: Flow }) {
  return (
    <View class="flex-1 items-center justify-center" testID="no-books" style={{ padding: inset(), gap: t.space[24] }}>
      <View class="items-center" style={{ gap: t.space[8] }}>
        <Title>还没有教材</Title>
        <Caption>导入一本 .lectio 教材就可以开始学。</Caption>
      </View>
      <Action id="import-first" variant="primary" label="导入教材" onPress={() => void props.flow.bring()} />
    </View>
  );
}

export function ShelfTab(props: { flow: Flow }) {
  const { flow } = props;
  const chosen = signal<Book | undefined>(undefined);
  const listed = signal(false);
  const asking = signal(false);
  const question = signal<Question | undefined>(undefined);
  const { fresh, bring, Notice } = importer(flow);
  const ask = (q: Question) => {
    listed.set(false);
    question.set(q);
    asking.set(true);
  };
  const write = (book: Book, file: string) => () =>
    ask({ title: "导出《" + book.title + "》", body: "正式的应用会让你选存到哪里，然后写出" + file + "。样张不写文件。" });
  const begun = (book: Book) => flow.place(book) !== undefined;
  const deeds = (book: Book): Deed[][] => [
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
            body: begun(book) ? "学习记录会留着，再导入就能接着学。" : "以后想学，可以再导入。",
            act: "移除",
            also: begun(book) ? "同时清除学习记录" : undefined,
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
        <Column top={top()} bottom={t.pilot.page.end}>
          <View style={{ gap: t.space[16] }}>
            <View class="flex-row items-center justify-between">
              <Title>书架</Title>
              <View class="flex-row items-center" style={{ marginVertical: slack(), gap: t.gap.inline }}>
                <If when={flow.shelf().length > 0}>
                  <Action id="import" variant="secondary" label="导入教材" onPress={bring} />
                </If>
                <If when={!wide()}>
                  <View style={{ marginRight: -t.space[8] }}>
                    <Glyph id="settings" name="gear" label="设置" onPress={() => flow.route.set({ page: "settings" })} />
                  </View>
                </If>
              </View>
            </View>
            <If
              when={flow.shelf().length > 0}
              else={
                <View class="items-start" style={{ gap: t.space[24] }}>
                  <Text style={{ ...tool.content, color: ink("body") }}>还没有教材。导入一本 .lectio 教材就可以开始学。</Text>
                  <Action id="import" variant="primary" label="导入教材" onPress={bring} />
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
      <Ask open={asking()} question={question()} close={() => asking.set(false)} />
      <Notice />
    </View>
  );
}
