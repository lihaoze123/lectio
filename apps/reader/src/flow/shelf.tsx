// The books of the reader, one to a line. The one being read stays on top.
import { Image, Scroll, Text, View, colorScheme, createAnimatedValue, cleanup, signal } from "nsh";
import { Row, Rows, pad } from "../ui/design/row";
import { Ask, Menu, type Item, type Question } from "../ui/design/floating";
import { IconTap, Tap } from "../ui/design/tap";
import { Action } from "../ui/design/button";
import { Empty } from "../ui/design/waiting";
import { press, reveal, waiting } from "../ui/design/motion";
import { SymbolIcon } from "../ui/design/symbols";
import { compact, hit, ink, reduced, t, tint, tool, type } from "../ui/design/theme";
import type { Flow } from "./course";
import type { Form } from "./host";
import type { Book } from "./outline";
import { covered } from "./dock";
import { Caption, Column, Later, Panel, Title, nav, panelPad, tail, top, wide } from "./parts";
import { Settings } from "./settings";
import { importer, type Importer } from "./bring";
import { joined, tr } from "../ui/words";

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
function BookButton(props: { flow: Flow; book: Book; id: string; small?: boolean; news?: string; onPress: () => void }) {
  const { flow, book } = props;
  const note = () => props.news ?? flow.place(book) ?? tr("flow.shelf.unread");
  const now = () => flow.book().id === book.id;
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
        <Text style={{ ...t.type.nav, color: ink(props.news ? "onSelected" : "secondary") }}>{note()}</Text>
      </View>
    </Tap>
  );
}

// Another book, or a new one, without leaving the map.
export function PickBook(props: { flow: Flow; from: Importer; close: () => void }) {
  const { flow } = props;
  const { bring, busy, newsOf, hush } = props.from;
  // Told once. The next time the list is opened, it is a list again.
  cleanup(hush);
  return (
    <View style={{ padding: t.space[8], gap: t.space[4] }}>
      <Each of={flow.shelf()} key={(b) => b.id}>
        {(b) => (
          <BookButton
            small
            id="book"
            flow={flow}
            book={b()}
            news={newsOf(b())}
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
        label={tr(busy() ? "flow.shelf.busy" : "flow.shelf.bring")}
        disabled={busy()}
        onPress={bring}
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
        <Text style={{ ...tool.content, color: ink(busy() ? "secondary" : "title") }}>{tr(busy() ? "flow.shelf.busy" : "flow.shelf.bring")}</Text>
      </Tap>
    </View>
  );
}

function BookLine(props: { flow: Flow; book: Book; fresh: boolean; news?: string; more: () => void; deeds: Item[][] }) {
  const { flow, book } = props;
  const shown = createAnimatedValue(props.fresh && !reduced() ? 0 : 1);
  if (props.fresh && !reduced()) void shown.timing(1, reveal(true));
  const dots = (press: () => void) => (
    <IconTap popup id={"more-" + book.id} name="more" label={tr("flow.shelf.more", { title: book.title })} onPress={press} />
  );
  return (
    <View testID={"line-" + book.id} style={{ opacity: shown }}>
      <BookButton id="open" flow={flow} book={book} news={props.news} onPress={() => flow.switchTo(book)} />
      <View class="absolute top-0 bottom-0 justify-center" style={{ right: pad(), pointerEvents: "box-none" }}>
        <If when={wide()} else={dots(props.more)}>
          <Menu align="end" minWidth={t.space[48] * 4} trigger={dots(() => {})} groups={props.deeds} />
        </If>
      </View>
    </View>
  );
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

export function ShelfTab(props: { flow: Flow }) {
  const { flow } = props;
  const { News } = flow.host;
  const out = flow.host.exports?.();
  const chosen = signal<Book | undefined>(undefined);
  const listed = signal(false);
  const asking = signal(false);
  const question = signal<Question | undefined>(undefined);
  const { fresh, bring, busy, newsOf, tell, hush, Notice } = importer(flow);
  const ask = (q: Question) => {
    listed.set(false);
    question.set(q);
    asking.set(true);
  };
  const wait = waiting();
  // Goes up when the reader gives up on one, whose end is then nobody's business.
  let turn = 0;
  const giveUp = () => {
    turn++;
    if (wait.on()) out?.stop();
    wait.stop();
  };
  cleanup(giveUp);
  const names = { lectio: "flow.shelf.toLectio", html: "flow.shelf.toPage", pdf: "flow.shelf.toPdf" } as const;
  const done = { lectio: "flow.shelf.exportedLectio", html: "flow.shelf.exportedPage", pdf: "flow.shelf.exportedPdf" } as const;
  let choosing = false;
  const write = (book: Book, to: Form) => async () => {
    listed.set(false);
    if (choosing || wait.on()) return;
    const mine = ++turn;
    hush();
    const failed = (why: "place" | "course") =>
      ask({
        title: tr("flow.shelf.exportFailed", { title: book.title }),
        ...(why === "place" ? { body: tr("flow.shelf.exportFailedWhy"), act: tr("flow.shelf.elsewhere"), run: write(book, to) } : { body: tr("flow.shelf.unmadeWhy") }),
      });
    choosing = true;
    try {
      const run = await out!.ask(book, to).finally(() => (choosing = false));
      if (!run || mine !== turn) return;
      wait.start(() => ask({ title: tr("flow.shelf.exporting", { title: book.title }), body: tr("flow.shelf.exportingWhy"), wait: true }));
      const end = await run();
      if (mine !== turn) return;
      wait.done(() => {
        if (end === "unmade") return failed("course");
        asking.set(false);
        tell(book, tr(done[to]));
      });
    } catch (error) {
      console.warn("Not exported: " + (error as Error).message);
      if (mine !== turn) return;
      if (wait.on()) wait.done(() => failed("place"));
      else failed("place");
    }
  };
  const begun = (book: Book) => flow.place(book) !== undefined;
  const deeds = (book: Book): Item[][] => [
    ...(out ? [out.forms.map((to) => ({ id: "export-" + to, title: tr(names[to]), run: write(book, to) }))] : []),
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
            <If when={nav() !== "side"}>
              {News ? <News flow={flow} /> : <></>}
            </If>
            <If
              when={flow.shelf().length > 0}
              else={
                <NoBook id="import" busy={busy()} bring={bring} />
              }
            >
              <Rows>
                <Each of={flow.shelf()} key={(b) => b.id}>
                  {(b) => (
                    <Later>
                    <BookLine
                      flow={flow}
                      book={b()}
                      fresh={b() === fresh()}
                      news={newsOf(b())}
                      deeds={deeds(b())}
                      more={() => {
                        chosen.set(b());
                        listed.set(true);
                      }}
                    />
                    </Later>
                  )}
                </Each>
              </Rows>
            </If>
          </View>
          <If when={nav() !== "side"}>
            <View testID="settings-part" style={{ marginTop: t.space[48], gap: t.space[24] }}>
              <Text role="header" style={{ ...type().heading, color: ink("title") }}>{tr("flow.settings.title")}</Text>
              <Settings flow={flow} />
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
      <Ask open={asking()} question={question()} close={() => {
          asking.set(false);
          // Another place is being chosen: that is no giving up.
          if (!choosing) giveUp();
        }} />
      <Notice />
    </View>
  );
}
