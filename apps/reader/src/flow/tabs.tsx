import { Scroll, Text, View, computed, type InputRef, type JSX } from "nsh";
import { Row, Rows, pad } from "../ui/design/row";
import { Empty } from "../ui/design/waiting";
import { Action } from "../ui/design/button";
import { SearchBox } from "../ui/design/search";
import { compact, ink, t, tint, tool, type } from "../ui/design/theme";
import { Bar, Bleed, Caption, Column, Flush, Keys, Title, inTurn, inner, tail, top, wide } from "./parts";
import { covered } from "./dock";
import { Tap, outline } from "../ui/design/tap";
import type { Flow, Route, Scored } from "./course";
import { Named as Block, Strip, Tile, Tiles } from "./blocks";
import { Marks, learn, onward } from "./drill";
import { named, said, type Named, type Piece } from "./find";
import type { Exam, Point } from "./outline";
import { joined, many, tr } from "../ui/words";

function Heading(props: { children: string }) {
  return (
    <Text role="header" style={{ ...type().heading, color: ink("title") }}>
      {props.children}
    </Text>
  );
}
// On a phone the main button is as wide as the column.
const wideButton = () => ({ alignItems: compact() ? ("stretch" as const) : ("flex-start" as const) });

// What fits without turning the page into a list.
const shown = 4;

// A set is a sheet of its own, handed in as a whole. It keeps the marks it came back with.
function Sheet(props: { set: Exam; note?: string; scores?: Scored[]; onPress: () => void }) {
  const { set } = props;
  return (
    <Tap
      id={"set-" + set.id}
      label={joined(set.title, props.note)}
      onPress={props.onPress}
      rest={ink("canvas")}
      line={outline(tint("divider"))}
      corner={t.radius.panel}
      class="justify-between"
      style={{
        flexGrow: 1,
        flexBasis: 0,
        minWidth: t.space[32] * 4,
        maxWidth: t.reader.side,
        minHeight: t.space[32] * 4,
        padding: t.space[16],
        gap: t.gap.block,
      }}
    >
      <Text style={{ ...tool.prompt, color: ink("title") }}>{set.title}</Text>
      <View style={{ gap: t.gap.inline }}>
        <Marks count={set.questions.length} scores={props.scores} />
        <If when={!!props.note}>
          <Caption>{props.note}</Caption>
        </If>
      </View>
    </Tap>
  );
}

function First(props: { id: string; title: string; flow: Flow; points: Point[]; children: JSX.Element }) {
  return (
    <View testID={props.id} style={{ gap: t.gap.paragraph }}>
      <Heading>{props.title}</Heading>
      <Bleed>
        <View
          style={{
            backgroundColor: ink("experiment"),
            borderRadius: compact() ? 0 : t.pilot.stage.corner,
            borderCurve: "continuous",
            padding: inner(),
            gap: t.gap.block,
          }}
        >
          <View testID={props.id + "-names"} class="flex-row flex-wrap" style={{ rowGap: t.space[12] }}>
            <Each of={props.points.slice(0, shown)} key={(p) => p.id}>
              {(p) => (
                <View style={{ width: compact() ? "50%" : "25%", paddingRight: t.space[8] }}>
                  <Block tray mark={props.flow.mark(p().id)} title={p().title} />
                </View>
              )}
            </Each>
          </View>
          <If when={props.points.length > shown}>
            <Caption>{many("flow.practice.more", props.points.length - shown)}</Caption>
          </If>
          <View style={wideButton()}>{props.children}</View>
        </View>
      </Bleed>
    </View>
  );
}

