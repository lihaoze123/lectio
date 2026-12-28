// "我的": the reader's books and the settings, nothing about learning itself.
import { Image, Scroll, Text, View, colorScheme, createAnimatedValue, inputModality, safeArea, setColorScheme, signal, windowSize, type JSX } from "nsh";
import { Button, Dialog, Menu, MenuItem, MenuSeparator, Radio, RadioGroup } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { menuMotion, menuSurface, press, respond, reveal } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { slidingThumb } from "../../src/ui/design/thumb";
import { compact, depth, hit, ink, quietMotion, reduced, ring, t, tint, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import type { Book } from "./outline";
import { Caption, Column, Panel, Row, Rows, Title, inset, top, wide } from "./parts";

const gap = t.space[16];
const full = t.space[32] * 5;
// Covers keep one size where there is room. A phone fits as many as stay readable, never less than two.
const width = () => {
  if (!compact()) return full;
  const room = windowSize().width - safeArea().left - safeArea().right - 2 * inset();
  const across = Math.max(2, Math.floor((room + gap) / (full + gap)));
  return Math.floor((room - (across - 1) * gap) / across);
};
const face = () => ({
  width: width(),
  height: Math.round((width() * 4) / 3),
  borderRadius: t.radius.control,
  borderCurve: "continuous" as const,
});
const edge = (travel = 0) => "inset 0 -" + (t.component.primary.edge - travel) + "px 0 " + tint("divider");

// A book without a picture keeps one color for good.
const papers = Object.values(t.fifo.pages);
const paperOf = (book: Book) => papers[[...book.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0) % papers.length];

function Cover(props: { book: Book }) {
  const { book } = props;
  const paper = paperOf(book);
  const dark = () => colorScheme() === "dark";
  return (
    <If
      when={!!book.cover}
      else={
        <View
          class="flex-row"
          style={{ width: "100%", height: "100%", backgroundColor: dark() ? paper.darkPaper : paper.paper }}
        >
          <View style={{ width: t.space[8], backgroundColor: tint("divider") }} />
          <View class="flex-1" style={{ padding: t.space[12], paddingTop: t.space[24] }}>
            <Text
              style={{ ...type().heading, color: dark() ? paper.darkInk : paper.ink, numberOfLines: 4 }}
            >
              {book.title}
            </Text>
          </View>
        </View>
      }
    >
      <Image src={book.cover!} accessible={false} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </If>
  );
}

// As on the map, only the picture answers to the pointer, not the words under it.
function Face(props: { id: string; label: string; dashed?: boolean; onPress: () => void; children: JSX.Element; words: JSX.Element }) {
  const hovered = signal(false);
  const down = signal(false);
  const focused = signal(false);
  const travel = () => (down() && !reduced() ? t.component.primary.travel : 0);
  const line = () => (props.dashed ? "" : edge(travel()));
  return (
    <Button
      testID={props.id}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPressDown={() => down.set(true)}
      onPressUp={() => down.set(false)}
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      style={{ width: width(), gap: t.space[8] }}
    >
      <View
        style={{
          ...face(),
          transform: [{ translateY: travel() }],
          boxShadow: focused() && inputModality() === "keyboard" ? ring() : undefined,
          transitionProperty: "transform",
          transitionDuration: press(down()),
        }}
      >
        <View style={{ ...face(), overflow: "hidden" }}>{props.children}</View>
        <View
          accessible={false}
          class="absolute left-0 top-0"
          style={{
            ...face(),
            pointerEvents: "none",
            borderWidth: props.dashed ? t.optical.step : 0,
            borderStyle: "dashed",
            borderColor: ink("outline"),
            backgroundColor: down() ? ink("pressed") : hovered() ? ink("hover") : "transparent",
            boxShadow: line() || undefined,
            transitionProperty: "background-color, box-shadow",
            transitionDuration: press(down()),
          }}
        />
      </View>
      {props.words}
    </Button>
  );
}
function Words(props: { title: string; note: string; room?: number }) {
  return (
    <View style={{ gap: t.gap.label, paddingRight: props.room ?? 0 }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.title}</Text>
      <Caption>{props.note}</Caption>
    </View>
  );
}

type Deed = { id: string; title: string; hint?: string; run: () => void };
type Question = { title: string; body: string; act?: string; run?: () => void };

function BookCard(props: { flow: Flow; book: Book; fresh: boolean; more: () => void; deeds: Deed[][] }) {
  const { flow, book } = props;
  const note = () => flow.place(book) ?? "还没开始";
  const shown = createAnimatedValue(props.fresh && !reduced() ? 0 : 1);
  if (props.fresh && !reduced()) void shown.timing(1, reveal(true));
  // Its glyph ends on the edge of the cover.
  const out = (t.hit.touch - t.component.icon.size) / 2;
  const dots = (press?: () => void) => (
    <Button
      testID={"more-" + book.id}
      hasPopup
      accessibilityLabel={"《" + book.title + "》的更多操作"}
      onPress={press}
      class="items-center justify-center"
      style={{
        width: t.hit.touch,
        height: t.hit.touch,
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <SymbolIcon name="more" />
    </Button>
  );
  return (
    <View testID={"card-" + book.id} style={{ width: width(), opacity: shown }}>
      <Face
        id={"open-" + book.id}
        label={book.title + "，" + note()}
        onPress={() => flow.switchTo(book)}
        words={<Words title={book.title} note={note()} room={t.hit.touch - out} />}
      >
        <Cover book={book} />
      </Face>
      {/* Centered on the first line of the title. */}
      <View class="absolute" style={{ top: face().height + t.space[8] + (tool.content.lineHeight - t.hit.touch) / 2, right: -out }}>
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
            trigger={dots()}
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

function Ask(props: { open: boolean; question?: Question; close: () => void }) {
  const said = () => props.question;
  return (
    <Dialog
      testID="ask"
      open={props.open}
      animation={reduced() ? "none" : "fade"}
      role={said()?.act ? "alertdialog" : "dialog"}
      accessibilityLabel={said()?.title}
      accessibilityDescription={said()?.body}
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
        <Text style={{ ...tool.content, color: ink("body") }}>{said()?.body}</Text>
      </View>
      <View class="flex-row justify-end" style={{ gap: t.gap.action }}>
        <Action id="ask-no" size="large" label={said()?.act ? "取消" : "知道了"} onPress={props.close} />
        <If when={!!said()?.act}>
          <Action
            id="ask-yes"
            variant="primary"
            label={said()?.act ?? ""}
            onPress={() => {
              said()?.run?.();
              props.close();
            }}
          />
        </If>
      </View>
    </Dialog>
  );
}

// Brings a book in. Without one there is nothing to learn from yet.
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

function Choices(props: { id: string; label: string; items: string[]; index: number; select: (i: number) => void }) {
  const { Thumb, measure } = slidingThumb(() => props.index);
  return (
    <View class="flex-row items-center justify-between flex-wrap" style={{ gap: t.gap.inline }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
      <RadioGroup
        axis="horizontal"
        accessibilityLabel={props.label}
        class="flex-row"
        style={{ backgroundColor: tint("well"), borderRadius: t.radius.control, borderCurve: "continuous" }}
      >
        <Thumb inset={t.optical.limit} />
        {props.items.map((label, i) => (
          <Radio
            testID={props.id + "-" + i}
            onLayout={measure(i)}
            checked={i === props.index}
            accessibilityLabel={label}
            onChange={(e) => {
              if (e.checked) props.select(i);
            }}
            class="items-center justify-center"
            style={{
              minHeight: hit(t.component.button.height),
              paddingHorizontal: t.space[12],
              borderRadius: t.radius.control,
              borderCurve: "continuous",
            }}
            hoverStyle={{ backgroundColor: i === props.index ? "transparent" : ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
          >
            <Text style={{ ...t.type.control, color: ink(i === props.index ? "title" : "secondary") }}>{label}</Text>
          </Radio>
        ))}
      </RadioGroup>
    </View>
  );
}

// The choice outlives a visit to this page.
const picked = signal<"light" | "dark" | "system">("system");
const schemes = ["light", "dark", "system"] as const;

function Settings(props: { flow: Flow; exit?: () => void }) {
  const { flow } = props;
  return (
    <View style={{ paddingHorizontal: t.space[24], paddingTop: t.space[8], paddingBottom: t.space[24], gap: t.space[32] }}>
      <View style={{ gap: t.gap.paragraph }}>
        <Choices
          id="scheme"
          label="外观"
          items={["浅色", "深色", "跟随系统"]}
          index={schemes.indexOf(picked())}
          select={(i) => {
            picked.set(schemes[i]);
            setColorScheme(schemes[i]);
          }}
        />
        <Choices
          id="motion"
          label="动态效果"
          items={["正常", "减少"]}
          index={quietMotion() ? 1 : 0}
          select={(i) => quietMotion.set(i === 1)}
        />
      </View>
      <View style={{ gap: t.gap.label }}>
        <Caption>样张专用</Caption>
        <Rows>
          <Row
            id="wait"
            title="往后拨 3 天，看看哪些该复习"
            onPress={() => {
              flow.wait(3);
              flow.go("practice");
            }}
          />
          <If when={!!props.exit}>
            <Row id="flow-exit" title="退出，回到 Playground" onPress={() => props.exit?.()} />
          </If>
        </Rows>
      </View>
    </View>
  );
}

export function MineTab(props: { flow: Flow; exit?: () => void }) {
  const { flow } = props;
  const settings = signal(false);
  const chosen = signal<Book | undefined>(undefined);
  const listed = signal(false);
  const asking = signal(false);
  const question = signal<Question | undefined>(undefined);
  // The book that has just come in is the only one that fades in.
  let fresh: Book | undefined;
  const ask = (q: Question) => {
    listed.set(false);
    question.set(q);
    asking.set(true);
  };
  const bring = () => {
    fresh = flow.bring();
    if (!fresh) ask({ title: "没有更多教材了", body: "正式的应用会打开系统的选文件窗口。样张只备了三本书，都在书架上了。" });
  };
  const write = (book: Book, file: string) => () =>
    ask({ title: "导出《" + book.title + "》", body: "正式的应用会让你选存到哪里，然后写出" + file + "。样张不写文件。" });
  const deeds = (book: Book): Deed[][] => [
    [
      { id: "export-lectio", title: "导出 .lectio", hint: "给也用 Lectio 的人", run: write(book, "一个 .lectio 文件") },
      { id: "export-page", title: "导出网页", hint: "用浏览器打开，不用装 Lectio", run: write(book, "一个网页文件") },
      { id: "export-pdf", title: "导出 PDF", hint: "用来打印", run: write(book, " PDF") },
    ],
    [
      {
        id: "clear",
        title: "清除学习记录",
        run: () =>
          ask({
            title: "清除《" + book.title + "》的学习记录？",
            body: "学到哪、做过的题和复习安排都会清空，不能恢复。别的书不受影响。",
            act: "清除记录",
            run: () => flow.clear(book),
          }),
      },
      {
        id: "remove",
        title: "移除这本书",
        run: () =>
          ask({
            title: "移除《" + book.title + "》？",
            body: "书会从书架上拿掉，学习记录留着。以后再导入，可以接着学。",
            act: "移除",
            run: () => flow.remove(book),
          }),
      },
    ],
  ];
  return (
    <View class="flex-1">
      <Scroll class="flex-1" testID="mine">
        <Column top={top()} bottom={t.pilot.page.end}>
          <View style={{ gap: t.space[24] }}>
            <View class="flex-row items-center justify-between">
              <Title>我的</Title>
              <View style={{ marginRight: -t.component.control.padX }}>
                <Action id="settings" popup label="设置" onPress={() => settings.set(true)} />
              </View>
            </View>
            <If when={!flow.shelf().length}>
              <Text style={{ ...tool.content, color: ink("body") }}>书架是空的。导入一本教材就可以开始学。</Text>
            </If>
            <View class="flex-row flex-wrap" style={{ columnGap: gap, rowGap: t.space[24] }}>
              <Each of={flow.shelf()} key={(b) => b.id}>
                {(b) => (
                  <BookCard
                    flow={flow}
                    book={b()}
                    fresh={b() === fresh}
                    deeds={deeds(b())}
                    more={() => {
                      chosen.set(b());
                      listed.set(true);
                    }}
                  />
                )}
              </Each>
              <Face
                id="import"
                dashed
                label="导入教材"
                onPress={bring}
                words={<Words title="导入教材" note=".lectio 文件" />}
              >
                <View class="flex-1 items-center justify-center">
                  <SymbolIcon name="add" />
                </View>
              </Face>
            </View>
          </View>
        </Column>
      </Scroll>
      <Panel open={settings()} title="设置" close={() => settings.set(false)}>
        <Settings flow={flow} exit={props.exit} />
      </Panel>
      <Panel open={listed()} title={chosen()?.title ?? ""} close={() => listed.set(false)}>
        <Scroll style={{ flexShrink: 1 }}>
          <View style={{ paddingHorizontal: t.space[12], paddingBottom: t.space[24] }}>
            <If when={!!chosen()}>
              {deeds(chosen()!)
                .flat()
                .map((deed) => (
                  <Row id={deed.id} title={deed.title} hint={deed.hint} onPress={deed.run} />
                ))}
            </If>
          </View>
        </Scroll>
      </Panel>
      <Ask open={asking()} question={question()} close={() => asking.set(false)} />
    </View>
  );
}
