// The exported page: a contents list and the lessons. No map, no records.
import { Scroll, Text, View, batch, host, openUrl, signal, untracked, windowSize, type ScrollRef } from "nsh";
import { Button, Sheet } from "nsh/base";
import { Action } from "../src/ui/design/button";
import { respond } from "../src/ui/design/motion";
import { MenuTrigger } from "../src/ui/design/navigation";
import { Ground, compact, depth, ink, ring, roomy, t, tint } from "../src/ui/design/theme";
import { Heading } from "../src/ui/design/type";
import { LessonView, type Runs } from "../playground/compose/lesson";
import type { Plan, Question } from "../playground/compose/manifest";
import { Room } from "../playground/stage";
import { Faults, type Draft } from "./preview";

type Entry = { number: string; id: string; title: string; headed: boolean; practice?: boolean };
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
  lessons: Record<string, { program: string; questions: Question[]; formulas: Record<string, Plan>; pictures?: Record<string, string> }>;
  pictures: Record<string, string>;
  /** Only for pictures of it: questions that open answered, by name. */
  answers?: Record<string, readonly string[]>;
  /** Only while it is being written. */
  preview?: Draft;
};
const save = (book: Book) => void host.call("lesson.download", { file: book.file });

function Whole(props: { book: Book }) {
  return (
    <If when={props.book.homepage}>
      <Action id="home" label="看完整教材" variant="quiet" onPress={() => void openUrl(props.book.homepage!)} />
    </If>
  );
}

function Contents(props: { book: Book; current?: string; onSelect: (id: string) => void; onRestart: () => void; onHide?: () => void }) {
  const row = (entry: Entry) => (
    <Button
      testID={"go-" + entry.id}
      accessibilityLabel={(entry.number + " " + entry.title).trim()}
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
      <View class="flex-1 flex-row items-start" style={{ gap: t.gap.inline, paddingLeft: entry.practice && !entry.number ? t.space[16] : 0 }}>
        <If when={entry.number}>
          {/* A practice stands under the words of its lesson. */}
          <Text accessible={false} style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums", opacity: entry.practice ? 0 : 1 }}>
            {entry.number}
          </Text>
        </If>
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
              {props.book.title}
            </Text>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>{[props.book.authors.join("、"), props.book.license].filter(Boolean).join(" · ")}</Text>
          </View>
          {props.book.chapters.map((chapter) => (
            <View style={{ gap: t.gap.label }}>
              <Text style={{ ...t.type.caption, fontWeight: t.weight.medium, color: ink("secondary"), marginLeft: t.space[12], marginBottom: t.space[4] }}>{chapter.title}</Text>
              {chapter.lessons.map(row)}
            </View>
          ))}
        </Scroll>
        <View style={{ padding: t.space[12], gap: t.space[4], borderTopWidth: 1, borderColor: tint("divider"), alignItems: "flex-start" }}>
          <Whole book={props.book} />
          <If when={props.book.file}>
            <Action id="download" label="下载 .lectio" variant="quiet" onPress={() => save(props.book)} />
          </If>
          <If when={props.book.preview}>
            <Action id="again" label="重新开始这一节" icon="reset" variant="quiet" onPress={props.onRestart} />
          </If>
        </View>
      </View>
    </Ground.Provider>
  );
}

