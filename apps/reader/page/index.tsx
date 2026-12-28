// The exported page: a contents list and the lessons. No map, no records.
import { Scroll, Text, View, host, openUrl, signal, windowSize, type ScrollRef } from "nsh";
import { Button, Sheet } from "nsh/base";
import { Action } from "../src/ui/design/button";
import { respond } from "../src/ui/design/motion";
import { MenuTrigger } from "../src/ui/design/navigation";
import { Ground, compact, depth, ink, ring, roomy, t, tint } from "../src/ui/design/theme";
import { Heading } from "../src/ui/design/type";
import { LessonView } from "../playground/compose/lesson";
import type { Plan, Question } from "../playground/compose/manifest";
import { Room } from "../playground/stage";

type Entry = { number: string; id: string; title: string; headed: boolean };
type Book = {
  title: string;
  authors: string[];
  version: string;
  license?: string | null;
  homepage?: string | null;
  /** Only one lesson was exported, so there is no contents list. */
  cut: boolean;
  file?: string | null;
  chapters: { title: string; lessons: Entry[] }[];
  lessons: Record<string, { program: string; questions: Question[]; formulas: Record<string, Plan> }>;
};
const save = (book: Book) => void host.call("lesson.download", { file: book.file });

function Whole(props: { book: Book }) {
  return (
    <If when={props.book.homepage}>
      <Action id="home" label="看完整教材" variant="quiet" onPress={() => void openUrl(props.book.homepage!)} />
    </If>
  );
}

