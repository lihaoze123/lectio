import { Scroll, Text, View, setColorScheme, signal, type InputRef, type JSX } from "nsh";
import { Button, Radio, RadioGroup } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { SearchBox } from "../../src/ui/design/search";
import { slidingThumb } from "../../src/ui/design/thumb";
import { compact, hit, ink, quietMotion, ring, t, tint, tool, type } from "../../src/ui/design/theme";
import { Bar, Bleed, Caption, Column, Flush, Keys, Row, Rows, Title, inner, top } from "./parts";
import { BookRows } from "./map";
import { respond } from "../../src/ui/design/motion";
import type { Flow, Route, Scored } from "./course";
import { Named, Strip, Tile, Tiles } from "./blocks";
import { Marks, learn, onward } from "./drill";
import { find, type Exam, type Hit, type Point } from "./outline";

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
  const line = () => "inset 0 0 0 " + t.optical.step + "px " + tint("divider");
  return (
    <Button
      testID={"set-" + set.id}
      accessibilityLabel={[set.title, props.note].filter(Boolean).join("，")}
      onPress={props.onPress}
      class="justify-between"
      style={{
        flexGrow: 1,
        flexBasis: 0,
        minWidth: t.space[32] * 4,
        maxWidth: t.reader.side,
        minHeight: t.space[32] * 4,
        padding: t.space[16],
        gap: t.gap.block,
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: ink("canvas"),
        boxShadow: line(),
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring(line()) }}
    >
      <Text style={{ ...tool.prompt, color: ink("title") }}>{set.title}</Text>
      <View style={{ gap: t.gap.inline }}>
        <Marks count={set.questions.length} scores={props.scores} />
        <If when={!!props.note}>
          <Caption>{props.note}</Caption>
        </If>
      </View>
    </Button>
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
          <View testID={props.id + "-names"} class="flex-row flex-wrap" style={{ columnGap: t.space[32], rowGap: t.space[12] }}>
            <Each of={props.points.slice(0, shown)} key={(p) => p.id}>
              {(p) => <Named mark={props.flow.mark(p().id)} title={p().title} />}
            </Each>
          </View>
          <If when={props.points.length > shown}>
            <Caption>{"还有 " + (props.points.length - shown) + " 个"}</Caption>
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
  const next = () => onward(flow, unsure(), here, here, true);
  const score = (set: Exam) => {
    const last = flow.own().results[set.id];
    return flow.pending("set-" + set.id) ? "没做完" : last ? "上次 " + last.right + " / " + last.total : undefined;
  };
  return (
    <Scroll class="flex-1" testID="practice">
      <Column top={top()} bottom={t.pilot.page.end}>
        <View style={{ gap: t.space[32] }}>
          <Title>练习</Title>
          {/* The one thing most worth doing now. With nothing to say, it is not there. */}
          <If
            when={waiting().length > 0}
            else={
              <If when={!!next()}>
                <First id="unsure" title="还不会" flow={flow} points={unsure()}>
                  <Action id="unsure-next" variant="primary" label={next()?.label ?? ""} onPress={() => next()?.go()} />
                </First>
              </If>
            }
          >
            <First id="review" title="复习" flow={flow} points={waiting()}>
              <Action
                id="review-start"
                variant="primary"
                label={pending() ? "继续复习" : "开始复习"}
                onPress={flow.reviewDue}
              />
            </First>
          </If>
          <View style={{ gap: t.gap.inline }}>
            <Heading>做题</Heading>
            <Rows>
              {flow.book().chapters.map((chapter, i) => (
                <Row
                  id={"chapter-" + i}
                  title={"第 " + (i + 1) + " 章 " + chapter.title}
                  below={<View style={{ paddingTop: t.space[4] }}><Strip flow={flow} chapter={i} /></View>}
                  spoken={flow.unsure(i).length ? flow.unsure(i).length + " 个还不会" : undefined}
                  right={flow.pending("pass-" + i) ? "没做完" : undefined}
                  trailing
                  onPress={() => flow.route.set({ page: "chapter", index: i })}
                />
              ))}
            </Rows>
          </View>
          <If when={flow.book().sets.length > 0}>
            <View style={{ gap: t.gap.inline }}>
              <Heading>题集</Heading>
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
  const back = () => flow.go("practice");
  const list: Route = { page: "chapter", index };
  const points = flow.unsure(index);
  const next = onward(flow, points, list, list, true);
  return (
    <View class="flex-1" testID="chapter">
      <Keys map={{ escape: back }} />
      <Column>
        <Flush>
          <Bar left={<Action id="chapter-back" shell icon="back" iconOnly label="返回练习" onPress={back} />} />
        </Flush>
      </Column>
      <Scroll class="flex-1">
        <Column top={top()} bottom={t.pilot.page.end}>
          <View style={{ gap: t.space[32] }}>
            <View style={{ gap: t.gap.block }}>
              <Title>{"第 " + (index + 1) + " 章 " + chapter.title}</Title>
              <If when={sections.length > 0} else={<Caption>样张里还没写这一章的题。</Caption>}>
                <View style={{ gap: t.gap.paragraph }}>
                  <View style={{ gap: t.gap.action, flexDirection: compact() ? "column" : "row" }}>
                    <Action
                      id="chapter-start"
                      variant="primary"
                      label={flow.pending("pass-" + index) ? "接着做" : "整章做一遍"}
                      onPress={() => flow.passChapter(index)}
                    />
                    <If when={!!next}>
                      <View testID="unsure">
                        <Action id="unsure-next" variant="secondary" label={next?.label ?? ""} onPress={() => next?.go()} />
                      </View>
                    </If>
                  </View>
                  <Caption>每个知识点一道题。会的直接过，不会的再去学。</Caption>
                </View>
              </If>
            </View>
            {sections.map((section) => (
              <View style={{ gap: t.gap.paragraph }}>
                <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
                  <View class="flex-1">
                    <Heading>{section.number + " " + section.title}</Heading>
                  </View>
                  <View style={{ marginRight: -t.component.control.padX }}>
                    <Action
                      id={"pass-" + section.id}
                      label={flow.pending("pass-" + section.id) ? "接着做" : "只做这节"}
                      accessibilityLabel={(flow.pending("pass-" + section.id) ? "接着做 " : "只做 ") + section.title}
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
            ))}
          </View>
        </Column>
      </Scroll>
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

export function MineTab(props: { flow: Flow; exit?: () => void }) {
  const { flow } = props;
  const schemes = ["light", "dark", "system"] as const;
  const sure = signal(false);
  const answered = () => Object.keys(flow.own().knew);
  const stats = () => {
    const { done, all } = flow.count(flow.book());
    return [
      { label: "学完的知识点", value: done + " / " + all },
      { label: "做过的题", value: String(answered().length) },
    ];
  };
  return (
    <Scroll class="flex-1" testID="mine">
      <Column top={top()} bottom={t.pilot.page.end}>
        <View style={{ gap: t.space[32] }}>
          <Title>我的</Title>
          <View style={{ gap: t.gap.inline }}>
            <Heading>教材</Heading>
            <Rows>
              <BookRows flow={flow} />
            </Rows>
          </View>
          <View style={{ gap: t.gap.intro }}>
            <Heading>学习记录</Heading>
            {stats().map((row) => (
              <View class="flex-row justify-between" accessible accessibilityLabel={row.label + "，" + row.value}>
                <Text style={{ ...type().body, color: ink("body") }}>{row.label}</Text>
                <Text style={{ ...type().body, color: ink("title"), fontVariant: "tabular-nums" }}>{row.value}</Text>
              </View>
            ))}
          </View>
          <View style={{ gap: t.gap.paragraph }}>
            <Heading>设置</Heading>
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
            <Rows>
              <If
                when={sure()}
                else={<Row id="clear" title="清除学习记录" onPress={() => sure.set(true)} />}
              >
                <Row
                  id="clear-sure"
                  tone="error"
                  title="确定清除？两本教材的进度和做题记录都会清空"
                  onPress={() => {
                    flow.clear();
                    sure.set(false);
                  }}
                />
                <Row id="clear-keep" title="保留" onPress={() => sure.set(false)} />
              </If>
              <Row id="wait" title="样张用：把日子往后拨 3 天，看看哪些该复习" onPress={() => { flow.wait(3); flow.go("practice"); }} />
              <If when={!!props.exit}>
                <Row id="flow-exit" title="退出，回到 Playground" onPress={() => props.exit?.()} />
              </If>
            </Rows>
          </View>
        </View>
      </Column>
    </Scroll>
  );
}

export function SearchPage(props: { flow: Flow }) {
  const { flow } = props;
  const query = signal("");
  const hits = () => find(flow.book(), query());
  const back = () => flow.go("learn");
  // Straight to the lesson. A name without one still has its place on the map.
  const go = (hit?: Hit) => {
    if (!hit) return;
    if (!hit.step) {
      flow.chapter.set(hit.section.chapter);
      return flow.show(undefined, hit.section.id);
    }
    if (hit.step.kind === "point" && hit.step.lesson) flow.open(hit.step);
    else flow.show(hit.step);
  };
  let field: InputRef | undefined;
  return (
    <View class="flex-1" testID="search">
      <Column>
        <Flush>
          <Bar left={<Action id="search-back" shell icon="back" iconOnly label="返回地图" onPress={back} />}>
            <SearchBox
              id="search-field"
              value={query()}
              change={(v) => query.set(v)}
              ready={(node) => {
                if (field) return;
                field = node;
                requestAnimationFrame(() => node.focus());
              }}
              submit={() => go(hits()[0])}
              label="查找知识点"
              placeholder="想找什么？比如 FIFO"
            />
          </Bar>
        </Flush>
      </Column>
      <Scroll class="flex-1" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Column top={t.space[8]} bottom={t.pilot.page.end}>
          <If
            when={hits().length > 0}
            else={
              <Caption>
                {query().trim() ? "没有找到。换个说法试试。" : "输入知识点或小节的名字，在《" + flow.book().title + "》里找。"}
              </Caption>
            }
          >
            <Rows>
              <Each of={hits()} key={(h) => h.id}>
                {(hit) => (
                  <Row id={"hit-" + hit().id} title={hit().title} hint={hit().hint} onPress={() => go(hit())} />
                )}
              </Each>
            </Rows>
          </If>
        </Column>
      </Scroll>
    </View>
  );
}