export function Page() {
  const book = signal(host.params as unknown as Book);
  const all = () => book().chapters.flatMap((c) => c.lessons);
  const wanted = signal(untracked(book).preview?.open || untracked(all)[0]?.id);
  // It may be gone after a save.
  const current = () => all().find((l) => l.id === wanted()) ?? (all()[0] as Entry | undefined);
  const attempt = signal(0);
  const menu = signal(false);
  const docked = () => !book().cut && roomy();
  let scroll!: ScrollRef;
  const fresh = (id: string) => {
    if (book().preview) void host.call("lesson.fresh", { id });
  };
  const go = (id: string) => {
    menu.set(false);
    if (id === current()?.id) return;
    fresh(id);
    wanted.set(id);
    scroll.scrollTo({ y: 0, animated: false });
  };
  const restart = () => {
    menu.set(false);
    fresh(current()!.id);
    attempt.update((n) => n + 1);
  };
  // A lesson that is still the same stays the same object, so it goes on running.
  const held = new Map<string, { text: string; runs: Runs }>();
  const runs = (id: string) => {
    const made = book().lessons[id];
    if (!made) return undefined;
    const text = JSON.stringify(made);
    if (held.get(id)?.text !== text) held.set(id, { text, runs: { program: made.program, manifest: made, photos: book().pictures, answers: book().answers } });
    return held.get(id)!.runs;
  };
  const follow = async () => {
    for (;;) {
      const next = (await host.call("lesson.next", { version: untracked(book).preview!.version })) as Book;
      // Where one is does not change because a file was added before it.
      batch(() => {
        const id = untracked(current)?.id;
        if (id) wanted.set(id);
        book.set(next);
      });
    }
  };
  if (untracked(book).preview) void follow();
  const beside = (by: number) => all()[all().findIndex((l) => l.id === current()?.id) + by] as Entry | undefined;
  const inset = () => (compact() ? t.reader.compactInset : roomy() ? t.reader.wideInset : t.grid.medium.margin);
  return (
    <View testID="page" class="flex-1" style={{ backgroundColor: ink("canvas") }}>
    <View class="flex-1 flex-row">
      <If when={docked()}>
        <View style={{ width: t.reader.side }}>
          <Contents book={book()} current={current()?.id} onSelect={go} onRestart={restart} />
        </View>
      </If>
      <View class="flex-1">
        <If when={!book().cut && !docked()}>
          <View class="flex-row items-center" style={{ minHeight: t.component.toolbar.height, gap: t.gap.inline, paddingHorizontal: t.space[8], borderBottomWidth: 1, borderColor: tint("divider") }}>
            <MenuTrigger open={menu()} onPress={() => menu.set(true)} />
            <Text style={{ ...t.type.control, color: ink("body"), numberOfLines: 1, flexShrink: 1 }}>{book().title}</Text>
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
              <Each of={current() ? [current()!] : []} key={(l) => l.id}>
                {(l) => (
                  <View style={{ gap: t.gap.paragraph }}>
                    <If when={!l().headed}>
                      <Heading title={l().title} />
                    </If>
                    <If when={!!runs(l().id)} else={<Text testID="not-yet" style={{ ...t.type.regular.body, color: ink("secondary") }}>这一节还没有编译通过。照下面的提示改好并保存，就会出现在这里。</Text>}>
                      {() => <LessonView id={untracked(l).id} lesson={runs(l().id) ?? held.get(untracked(l).id)!.runs} attempt={attempt()} onRestart={() => fresh(untracked(l).id)} />}
                    </If>
                  </View>
                )}
              </Each>
              <If when={!current()}>
                <Text testID="empty" style={{ ...t.type.regular.body, color: ink("secondary") }}>这个文件夹里还没有讲义。新建一个 .mdx 文件，保存后就会出现在这里。</Text>
              </If>
            </Room.Provider>
            <If
              when={!book().cut}
              else={
                <If when={book().authors.length}>
                <View style={{ gap: t.space[4], alignItems: "flex-start" }}>
                  <Text style={{ ...t.type.caption, color: ink("secondary") }}>{"节选自《" + book().title + "》，" + book().authors.join("、")}</Text>
                  <Whole book={book()} />
                </View>
                </If>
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
      <If when={!book().cut && !docked()}>
        <Sheet
          open={menu()}
          side="left"
          accessibilityLabel="目录"
          onOpenChange={(e) => menu.set(e.open)}
          popupStyle={{ width: Math.min(t.reader.side, windowSize().width - t.space[32]), backgroundColor: ink("sidebar"), boxShadow: depth("float") }}
          backdropStyle={{ backgroundColor: tint("scrim") }}
        >
          <Contents book={book()} current={current()?.id} onSelect={go} onRestart={restart} onHide={() => menu.set(false)} />
        </Sheet>
      </If>
    </View>
    <If when={book().preview}>
      <Faults draft={book().preview!} current={current()?.id} />
    </If>
    </View>
  );
}