function Contents(props: { book: Book; current: string; onSelect: (id: string) => void; onHide?: () => void }) {
  const { book } = props;
  const row = (entry: Entry) => (
    <Button
      testID={"go-" + entry.id}
      accessibilityLabel={entry.number + " " + entry.title}
      selected={props.current === entry.id}
      onPress={() => props.onSelect(entry.id)}
      class="flex-row"
      style={{
        minHeight: props.onHide ? t.hit.touch : t.component.nav.height,
        alignItems: "center",
        paddingHorizontal: t.space[12],
        paddingVertical: t.space[8],
        borderRadius: t.component.nav.corner,
        borderCurve: "continuous",
        backgroundColor: props.current === entry.id ? tint("hover") : "transparent",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      {/* A long title wraps, and the number stays with its first line. */}
      <View class="flex-1 flex-row items-start" style={{ gap: t.gap.inline }}>
        <Text accessible={false} style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>
          {entry.number}
        </Text>
        <Text style={{ ...t.type.nav, flex: 1, fontWeight: props.current === entry.id ? t.weight.medium : t.weight.regular, color: ink(props.current === entry.id ? "title" : "secondary") }}>
          {entry.title}
        </Text>
      </View>
    </Button>
  );
  return (
    <Ground.Provider value="sidebar">
      <View testID="contents" class="flex-1" style={{ backgroundColor: ink("sidebar") }}>
        <If when={props.onHide}>
          <View class="flex-row justify-end" style={{ paddingHorizontal: t.space[12] }}>
            <MenuTrigger open close onPress={() => props.onHide?.()} />
          </View>
        </If>
        <Scroll
          class="flex-1"
          contentStyle={{ gap: t.gap.block, paddingHorizontal: t.space[12], paddingTop: props.onHide ? t.space[4] : t.space[24], paddingBottom: t.space[24] }}
        >
          <View style={{ paddingHorizontal: t.space[12], gap: t.space[4] }}>
            <Text testID="book-title" style={{ ...t.type.compact.heading, color: ink("title") }}>
              {book.title}
            </Text>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>{[book.authors.join("、"), book.license].filter(Boolean).join(" · ")}</Text>
          </View>
          {book.chapters.map((chapter) => (
            <View style={{ gap: t.gap.label }}>
              <Text style={{ ...t.type.caption, fontWeight: t.weight.medium, color: ink("secondary"), marginLeft: t.space[12], marginBottom: t.space[4] }}>{chapter.title}</Text>
              {chapter.lessons.map(row)}
            </View>
          ))}
        </Scroll>
        <View style={{ padding: t.space[12], gap: t.space[4], borderTopWidth: 1, borderColor: tint("divider"), alignItems: "flex-start" }}>
          <Whole book={book} />
          <If when={book.file}>
            <Action id="download" label="下载 .lectio" variant="quiet" onPress={() => save(book)} />
          </If>
        </View>
      </View>
    </Ground.Provider>
  );
}

export function Page() {
  const book = host.params as unknown as Book;
  const all = book.chapters.flatMap((c) => c.lessons);
  const current = signal(all[0]);
  const menu = signal(false);
  const docked = () => !book.cut && roomy();
  let scroll!: ScrollRef;
  const go = (id: string) => {
    menu.set(false);
    if (id === current().id) return;
    current.set(all.find((l) => l.id === id)!);
    scroll.scrollTo({ y: 0, animated: false });
  };
  const beside = (by: number) => all[all.indexOf(current()) + by] as Entry | undefined;
  const inset = () => (compact() ? t.reader.compactInset : roomy() ? t.reader.wideInset : t.grid.medium.margin);
  return (
    <View testID="page" class="flex-1 flex-row" style={{ backgroundColor: ink("canvas") }}>
      <If when={docked()}>
        <View style={{ width: t.reader.side }}>
          <Contents book={book} current={current().id} onSelect={go} />
        </View>
      </If>
      <View class="flex-1">
        <If when={!book.cut && !docked()}>
          <View class="flex-row items-center" style={{ minHeight: t.component.toolbar.height, gap: t.gap.inline, paddingHorizontal: t.space[8], borderBottomWidth: 1, borderColor: tint("divider") }}>
            <MenuTrigger open={menu()} onPress={() => menu.set(true)} />
            <Text style={{ ...t.type.control, color: ink("body"), numberOfLines: 1, flexShrink: 1 }}>{book.title}</Text>
          </View>
        </If>
        <Scroll testID="page-scroll" class="flex-1" ref={(node) => { scroll = node; }}>
          <View
            class="w-full self-center"
            style={{
              maxWidth: t.reader.measure + 2 * inset(),
              paddingHorizontal: inset(),
              paddingTop: t.pilot.page.top[compact() ? "compact" : roomy() ? "wide" : "medium"],
              paddingBottom: t.pilot.page.end,
              gap: t.gap.section,
            }}
          >
            <Room.Provider value={() => windowSize().width - (docked() ? t.reader.side : 0)}>
              <Each of={[current()]} key={(l) => l.id}>
                {(l) => {
                  const entry = l();
                  return (
                    <View style={{ gap: t.gap.paragraph }}>
                      <If when={!entry.headed}>
                        <Heading title={entry.title} />
                      </If>
                      <LessonView id={entry.id} lesson={{ program: book.lessons[entry.id].program, manifest: book.lessons[entry.id] }} />
                    </View>
                  );
                }}
              </Each>
            </Room.Provider>
            <If
              when={!book.cut}
              else={
                <View style={{ gap: t.space[4], alignItems: "flex-start" }}>
                  <Text style={{ ...t.type.caption, color: ink("secondary") }}>{"节选自《" + book.title + "》，" + book.authors.join("、")}</Text>
                  <Whole book={book} />
                </View>
              }
            >
              <View style={{ paddingTop: t.gap.block, borderTopWidth: 1, borderColor: tint("divider") }}>
                {/* The words of a quiet button line up with the text, not its edge. */}
                <View class="flex-row flex-wrap justify-between" style={{ gap: t.gap.action, marginHorizontal: -t.space[12] }}>
                <If when={beside(-1)}>
                  <Action id="before" label="上一节" onPress={() => go(beside(-1)!.id)} />
                </If>
                <View class="ml-auto">
                  <If when={beside(1)}>
                    <Action id="after" label="下一节" onPress={() => go(beside(1)!.id)} />
                  </If>
                </View>
                </View>
              </View>
            </If>
          </View>
        </Scroll>
      </View>
      <If when={!book.cut && !docked()}>
        <Sheet
          open={menu()}
          side="left"
          accessibilityLabel="目录"
          onOpenChange={(e) => menu.set(e.open)}
          popupStyle={{ width: Math.min(t.reader.side, windowSize().width - t.space[32]), backgroundColor: ink("sidebar"), boxShadow: depth("float") }}
          backdropStyle={{ backgroundColor: tint("scrim") }}
        >
          <Contents book={book} current={current().id} onSelect={go} onHide={() => menu.set(false)} />
        </Sheet>
      </If>
    </View>
  );
}
