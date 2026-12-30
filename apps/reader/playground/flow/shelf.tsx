// The books of the reader, one to a line. The one being read stays on top.
import { Image, Scroll, Text, View, colorScheme, createAnimatedValue, cleanup, signal } from "nsh";
import { Row, Rows, pad } from "../../src/ui/design/row";
import { Ask, Menu, type Item, type Question } from "../../src/ui/design/floating";
import { IconTap, Tap } from "../../src/ui/design/tap";
import { Action } from "../../src/ui/design/button";
import { Empty } from "../../src/ui/design/waiting";
import { press, reveal, waiting } from "../../src/ui/design/motion";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, hit, ink, reduced, t, tint, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import type { Book } from "./outline";
import { covered } from "./dock";
import { Caption, Column, Panel, Title, nav, panelPad, tail, top, wide } from "./parts";
import { Settings } from "./settings";
import { joined, tr } from "../../src/ui/words";

// A book without a picture keeps one color for good.
const papers = Object.values(t.fifo.pages);
const paperOf = (book: Book) => papers[[...book.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0) % papers.length];

// Its name stands beside it, so the cover drawn by the app carries only the first letter.
export function Cover(props: { book: Book; small?: boolean }) {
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
  const note = () => flow.place(book) ?? tr("flow.shelf.unread");
  const now = () => flow.book() === book;
  return (
    <Tap
      id={props.id + "-" + book.id}
      label={joined(book.title, now() && tr("flow.current"), note())}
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
            <Text style={{ ...t.type.nav, color: ink("onSelected") }}>{tr("flow.current")}</Text>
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
        label={tr(props.busy ? "flow.shelf.busy" : "flow.shelf.bring")}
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
        <Text style={{ ...tool.content, color: ink(props.busy ? "secondary" : "title") }}>{tr(props.busy ? "flow.shelf.busy" : "flow.shelf.bring")}</Text>
      </Tap>
    </View>
  );
}