export function PracticeTab(props: { flow: Flow }) {
  const { flow } = props;
  const pending = () => flow.pending("review");
  const waiting = () => {
    const now = pending();
    return now ? now.questions.filter((_, i) => now.answers[i].knew === undefined).map((q) => flow.owner(q.id)!) : flow.due();
  };
  const unsure = () => flow.book().chapters.flatMap((_, c) => flow.unsure(c));
  const here: Route = { page: "practice" };
  // The sets lie below, and come right after.
  const there = inTurn(1, () => false);
  const next = () => onward(flow, unsure(), here, here, true);
  const score = (set: Exam) => {
    const last = flow.own().results[set.id];
    return flow.pending("set-" + set.id) ? tr("flow.practice.unfinished") : last ? tr("flow.practice.last", { right: last.right, all: last.total }) : undefined;
  };
  return (
    <Scroll class="flex-1" testID="practice">
      <Column top={top()} bottom={tail(covered())}>
        <View style={{ gap: t.space[32] }}>
          <Title>{tr("flow.tab.practice")}</Title>
          {/* The one thing most worth doing now. With nothing to say, it is not there. */}
          <If
            when={waiting().length > 0}
            else={
              <If when={!!next()}>
                <First id="unsure" title={tr("flow.state.missed")} flow={flow} points={unsure()}>
                  <Action id="unsure-next" variant="primary" label={next()?.label ?? ""} onPress={() => next()?.go()} />
                </First>
              </If>
            }
          >
            <First id="review" title={tr("flow.practice.review")} flow={flow} points={waiting()}>
              <Action
                id="review-start"
                variant="primary"
                label={tr(pending() ? "flow.practice.reviewMore" : "flow.practice.reviewStart")}
                onPress={flow.reviewDue}
              />
            </First>
          </If>
          <View style={{ gap: t.gap.inline }}>
            <Heading>{tr("flow.practice.chapters")}</Heading>
            <Rows>
              {flow.book().chapters.map((chapter, i) => (
                <Row
                  id={"chapter-" + i}
                  title={tr("flow.chapter", { n: i + 1, title: chapter.title })}
                  below={<View style={{ paddingTop: t.space[4] }}><Strip flow={flow} chapter={i} /></View>}
                  spoken={flow.unsure(i).length ? many("flow.practice.unsure", flow.unsure(i).length) : undefined}
                  right={flow.pending("pass-" + i) ? tr("flow.practice.unfinished") : undefined}
                  trailing
                  onPress={() => flow.route.set({ page: "chapter", index: i })}
                />
              ))}
            </Rows>
          </View>
          <If when={flow.book().sets.length > 0 && there(0)}>
            <View style={{ gap: t.gap.inline }}>
              <Heading>{tr("flow.practice.sets")}</Heading>
              <View class="flex-row flex-wrap" style={{ gap: t.space[12] }}>
                {flow.book().sets.map((set) => (
                  <Sheet
                    set={set}
                    note={score(set)}
                    scores={flow.own().rounds["set-" + set.id] && flow.scores(flow.own().rounds["set-" + set.id])}
                    onPress={() => {
                      if (flow.pending("set-" + set.id)) flow.openSet(set);
                      // Done before: what came of it, with the way to do it again.
                      else if (flow.own().rounds["set-" + set.id]) flow.route.set({ page: "drill", round: "set-" + set.id });
                      else flow.route.set({ page: "set", id: set.id });
                    }}
                  />
                ))}
              </View>
            </View>
          </If>
        </View>
      </Column>
    </Scroll>
  );
}

// For someone who comes with some knowledge: the questions of a chapter, without its lessons.
export function ChapterPage(props: { flow: Flow; index: number }) {
  const { flow, index } = props;
  const chapter = flow.book().chapters[index];
  const sections = chapter.sections.filter((s) => flow.asks(s.steps).length);
  const there = inTurn(sections.length, (i) => i < shown);
  const back = () => flow.go("practice");
  const list: Route = { page: "chapter", index };
  const points = flow.unsure(index);
  const next = onward(flow, points, list, list, true);
  return (
    <View class="flex-1" testID="chapter">
      <Keys map={{ escape: back }} />
      <Column>
        <Flush>
          <Bar left={<Action id="chapter-back" shell icon="back" iconOnly label={tr("flow.back.practice")} onPress={back} />} />
        </Flush>
      </Column>
      <Scroll class="flex-1">
        <Column top={top()} bottom={tail()}>
          <View style={{ gap: t.space[32] }}>
            <View style={{ gap: t.gap.block }}>
              <Title>{tr("flow.chapter", { n: index + 1, title: chapter.title })}</Title>
              <If when={sections.length > 0} else={
                <Empty
                  of="tile"
                  icon="book"
                  title={tr("flow.practice.unwritten")}
                  way={{
                    id: "chapter-learn",
                    label: tr("flow.practice.toChapter"),
                    run: () => {
                      flow.chapter.set(index);
                      flow.show(undefined, chapter.sections[0].id);
                    },
                  }}
                />
              }>
                <View style={{ gap: t.gap.paragraph }}>
                  <View style={{ gap: t.gap.action, flexDirection: compact() ? "column" : "row" }}>
                    <Action
                      id="chapter-start"
                      variant="primary"
                      label={tr(flow.pending("pass-" + index) ? "flow.practice.resume" : "flow.practice.whole")}
                      onPress={() => flow.passChapter(index)}
                    />
                    <If when={!!next}>
                      <View testID="unsure">
                        <Action id="unsure-next" variant="secondary" label={next?.label ?? ""} onPress={() => next?.go()} />
                      </View>
                    </If>
                  </View>
                  <Caption>{tr("flow.practice.how")}</Caption>
                </View>
              </If>
            </View>
            {sections.map((section, i) => (
              <If when={there(i)}>
              <View style={{ gap: t.gap.paragraph }}>
                <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
                  <View class="flex-1">
                    <Heading>{section.number + " " + section.title}</Heading>
                  </View>
                  <View style={{ marginRight: -pad() }}>
                    <Action
                      id={"pass-" + section.id}
                      snug
                      label={tr(flow.pending("pass-" + section.id) ? "flow.practice.resume" : "flow.practice.section")}
                      accessibilityLabel={tr(flow.pending("pass-" + section.id) ? "flow.practice.resumeNamed" : "flow.practice.sectionNamed", { title: section.title })}
                      onPress={() => flow.passSection(section)}
                    />
                  </View>
                </View>
                <Tiles>
                  {flow.asks(section.steps).map((point) => (
                    <Tile flow={flow} point={point} onPress={() => learn(flow, point, points, list)} />
                  ))}
                </Tiles>
              </View>
              </If>
            ))}
          </View>
        </Column>
      </Scroll>
    </View>
  );
}

