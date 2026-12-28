import { Scroll, Text, View, setColorScheme, signal, type InputRef } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { Disclosure } from "../../src/ui/design/disclosure";
import { SearchBox } from "../../src/ui/design/search";
import { slidingThumb } from "../../src/ui/design/thumb";
import { compact, hit, ink, quietMotion, ring, t, tint, tool, type } from "../../src/ui/design/theme";
import { Bar, Caption, Column, Flush, Row, Rows, Title, top } from "./parts";
import { BookRows } from "./map";
import type { Flow } from "./course";
import { find, type Hit } from "./outline";

function Heading(props: { children: string }) {
  return (
    <Text role="header" style={{ ...type().heading, color: ink("title") }}>
      {props.children}
    </Text>
  );
}
// On a phone the main button is as wide as the column.
const wideButton = () => ({ alignItems: compact() ? ("stretch" as const) : ("flex-start" as const) });

export function PracticeTab(props: { flow: Flow }) {
  const { flow } = props;
  const sections = signal(false);
  const pending = () => flow.pending("mix");
  const missed = () => flow.mistakes().length;
  const ready = () => flow.mix().length;
  return (
    <Scroll class="flex-1" testID="practice">
      <Column top={top()} bottom={t.pilot.page.end}>
        <View style={{ gap: t.gap.block }}>
          <Title>练习</Title>
          <If
            when={ready() > 0 || !!pending()}
            else={
              <View style={{ gap: t.gap.paragraph, ...wideButton() }}>
                <Caption>练习题来自学过的内容。先学完一个知识点，这里就能开始。</Caption>
                <Action id="practice-read" variant="primary" label="先去学第一个" onPress={flow.resume} />
              </View>
            }
          >
            <View style={{ gap: t.gap.inline, ...wideButton() }}>
              <Action
                id="practice-start"
                variant="primary"
                label={pending() ? "继续练习" : "开始练习"}
                onPress={flow.practice}
              />
              <Caption>
                {pending()
                  ? "做到第 " + (pending()!.index + 1) + " 题，共 " + pending()!.questions.length + " 题"
                  : ready() + " 题" + (missed() ? "，先练上次没做对的" : "") + "。答题结果会用来安排复习。"}
              </Caption>
            </View>
          </If>
          <Rows>
            <If when={missed() > 0}>
              <Row id="mistakes" title="错题" right={missed() + " 题"} trailing onPress={() => flow.redo()} />
            </If>
            <If when={flow.practicable().length > 0}>
              <Row
                id="by-section"
                title="按小节练"
                right={sections() ? "收起" : undefined}
                trailing={!sections()}
                onPress={() => sections.set(!sections())}
              />
              <Disclosure open={sections()}>
                <View style={{ paddingLeft: t.space[16] }}>
                  <Each of={flow.practicable()} key={(section) => section.id}>
                    {(section) => {
                      const state = () => {
                        const outcomes = flow.ofSection(section()).map((id) => flow.own().outcomes[id]);
                        const owed = outcomes.filter((o) => o === "wrong" || o === "unsure").length;
                        if (flow.pending("section-" + section().id)) return "没做完";
                        if (owed) return owed + " 题没掌握";
                        return outcomes.some((o) => o === undefined) ? outcomes.length + " 题" : "全对";
                      };
                      return (
                        <Row
                          id={"practise-" + section().id}
                          title={section().number + " " + section().title}
                          right={state()}
                          onPress={() => flow.practiceSection(section())}
                        />
                      );
                    }}
                  </Each>
                </View>
              </Disclosure>
            </If>
            <If when={!!flow.book().exam}>
              <Row
                id="exam"
                title={flow.book().exam?.title ?? ""}
                right={
                  flow.pending("exam")
                    ? "没做完"
                    : flow.own().exam
                      ? "上次 " + flow.own().exam!.right + " / " + flow.own().exam!.total
                      : undefined
                }
                trailing
                onPress={() => (flow.pending("exam") ? flow.exam() : flow.route.set({ page: "exam" }))}
              />
            </If>
          </Rows>
        </View>
      </Column>
    </Scroll>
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
  const answered = () => Object.values(flow.own().outcomes);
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
            <If when={flow.mistakes().length > 0}>
              <Rows>
                <Row
                  id="mine-mistakes"
                  title="还要再练"
                  right={flow.mistakes().length + " 题"}
                  trailing
                  onPress={() => flow.redo("mine")}
                />
              </Rows>
            </If>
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