function BookLine(props: { flow: Flow; book: Book; fresh: boolean; more: () => void; deeds: Item[][] }) {
  const { flow, book } = props;
  const shown = createAnimatedValue(props.fresh && !reduced() ? 0 : 1);
  if (props.fresh && !reduced()) void shown.timing(1, reveal(true));
  const dots = (press: () => void) => (
    <IconTap popup id={"more-" + book.id} name="more" label={tr("flow.shelf.more", { title: book.title })} onPress={press} />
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

const slow = 2500;
// Every place that brings a book in says the same while it waits, and when it fails.
// `then` is for where the reader asked for a book to learn from, not for one more on the shelf.
export function importer(flow: Flow, then?: (book: Book) => void) {
  const question = signal<Question | undefined>(undefined);
  const open = signal(false);
  const fresh = signal<Book | undefined>(undefined);
  const wait = waiting();
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const say = (q: Question) => {
    question.set(q);
    open.set(true);
  };
  function take() {
    fresh.set(flow.bring());
    if (!fresh()) return say({ title: tr("flow.shelf.noMore"), body: tr("flow.shelf.noMoreWhy") });
    then?.(fresh()!);
  }
  function bring() {
    if (wait.on()) return;
    if (flow.files() === "bad")
      return say({ title: tr("flow.shelf.broken"), body: tr("flow.shelf.brokenWhy"), act: tr("flow.shelf.another"), run: () => {} });
    if (flow.files() === "fine") return take();
    wait.start();
    timer = setTimeout(() => wait.done(take), slow);
  }
  return { fresh, bring, busy: wait.told, Notice: () => <Ask open={open()} question={question()} close={() => open.set(false)} /> };
}

const NoBook = (props: { id: string; busy: boolean; bring: () => void }) => (
  <Empty
    id="no-books"
    of="book"
    icon="add"
    title={tr("flow.shelf.empty")}
    says={tr("flow.shelf.how")}
    way={{ id: props.id, label: tr("flow.shelf.bring"), doing: tr("flow.shelf.busy"), busy: props.busy, run: props.bring }}
  />
);
// Without a book there is nothing to learn from yet. The page keeps its name.
export function NoBooks(props: { flow: Flow; title: string }) {
  const { bring, busy, Notice } = importer(props.flow);
  return (
    <Scroll class="flex-1">
      <Column top={top()} bottom={tail(covered())}>
        <View style={{ gap: t.space[16] }}>
          <Title>{props.title}</Title>
          <NoBook id="import-first" busy={busy()} bring={bring} />
        </View>
        <Notice />
      </Column>
    </Scroll>
  );
}

export function ShelfTab(props: { flow: Flow; exit?: () => void; anew?: () => void }) {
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
  const wait = waiting();
  let timer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => clearTimeout(timer));
  const write = (book: Book, to: "flow.shelf.exportedLectio" | "flow.shelf.exportedPage" | "flow.shelf.exportedPdf") => () => {
    const done = () => ask({ title: tr("flow.shelf.exported", { title: book.title }), body: tr(to) });
    if (flow.files() === "fine") return done();
    if (flow.files() === "bad")
      return ask({ title: tr("flow.shelf.exportFailed", { title: book.title }), body: tr("flow.shelf.exportFailedWhy"), act: tr("flow.shelf.elsewhere"), run: () => {} });
    listed.set(false);
    wait.start(() => ask({ title: tr("flow.shelf.exporting", { title: book.title }), body: tr("flow.shelf.exportingWhy"), wait: true }));
    timer = setTimeout(() => wait.done(done), slow);
  };
  const begun = (book: Book) => flow.place(book) !== undefined;
  const deeds = (book: Book): Item[][] => [
    [
      { id: "export-lectio", title: tr("flow.shelf.toLectio"), run: write(book, "flow.shelf.exportedLectio") },
      { id: "export-page", title: tr("flow.shelf.toPage"), run: write(book, "flow.shelf.exportedPage") },
      { id: "export-pdf", title: tr("flow.shelf.toPdf"), run: write(book, "flow.shelf.exportedPdf") },
    ],
    [
      ...(begun(book) ? [{
        id: "clear",
        title: tr("flow.shelf.clear"),
        run: () =>
          ask({
            title: tr("flow.shelf.clearAsk", { title: book.title }),
            body: tr("flow.shelf.clearWhy"),
            act: tr("flow.shelf.clearDo"),
            danger: true,
            run: () => flow.clear(book),
          }),
      }] : []),
      {
        id: "remove",
        title: tr("flow.shelf.remove"),
        run: () =>
          ask({
            title: tr("flow.shelf.removeAsk", { title: book.title }),
            body: tr(begun(book) ? "flow.shelf.removeKept" : "flow.shelf.removePlain"),
            act: tr("flow.shelf.removeDo"),
            also: begun(book) ? { title: tr("flow.shelf.removeAlso"), warning: tr("flow.shelf.clearWhy") } : undefined,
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
              <Title>{tr(nav() === "side" ? "flow.tab.shelf" : "flow.tab.own")}</Title>
              <View class="flex-row items-center" style={{ marginVertical: slack(), gap: t.gap.inline }}>
                <If when={flow.shelf().length > 0}>
                  <Action id="import" variant="secondary" label={tr("flow.shelf.bring")} doing={tr("flow.shelf.busy")} busy={busy()} onPress={bring} />
                </If>
              </View>
            </View>
            <If
              when={flow.shelf().length > 0}
              else={
                <NoBook id="import" busy={busy()} bring={bring} />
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
              <Text role="header" style={{ ...type().heading, color: ink("title") }}>{tr("flow.settings.title")}</Text>
              <Settings flow={flow} exit={props.exit} anew={props.anew} />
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
      <Ask open={asking()} question={question()} close={() => { clearTimeout(timer); wait.stop(); asking.set(false); }} />
      <Notice />
    </View>
  );
}