// The line of the lesson, the words that were typed standing out of it.
function Quote(props: { pieces: Piece[] }) {
  return (
    <Text style={{ ...t.type.nav, color: ink("secondary"), numberOfLines: 2 }}>
      {props.pieces.map((p) => (p.lit ? <Text style={{ fontWeight: t.weight.strong, color: ink("title") }}>{p.text}</Text> : p.text))}
    </Text>
  );
}

export function SearchPage(props: { flow: Flow }) {
  const { flow } = props;
  const names = computed(() => named(flow.book(), flow.query()));
  const lines = computed(() => said(flow.book(), flow.query(), names()));
  const back = () => flow.go("learn");
  // Straight to the lesson. A name without one still has its place on the map.
  const go = (hit: Named) => {
    if (hit.point?.lesson) return flow.lookUp(hit.point);
    if (hit.point) return flow.show(hit.point);
    flow.chapter.set(hit.section.chapter);
    flow.show(undefined, hit.section.id);
  };
  const first = () => {
    if (names()[0]) go(names()[0]);
    else if (lines()[0]) flow.lookUp(lines()[0].point, lines()[0].passage);
  };
  // Back from a lesson the list is wanted, not the keyboard over it.
  const anew = !flow.query();
  let field: InputRef | undefined;
  return (
    <View class="flex-1" testID="search">
      <Keys map={{ escape: back }} />
      {/* As far down as the button on the map that leads here. */}
      <Column top={wide() ? t.space[16] : 0}>
        <Flush>
          <Bar left={<Action id="search-back" shell icon="back" iconOnly label={tr("flow.back.map")} onPress={back} />}>
            <SearchBox
              id="search-field"
              value={flow.query()}
              change={(v) => flow.query.set(v)}
              ready={(node) => {
                if (field) return;
                field = node;
                if (anew) requestAnimationFrame(() => node.focus());
              }}
              submit={first}
              label={tr("flow.search.label")}
              placeholder={tr("flow.search.placeholder")}
            />
          </Bar>
        </Flush>
      </Column>
      <Scroll class="flex-1" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Column top={t.space[8]} bottom={tail()}>
          <If when={!names().length && !lines().length}>
            <If when={!!flow.query().trim()} else={<Caption>{tr("flow.search.about")}</Caption>}>
              <Empty id="none" of="tile" icon="search" title={tr("flow.search.none", { words: flow.query().trim() })} says={tr("flow.search.other")} />
            </If>
          </If>
          <View style={{ gap: t.gap.block }}>
            <If when={names().length > 0}>
              <Rows>
                <Each of={names()} key={(h) => h.id}>
                  {(hit) => <Row id={"hit-" + hit().id} title={hit().title} hint={hit().hint} onPress={() => go(hit())} />}
                </Each>
              </Rows>
            </If>
            <If when={lines().length > 0}>
              <View testID="lines" style={{ gap: t.gap.label }}>
                <Text role="header" style={{ ...t.type.control, color: ink("secondary") }}>{tr("flow.search.lines")}</Text>
                <Rows>
                  {/* A new sentence is a new row: its words are not signals. */}
                  <Each of={lines()} key={(l) => l.id + l.pieces.map((p) => (p.lit ? "[" + p.text + "]" : p.text)).join("")}>
                    {(line) => (
                      <Row
                        id={"line-" + line().id}
                        title={line().point.title}
                        right={line().section.number}
                        below={<Quote pieces={line().pieces} />}
                        spoken={line().pieces.map((p) => p.text).join("")}
                        onPress={() => flow.lookUp(line().point, line().passage)}
                      />
                    )}
                  </Each>
                </Rows>
              </View>
            </If>
          </View>
        </Column>
      </Scroll>
    </View>
  );
}
