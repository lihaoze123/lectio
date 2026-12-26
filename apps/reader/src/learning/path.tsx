import { numericContext, reviewLabel } from "./behavior";
import {
  batch,
  cleanup,
  signal,
  type ScrollRef,
  type InputRef,
  safeArea,
  inputModality,
  keyboardFrame,
  Keyboard,
  Scroll,
  effect,
  computed,
  Canvas,
  View,
  Text,
  fontScale,
  windowSize,
  type ViewRef,
} from "nsh";
import { Button } from "nsh/base";
import { Action } from "../ui/design/button";
import { Label, inset, wide, Lead, Line, Lines, chapterNumber, motion } from "../ui/design/library";
import { catalog, search, explanationHint, chapterMatch, scopedQuery, type Catalog } from "./catalog";
import { SearchBox } from "../ui/design/search";
import { Heading, Note, Body } from "../ui/design/type";
import { SymbolIcon } from "../ui/design/symbols";
import { compact, reduced, ink, ring, t, type } from "../ui/design/theme";
import {
  conceptEvidence,
  describeEvidence,
  explanations,
  mastery,
  planFor,
  nodeKey,
  type MapPoint,
  type Session,
} from "./state";
import { display } from "./behavior";
import { Reviewed, OriginalInput } from "./response";
import { isRubric, rubricTime, rubricOrigin } from "./rubric";
import { Revise } from "./rubric-history";
import { lastExam, mistakePlan, responseLabel, type Evidence } from "./drill-state";
import { LocalPractice, PracticeOffer } from "./drill";
import type { ShowPanel } from "./shell";

type Props = { s: Session; show: ShowPanel };
const size = t.hit.touch;
const half = size / 2;
const wave = [0, 1, 2, 2, 1, 0];
const indent = (i: number) => t.space[8] + wave[i % wave.length] * (compact() ? t.space[16] : t.space[32]);

function chapterName(n: number, title: string) {
  return "第 " + n + " 节　" + title;
}
export function Path(props: Props) {
  const { s, show } = props;
  const book = s.book();
  const index = catalog(book);
  const layer = s.mapLayer;
  const query = s.query;
  const mode = () => layer() !== "path";
  const short = () => windowSize().height < t.window.short;
  const constrained = () => short() || windowSize().width / fontScale() < t.window.short;
  const chapter = () =>
    !active().lecture ? "跨节练习" : "第 " + active().number + " 节，共 " + book.lectures.length + " 节";
  const records = computed(() => conceptEvidence(book, s.events()));
  const waiting = computed(() =>
    index.rows.filter(
      (r) =>
        r.concept &&
        (describeEvidence(records().get(r.id) ?? [], r.concept.objectives).pending.length > 0 ||
          !!mistakePlan(book, records().get(r.id) ?? [])),
    ),
  );
  const results = computed<ReturnType<typeof search>>(() =>
    query().trim() ? search(index, query()) : layer() === "review" ? waiting() : index.rows,
  );
  const targetChapter = computed(() => chapterMatch(index, query()));
  const bookmarked = () => s.progress().studyNode || "";
  const runs = index.runs;
  const selected = computed(
    () => index.rows.find((r) => r.id === (s.progress().node || bookmarked())) ?? index.rows[0],
  );
  const run = computed(() => {
    const id = selected()?.id;
    const lecture = s.progress().node ? s.progress().mapLecture : s.progress().studyLecture;
    const home = runs.findIndex((items) =>
      items.some((r) => r.id === id && r.lecture?.id === (lecture ?? selected()?.lecture?.id)),
    );
    return home >= 0
      ? home
      : Math.max(
          0,
          runs.findIndex((items) => items.some((r) => r.id === id)),
        );
  });
  const active = () => runs[run()]?.[0];
  const via = () => s.progress().mapTrail?.at(-1);
  const parentLabel = () => {
    const lecture = index.chapters.find((c) => c.lecture.id === via()?.lecture);
    const target = index.rows.find((r) => r.id === via()?.node);
    return (
      "回到" +
      (lecture ? "第 " + (lecture.i + 1) + " 节" : "") +
      (target && target.title.length <= 7 ? " " + target.title : "")
    );
  };
  const shared = index.rows.filter((r) => r.plan && !r.lecture);
  const sections = index.chapters.filter((c) => c.rows.length > 0);
  const chunk = 10;
  const group = signal(0);
  const groups = Array.from({ length: Math.ceil(sections.length / chunk) }, (_, i) => i);
  const range = () => sections.slice(group() * chunk, group() * chunk + chunk);
  const groupLabel = (g: number) =>
    sections[g * chunk].i + 1 + "–" + (sections[Math.min((g + 1) * chunk, sections.length) - 1].i + 1);
  function openGroup(g: number) {
    if (!groups.includes(g)) return;
    indexTarget = undefined;
    group.set(g);
    resultsScroll?.scrollTo({ y: 0, animated: false });
  }
  let indexTarget: string | undefined;
  function chapters() {
    indexTarget = active()?.lecture?.id;
    Keyboard.dismiss();
    query.set("");
    resultOffset = 0;
    resultTarget = undefined;
    group.set(Math.max(0, Math.floor(sections.findIndex((c) => c.lecture === active()?.lecture) / chunk)));
    layer.set("chapters");
  }
  const origin = () => index.rows.find((r) => r.id === bookmarked());
  const originLecture = () => s.progress().studyLecture ?? origin()?.lecture?.id;
  const away = () =>
    !!origin() && !runs[run()]?.some((r) => r.id === bookmarked() && r.lecture?.id === originLecture());
  const refMap = new Map<string, ViewRef>();
  let input: InputRef | undefined;
  const wrap = () => ({ maxWidth: t.reader.measure + 2 * inset(), paddingHorizontal: inset() });
  let resultOffset = s.findOffset();
  let resultsScroll: ScrollRef | undefined;
  const recent = () => s.progress().lookup;
  const resultRefs = new Map<string, ViewRef>();
  let resultTarget: MapPoint | undefined;
  let browsingPoint: MapPoint | undefined;
  let listWidth = 0;
  let listHeight = 0,
    listStart = 0,
    windowHeight = 0,
    queued = false;
  const rowBoxes = new Map<string, { y: number; height: number; width: number }>();
  // Offscreen controls may not have a native view to reveal. Collect list
  // coordinates during layout and center the identified occurrence after reflow.
  function positionResult() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (layer() !== "search") return;
      const target = resultTarget;
      const box = target && rowBoxes.get(target.node);
      const place = target ? results().findIndex((r) => r.id === target.node) : -1;
      if (target && box && Math.abs(box.width - listWidth) < 1 && place >= 0) {
        const y =
          place === results().length - 1
            ? listStart + listHeight
            : Math.max(0, listStart + box.y - Math.max(0, (windowHeight - box.height) / 2));
        resultsScroll?.scrollTo({ y, animated: false });
        // Layout events from virtualised offscreen rows may describe a
        // previous width. Recheck against the mounted row after scrolling.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (layer() !== "search" || resultTarget !== target) return;
            const node = resultRefs.get(target.node);
            node?.reveal({ vertical: "center", animated: false });
            if (inputModality() === "keyboard") node?.focus();
          }),
        );
      } else if (place >= 0 && listHeight > 0) {
        resultsScroll?.scrollTo({
          y: Math.max(0, listStart + (listHeight * (place + 0.5)) / results().length - windowHeight / 2),
          animated: false,
        });
      } else if (resultOffset) resultsScroll?.scrollTo({ y: resultOffset, animated: false });
    });
  }
  function submitSearch() {
    const chapter = targetChapter();
    if (!query().trim()) return;
    if (resultOffset <= t.space[12]) {
      if (chapter) select(chapter.rows[0].id, false, chapter.lecture.id);
      else if (results()[0]?.approximate) resultRefs.get(results()[0].id)?.focus();
      else if (results().length) inspect(results()[0]);
      return;
    }
    const entry = results().find((r) => {
      const box = rowBoxes.get(r.id);
      if (!box) return false;
      const y = listStart + box.y - resultOffset;
      return y >= -1 && y < windowHeight;
    });
    if (entry) {
      resultRefs.get(entry.id)?.focus();
      resultRefs.get(entry.id)?.reveal({ vertical: "nearest", animated: false });
    }
  }
  function preferred(row: Catalog["rows"][number]) {
    if (row.places.length < 2 || scopedQuery(query()).number !== undefined) return row;
    const prefer =
      row.id === bookmarked()
        ? originLecture()
        : s.progress().node === row.id
          ? s.progress().mapLecture
          : undefined;
    const lecture = row.places.find((c) => c.id === prefer);
    return lecture && row.match.includes(scopedQuery(query()).term)
      ? { ...row, lecture, number: book.lectures.indexOf(lecture) + 1 }
      : row;
  }
  function resultHint(row: Catalog["rows"][number]) {
    const item = preferred(row);
    if (!item.lecture) return explanationHint(item, query());
    const locations =
      item.places.length > 1 && scopedQuery(query()).number === undefined
        ? [item.lecture, ...item.places.filter((place) => place !== item.lecture)]
            .slice(0, 4)
            .map((l) => book.lectures.indexOf(l) + 1)
            .join("、") + (item.places.length > 4 ? " 等" : "")
        : String(item.number);
    return "第 " + locations + " 节　" + explanationHint(item, query());
  }
  function restoreResults() {
    const value = recent();
    if (!value) return;
    // A map round trip preserves the controller but remounts the scroll
    // view. The old row coordinates may belong to a different measure.
    rowBoxes.clear();
    resultRefs.clear();
    listHeight = listStart = windowHeight = listWidth = 0;
    browsingPoint = undefined;
    resultOffset = value.offset;
    resultTarget = value.point;
    batch(() => {
      query.set(value.query);
      layer.set("search");
    });
    positionResult();
  }
  const close = () => {
    Keyboard.dismiss();
    s.resetFind();
  };
  // Keep the last settled query even when a reader never opens a result.
  // A later click stores its exact occurrence instead. Do not record input
  // method composition or overwrite the destination of a pending return.
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => {
    if (saveTimer !== undefined) clearTimeout(saveTimer);
  });
  function keepSearch() {
    if (saveTimer !== undefined) clearTimeout(saveTimer);
    if (layer() !== "search" || !query().trim() || resultTarget) return;
    saveTimer = setTimeout(() => {
      if (s.route() !== "map" || s.book() !== book || layer() !== "search" || !query().trim() || resultTarget)
        return;
      const old = recent();
      if (old?.query === query() && old.offset === resultOffset) return;
      const row =
        resultOffset > 0 &&
        results().find((r) => {
          const box = rowBoxes.get(r.id);
          return !!box && listStart + box.y + box.height / 2 >= resultOffset + windowHeight / 2;
        });
      const target = row ? preferred(row) : undefined;
      browsingPoint = target ? { node: target.id, lecture: target.lecture?.id } : undefined;
      s.update(
        {},
        {
          lookup: {
            query: query(),
            offset: resultOffset,
            point: browsingPoint,
          },
        },
      );
    }, 220);
  }
  let queryChange = 0;
  const change = (value: string) => {
    if (query() !== value) {
      resultOffset = 0;
      resultTarget = undefined;
      browsingPoint = undefined;
      const turn = ++queryChange;
      resultsScroll?.scrollTo({ y: 0, animated: false });
      // Focus restoration and the new list's layout can both move a
      // recycled Scroll after the edit. Never reset a later keyboard jump.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (turn !== queryChange || resultTarget || layer() !== "search" || query() !== value) return;
          resultOffset = 0;
          resultsScroll?.scrollTo({ y: 0, animated: false });
          s.rememberSearch(0);
        }),
      );
    }
    query.set(value);
    layer.set("search");
    s.rememberSearch(resultOffset);
    keepSearch();
  };
  function select(id: string, open: boolean, lecture?: string) {
    Keyboard.dismiss();
    const lookup =
      layer() === "search" && query().trim()
        ? { query: query(), offset: resultOffset, point: { node: id, lecture } }
        : undefined;
    const local = !mode() && runs[run()]?.some((r) => r.id === id && r.lecture?.id === lecture);
    batch(() => {
      if (!local) {
        s.locate.set(shared.some((r) => r.id === id) ? "" : id);
        s.resetFind();
      }
      s.update(
        {},
        {
          node: id,
          mapLecture: lecture,
          mapTrail: undefined,
          ...(lookup ? { lookup } : {}),
          ...(local ? {} : { scroll: { ...s.progress().scroll, map: 0 } }),
        },
      );
    });
    if (local) {
      const ref = refMap.get(id);
      ref?.reveal({ vertical: "center", animated: !reduced() });
      if (inputModality() === "keyboard") ref?.focus();
    }
    if (open) show({ id, source: "map", lecture });
  }
  function inspect(source: Catalog["rows"][number]) {
    const row = preferred(source);
    resultTarget = { node: row.id, lecture: row.lecture?.id };
    if (layer() !== "search" || !query().trim() || results().length === 1)
      return select(row.id, true, row.lecture?.id);
    Keyboard.dismiss();
    s.update({}, { lookup: { query: query(), offset: resultOffset, point: resultTarget } });
    show({ id: row.id, source: "map", lecture: row.lecture?.id });
  }
  effect(() => {
    if (layer() === "search" && !query())
      requestAnimationFrame(() => {
        if (layer() === "search") input?.focus();
      });
  });
  const label = () =>
    layer() === "review" ? "待回顾" : layer() === "chapters" ? "按节浏览" : "按知识点查找";
  const restore = () => s.progress().scroll.map;
  const shouldFind = () => !!s.locate();
  const pathActions = () => (
    <If when={!!via() || away() || waiting().length > 0}>
      <View
        class="w-full self-center flex-row flex-wrap items-center justify-between"
        style={{ ...(short() ? {} : wrap()), gap: t.gap.label, paddingVertical: t.space[4] }}
      >
        <If when={!!via()}>
          <Action
            id="map-parent"
            label={constrained() ? "回上一级" : parentLabel()}
            accessibilityLabel={parentLabel()}
            onPress={s.previousMapPoint}
          />
        </If>
        <If when={away()}>
          <Action
            id="find-node"
            variant="secondary"
            label={
              (origin()?.places.length ?? 0) > 1
                ? "回第 " + (book.lectures.findIndex((l) => l.id === originLecture()) + 1) + " 节"
                : constrained()
                  ? "回在读"
                  : (origin()?.title.length ?? 0) <= 5
                    ? "回到 " + origin()?.title
                    : "回到学习点"
            }
            accessibilityLabel={"回到当前学习点，" + origin()?.title}
            onPress={() => select(bookmarked(), false, originLecture())}
          />
        </If>
        <If when={waiting().length > 0}>
          <Action
            id="map-review"
            label={"待回顾 " + waiting().length}
            variant="secondary"
            onPress={() => {
              Keyboard.dismiss();
              layer.set("review");
            }}
          />
        </If>
      </View>
    </If>
  );
  function trail(ordinal: number) {
    const nodes = runs[ordinal];
    const next = runs[ordinal + 1]?.[0];
    let scroll: ScrollRef;
    const offset = restore();
    let first = true;
    return (
      <Scroll
        class="flex-1"
        testID="page-scroll"
        ref={(n) => {
          scroll = n;
        }}
        onLayout={() => {
          if (!first) return;
          first = false;
          if (offset && !shouldFind()) scroll.scrollTo({ y: offset, animated: false });
        }}
        onScrollEnd={(e) => {
          const y = Math.max(0, e.offset.y);
          if (s.route() === "map" && s.book() === book && run() === ordinal && !mode() && restore() !== y)
            s.update({}, { scroll: { ...s.progress().scroll, map: y } });
        }}
      >
        <View
          class="w-full self-center"
          style={{ ...wrap(), paddingTop: t.space[8], gap: t.gap.block, paddingBottom: t.space[32] }}
        >
          {nodes.length === 1 && nodes[0].plan && !nodes[0].lecture ? (
            <View testID="map" style={{ gap: t.gap.block }}>
              <PracticeOffer
                book={book}
                hideTitle
                previous={lastExam(book, nodes[0].plan, s.events())}
                reopen={s.reopenExam}
                plan={nodes[0].plan}
                drafts={s.progress().drafts.map((d) => d.drill)}
                start={(plan, mode) => s.startPractice(plan, mode)}
              />
            </View>
          ) : (
            <Route records={records()} s={s} show={show} refs={refMap} nodes={nodes} />
          )}
          <If when={short()}>{pathActions()}</If>
          <If when={next}>
            <View style={{ gap: t.gap.label }}>
              <Label>接下来</Label>
              <Line
                id="path-next"
                prominent
                trailing
                title={next?.lecture?.title ?? next?.title ?? "跨节练习"}
                hint={next?.lecture?.headline ?? "跨节练习"}
                onPress={() => select(next.id, false, next.lecture?.id)}
              />
            </View>
          </If>
        </View>
      </Scroll>
    );
  }
  function endOfList(key: string) {
    if (key !== "Home" && key !== "End") return;
    const all = results();
    if (!all.length) return;
    const row = preferred(all[key === "Home" ? 0 : all.length - 1]);
    resultTarget = { node: row.id, lecture: row.lecture?.id };
    positionResult();
  }
  const matches = () => (
    <View
      style={{ gap: t.gap.paragraph }}
      captureKeys={layer() === "search" ? ["home", "end"] : []}
      onKeyDown={(e) => endOfList(e.key)}
    >
      <If when={targetChapter()}>
        {(c) => (
          <Line
            id="section-match"
            prominent
            trailing
            title={chapterName(c().i + 1, c().lecture.title)}
            hint="整节地图"
            onPress={() => select(c().rows[0].id, false, c().lecture.id)}
          />
        )}
      </If>
      <Label>{query().trim() ? results().length + " 个结果" : label()}</Label>
      <If when={results().length === 0}>
        <View style={{ gap: t.gap.intro }} class="items-start">
          <Lead>没有找到匹配项</Lead>
          <Note>试试简称、关键词或节号。</Note>
        </View>
      </If>
      <View
        style={{ marginHorizontal: -t.space[12], gap: t.gap.label }}
        onLayout={(e) => {
          listStart = t.space[12] + e.bounds.origin.y;
          if (listWidth && listWidth !== e.bounds.size.width && layer() === "search")
            resultTarget ??= browsingPoint;
          listWidth = e.bounds.size.width;
          listHeight = e.bounds.size.height;
          if (resultTarget) positionResult();
        }}
      >
        <Each of={results()} key={(r) => r.id}>
          {(r) => (
            <View
              onLayout={(e) => {
                rowBoxes.set(r().id, {
                  y: e.bounds.origin.y,
                  height: e.bounds.size.height,
                  width: e.bounds.size.width,
                });
                if (resultTarget?.node === r().id) positionResult();
              }}
            >
              <Line
                id={"result-" + r().id}
                title={r().title}
                buttonRef={(node) => resultRefs.set(r().id, node)}
                hint={(r().approximate ? "近似匹配　" : "") + resultHint(r())}
                prominent
                trailing
                right={
                  r().plan
                    ? "练习"
                    : r().id === bookmarked() && preferred(r()).lecture?.id === originLecture()
                      ? r().places.length > 1
                        ? "在读第 " + preferred(r()).number + " 节"
                        : "学习中"
                      : undefined
                }
                onPress={() => inspect(r())}
              />
            </View>
          )}
        </Each>
      </View>
    </View>
  );
  return (
    <View class="flex-1" style={{ paddingBottom: Math.max(0, keyboardFrame().height - safeArea().bottom) }}>
      <View
        class="w-full self-center"
        style={{
          ...wrap(),
          paddingTop: wide() ? t.space[32] : t.space[4],
          gap: t.gap.intro,
          paddingBottom: t.space[8],
        }}
      >
        <If when={wide()}>
          <If when={s.mapSource() && s.state().expanded}>
            <View class="self-start">
              <Action
                id="map-return"
                icon="back"
                label={s.mapSource()?.visits.length ? "返回回顾" : "返回原文"}
                onPress={s.leaveMap}
              />
            </View>
          </If>
          <Heading title="学习地图" />
        </If>
        <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
          <If when={!mode() && !!recent()}>
            <Action
              id="previous-results"
              shell
              label="回结果"
              accessibilityLabel={"返回搜索结果，" + recent()?.query}
              hint="返回搜索结果"
              onPress={restoreResults}
            />
          </If>
          <SearchBox
            id="map-search"
            ready={(ref) => {
              input = ref;
            }}
            placeholder="搜知识点、描述或节号"
            label="搜索本书知识点或节号"
            value={query()}
            change={change}
            submit={submitSearch}
          />
          <If
            when={mode()}
            else={
              <Action id="map-chapters" icon="stack" label="索引" hint="按节浏览知识点" onPress={chapters} />
            }
          >
            <Action id="map-cancel" label="取消" onPress={close} />
          </If>
        </View>
      </View>
      <If when={!mode() && !!active()}>
        <View
          class="w-full self-center"
          style={{ ...wrap(), paddingTop: t.space[8], paddingBottom: t.space[4] }}
        >
          <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
            <View class="flex-1" testID="visible-chapter" style={{ gap: t.gap.label }}>
              <If when={!short()}>
                <Label>{chapter()}</Label>
              </If>
              <Text
                role="header"
                accessibilityLabel={chapter() + "，" + (active()?.lecture?.title ?? active()?.title)}
                style={{
                  ...(short() ? t.type.control : type().heading),
                  color: ink("title"),
                  numberOfLines: short() ? 1 : constrained() ? 2 : 3,
                }}
              >
                {active()?.lecture
                  ? (short() ? "第 " + active().number + " 节　" : "") + active()?.lecture?.title
                  : active()?.title}
              </Text>
            </View>
            <If when={runs.length > 1}>
              <Action
                id="prev-chapter"
                icon="back"
                iconOnly
                label="上一节"
                disabled={run() <= 0}
                onPress={() => select(runs[run() - 1][0].id, false, runs[run() - 1][0].lecture?.id)}
              />
              <Action
                id="next-chapter"
                icon="next"
                iconOnly
                label="下一节"
                disabled={run() >= runs.length - 1}
                onPress={() => select(runs[run() + 1][0].id, false, runs[run() + 1][0].lecture?.id)}
              />
            </If>
          </View>
        </View>
      </If>
      <If
        when={mode()}
        else={
          <Each of={runs.length ? [run()] : []} key={(i) => i}>
            {(n) => trail(n())}
          </Each>
        }
      >
        <Scroll
          testID="map-results"
          onWheel={() => {
            indexTarget = undefined;
            queryChange++;
            resultTarget = undefined;
          }}
          onScrollDragStart={() => {
            indexTarget = undefined;
            queryChange++;
            resultTarget = undefined;
          }}
          onLayout={(e) => {
            windowHeight = e.bounds.size.height;
            if (resultTarget) positionResult();
          }}
          ref={(node) => {
            resultsScroll = node;
            if (layer() === "search") positionResult();
          }}
          onScrollEnd={(e) => {
            resultOffset = Math.max(0, e.offset.y);
            s.rememberSearch(resultOffset);
            keepSearch();
          }}
          class="flex-1"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View
            class="w-full self-center"
            style={{ ...wrap(), paddingTop: t.space[12], paddingBottom: t.space[24] }}
          >
            <If when={layer() === "chapters"} else={matches()}>
              <View style={{ gap: t.gap.paragraph }}>
                <If when={groups.length > 1}>
                  <View class="flex-row flex-wrap" style={{ gap: t.gap.label }}>
                    {groups.map((g) => (
                      <Action
                        id={"group-" + g}
                        label={groupLabel(g)}
                        variant={g === group() ? "secondary" : "quiet"}
                        onPress={() => openGroup(g)}
                      />
                    ))}
                  </View>
                </If>
                <If when={shared.length > 0}>
                  <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
                    <Label>跨节练习</Label>
                    {shared.map((row) => (
                      <Action
                        id={"index-" + row.id}
                        label={row.title}
                        onPress={() => select(row.id, false)}
                      />
                    ))}
                  </View>
                </If>
                <Each of={range()} key={(r) => r.lecture.id}>
                  {(c) => (
                    <View
                      style={{ gap: t.gap.label }}
                      onLayout={(event) => {
                        const id = c().lecture.id;
                        if (indexTarget !== id) return;
                        const y = event.bounds.origin.y;
                        requestAnimationFrame(() => {
                          if (layer() !== "chapters" || indexTarget !== id) return;
                          indexTarget = undefined;
                          resultsScroll?.scrollTo({ y: Math.max(0, y - t.space[12]), animated: false });
                        });
                      }}
                    >
                      <Line
                        id={"chapter-" + c().lecture.id}
                        title={chapterName(c().i + 1, c().lecture.title)}
                        prominent
                        trailing
                        right={active()?.lecture === c().lecture ? "浏览中" : undefined}
                        onPress={() => select(c().rows[0].id, false, c().lecture.id)}
                      />
                      <View class="flex-row flex-wrap" style={{ gap: t.space[4] }}>
                        {c().rows.map((row) => (
                          <Action
                            id={"index-" + row.id + (row.lecture === row.places[0] ? "" : "-" + c().i)}
                            label={row.plan ? row.title + "（练习）" : row.title}
                            variant={
                              row.id === bookmarked() && originLecture() === row.lecture?.id
                                ? "secondary"
                                : "quiet"
                            }
                            accessibilityLabel={
                              (row.plan ? "练习，" : "知识点，") +
                              row.title +
                              (row.id === bookmarked() && originLecture() === row.lecture?.id
                                ? "，当前学习点"
                                : "")
                            }
                            onPress={() => select(row.id, true, row.lecture?.id)}
                          />
                        ))}
                      </View>
                    </View>
                  )}
                </Each>
                <If when={group() + 1 < groups.length}>
                  <Line
                    id="next-section-group"
                    title={group() + 1 < groups.length ? "接着浏览第 " + groupLabel(group() + 1) + " 节" : ""}
                    prominent
                    trailing
                    onPress={() => openGroup(group() + 1)}
                  />
                </If>
              </View>
            </If>
          </View>
        </Scroll>
      </If>
      <If when={layer() === "search"}>
        <View
          class="w-full self-center flex-row items-center justify-between"
          style={{ ...wrap(), paddingVertical: t.space[4] }}
        >
          <Action id="map-reset" icon="stack" label="按节浏览" onPress={chapters} />
          <If when={query()}>
            <Action id="clear-bottom" label="清空" onPress={() => change("")} />
          </If>
        </View>
      </If>
      <If when={!mode() && !short()}>{pathActions()}</If>
    </View>
  );
}

function Route(
  props: Props & {
    records: ReturnType<typeof conceptEvidence>;
    refs: Map<string, ViewRef>;
    nodes: Catalog["rows"];
  },
) {
  const s = props.s;
  const book = s.book();
  const nodes = props.nodes;
  const track = signal(0);
  const refs = props.refs;
  const current = () => s.progress().node;
  const jump = () => {
    const ref = refs.get(s.locate());
    ref?.reveal({ vertical: "center", animated: false });
    if (inputModality() === "keyboard") ref?.focus();
  };
  let conceptNumber = 0;
  const row = () =>
    Math.max(t.space[48] + t.space[32], Math.ceil(fontScale() * t.type.control.lineHeight * 3) + t.space[24]);
  return (
    <View
      testID="map"
      style={{ gap: t.gap.section }}
      onLayout={() => {
        if (s.locate()) {
          jump();
          s.locate.set("");
        }
      }}
    >
      <View
        class="w-full self-center"
        style={{ maxWidth: t.window.short }}
        onLayout={(e) => track.set(e.bounds.size.width)}
      >
        {nodes.map(({ id, plan, title, places, concept, lecture }, i) => {
          const ordinal = plan ? 0 : conceptNumber++;
          const selected = () => current() === id;
          const studying = () =>
            s.progress().studyNode === id && (s.progress().studyLecture ?? places[0]?.id) === lecture?.id;
          const result = () => describeEvidence(props.records.get(id) ?? [], concept?.objectives);
          const read = () => !!lecture && s.progress().read.includes(lecture.id);
          const practiced = () => s.progress().practiced.includes(id);
          const exam = () =>
            plan?.mode === "exam"
              ? s.progress().drafts.some((d) => d.drill.plan.id === plan.id && !d.drill.summary)
                ? "待续答"
                : s.events().some((e) => e.mode === "exam" && e.plan === plan.id)
                  ? "已交卷"
                  : "独立考试"
              : "";
          const state = () =>
            plan
              ? (exam() ? exam() + "　" : "") + plan.questions.length + " 题"
              : result().last
                ? !result().pending.length && mistakePlan(s.book(), result().relevant)
                  ? "有错题待订正"
                  : result().label
                : practiced()
                  ? "练过"
                  : read()
                    ? "已读"
                    : "";
          const start = () =>
            !current() &&
            !s.progress().main &&
            !s.progress().practiced.length &&
            !s.progress().read.length &&
            i === 0;
          const status = () =>
            [studying() && !exam() ? "学习中" : selected() ? "已选" : start() ? "从这里开始" : "", state()]
              .filter(Boolean)
              .join("　");
          return (
            <View>
              <View class="justify-center" style={{ minHeight: row() }}>
                <If when={i > 0}>
                  <Canvas
                    accessible={false}
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -(row() - size) / 2,
                      height: row() - size,
                      width: "100%",
                      pointerEvents: "none",
                    }}
                    draw={(c, { height }) => {
                      c.lineWidth = t.space[4];
                      c.strokeStyle = ink("pressed");
                      c.beginPath();
                      c.moveTo(indent(i - 1) + half, 0);
                      c.bezierCurveTo(
                        indent(i - 1) + half,
                        height / 2,
                        indent(i) + half,
                        height / 2,
                        indent(i) + half,
                        height,
                      );
                      c.stroke();
                    }}
                  />
                </If>
                <Button
                  ref={(node) => {
                    refs.set(id, node);
                  }}
                  testID={"node-" + id}
                  selected={selected()}
                  hasPopup
                  accessibilityLabel={title + (status() ? "，" + status() : "")}
                  class="flex-row items-center self-start"
                  style={{
                    ...motion(),
                    marginLeft: indent(i) - t.space[8],
                    padding: t.space[8],
                    gap: t.gap.action,
                    minHeight: row() - t.space[12],
                    maxWidth: track() ? track() - indent(i) + t.space[8] : "100%",
                  }}
                  onPress={() => {
                    s.update({}, { node: id, mapLecture: lecture?.id });
                    props.show({ id, source: "map", lecture: lecture?.id, via: s.progress().mapTrail });
                  }}
                  hoverStyle={{ backgroundColor: ink("hover") }}
                  activeStyle={{ backgroundColor: ink("pressed") }}
                  focusVisibleStyle={{ boxShadow: ring() }}
                >
                  <View
                    class="items-center justify-center"
                    style={{
                      ...motion(),
                      width: size,
                      height: size,
                      borderRadius: plan ? t.radius.control : t.radius.experiment,
                      backgroundColor: ink(
                        studying() && !plan
                          ? "action"
                          : practiced() || read() || plan || start()
                            ? "selected"
                            : "experiment",
                      ),
                      boxShadow:
                        selected() && !studying()
                          ? ring()
                          : "inset 0 -" +
                            t.component.primary.edge +
                            "px 0 " +
                            ink(studying() ? "actionEdge" : "pressed"),
                    }}
                  >
                    <If
                      when={plan}
                      else={
                        <Text
                          style={{
                            ...t.type.figure,
                            fontVariant: "tabular-nums",
                            color: ink(
                              studying()
                                ? "onAction"
                                : read() || practiced() || start()
                                  ? "onSelected"
                                  : "body",
                            ),
                          }}
                        >
                          {result().solid ? "✓" : chapterNumber(ordinal)}
                        </Text>
                      }
                    >
                      <SymbolIcon name="quiz" active={true} />
                    </If>
                  </View>
                  <View style={{ gap: t.gap.label, flexShrink: 1 }}>
                    <Text
                      style={{
                        ...type().body,
                        fontWeight: t.weight.medium,
                        color: ink(selected() ? "onSelected" : "title"),
                      }}
                    >
                      {title}
                    </Text>
                    <If when={status()}>
                      <Text
                        style={{
                          ...t.type.caption,
                          color: ink(selected() || start() ? "onSelected" : "secondary"),
                        }}
                      >
                        {status()}
                      </Text>
                    </If>
                  </View>
                  <SymbolIcon name="right" size={t.component.icon.inline} active={selected()} />
                </Button>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
export function Detail(
  props: Props & {
    id: string;
    source: "ref" | "map";
    lecture?: string;
    via?: MapPoint[];
    section?: string;
    sourceLink?: string;
    firstAction?: (node: ViewRef) => void;
    close: () => void;
  },
) {
  const { s, id, close } = props;
  const book = s.book();
  const concept = book.concepts.find((c) => c.id === id);
  // An index or search hit can refer to a later lecture that teaches
  // the same concept. Its first action must open that particular lesson.
  const locations = explanations(book, id);
  const preferredLecture = props.lecture;
  const places = preferredLecture
    ? [
        ...locations.filter((p) => p.lecture.id === preferredLecture),
        ...locations.filter((p) => p.lecture.id !== preferredLecture),
      ]
    : locations;
  const showOthers = signal(false);
  const initialCount =
    places.length <= 6
      ? places.length
      : Math.max(1, places.filter((p) => p.lecture.id === preferredLecture).length);

  const preferred = () =>
    places.find((place) => place.lecture.id === props.lecture)?.lecture.id ??
    places[0]?.lecture.id ??
    props.lecture;
  function choose(lecture = preferred()) {
    const p = s.progress();
    if (p.node !== id || p.mapLecture !== lecture) s.locate.set(id);
    s.update(
      {},
      {
        node: id,
        mapLecture: lecture,
        mapTrail: props.via,
        ...(s.locate() ? { scroll: { ...p.scroll, map: 0 } } : {}),
      },
    );
  }
  function parents(target: string) {
    const list = props.via ?? [];
    const at = list.findIndex((item) => item.node === target);
    return at >= 0 ? list.slice(0, at) : [...list, { node: id, lecture: preferred() }].slice(-32);
  }
  function disambiguate(target: string) {
    const c = book.concepts.find((other) => other.id === target);
    if (!c || !book.concepts.some((other) => other !== c && other.title === c.title)) return undefined;
    const first = explanations(book, target)[0];
    return first
      ? chapterName(book.lectures.indexOf(first.lecture) + 1, first.lecture.title) +
          "　" +
          first.section.title
      : c.definition;
  }
  const plan = concept ? planFor(book, concept) : book.plans.find((p) => nodeKey({ plan: p.id }) === id);
  const map = props.source === "map";
  const result = computed(() => mastery(book, s.events(), id));
  const revealHistory = signal(false);
  const historyLimit = signal(3);
  const missed = mistakePlan(book, result().relevant)?.questions ?? [];
  const offer = () =>
    plan ? (
      <LocalPractice
        evidence={s.events()}
        book={book}
        scope={concept ? "topic:" + concept.id : undefined}
        drafts={s.progress().drafts.map((d) => d.drill)}
        secondary={!!concept}
        plan={plan}
        previous={lastExam(book, plan, s.events())}
        reopen={(d) => {
          close();
          choose();
          s.reopenExam(d);
        }}
        start={(p, m) => {
          close();
          choose();
          s.startPractice(p, m);
        }}
      />
    ) : (
      <></>
    );
  if (!concept) return offer();
  const assessed = book.questions.some(
    (q) =>
      q.targets.some((target) => target === concept.id || concept.objectives?.includes(target)) &&
      !reviewLabel(q.parts?.[0]),
  );
  return (
    <View testID="concept" style={{ gap: t.gap.block }}>
      <View style={{ gap: t.gap.intro }}>
        <Heading title={concept.title} />
        <Body>{concept.definition}</Body>

        <If when={map && (plan || result().last)}>
          <View style={{ gap: t.gap.inline }}>
            <View class="flex-row items-center flex-wrap justify-between">
              <Label>{result().label}</Label>
              <If when={result().last}>
                <Action
                  id="node-history"
                  label={revealHistory() ? "收起记录" : "作答依据（" + result().relevant.length + "）"}
                  expanded={revealHistory()}
                  onPress={() => revealHistory.set(!revealHistory())}
                />
              </If>
            </View>
            <If when={missed.length && !result().pending.length}>
              <Note>{missed.length + " 道原题仍待独立订正。"}</Note>
            </If>
            <If when={result().pending.length && concept?.objectives?.length}>
              <Note>{"还需独立答对　" + result().pending.join("、")}</Note>
            </If>
            <If when={revealHistory()}>
              <Note>
                {assessed
                  ? "最近两次须独立答对不同题目或不同参数。各项目标都要有独立答对的记录，错过的目标须重新答对。自评、提示和看过答案的作答单独标注。"
                  : "本知识点暂无客观检测。自评和对照只记录学习过程。"}
              </Note>
              <Each of={result().relevant.slice(-historyLimit()).reverse()} key={(e) => e.id}>
                {(entry) => (
                  <>
                    <If when={!!s.affectedBy(entry())} else={<Attempt entry={entry()} />}>
                      <View style={{ gap: t.gap.label }}>
                        <Body>{entry().question.prompt}</Body>
                        <Note>这道题正在作答。展开后，本次作答会标为看过答案。</Note>
                        <View class="self-start">
                          <Action
                            id={"reveal-history-" + entry().id}
                            label="查看答案与解析"
                            onPress={() => s.showAnswer(entry())}
                          />
                        </View>
                      </View>
                    </If>
                    <If
                      when={
                        map && s.route() === "map" && entry().mode === "daily" && isRubric(entry().question)
                      }
                    >
                      <Revise
                        id={"attempt-revise-" + entry().id}
                        answer={entry().id}
                        host={{
                          book,
                          drafts: s.progress().drafts.map((d) => d.drill),
                          revise: (b, id) => {
                            close();
                            choose();
                            s.reviseRubric(b, id);
                          },
                        }}
                      />
                    </If>
                  </>
                )}
              </Each>
              <If when={historyLimit() < result().relevant.length}>
                <Action
                  id="node-older"
                  label="查看更早的作答"
                  onPress={() => historyLimit.set(historyLimit() + 10)}
                />
              </If>
            </If>
          </View>
        </If>
        <Lines>
          <Each of={showOthers() ? places : places.slice(0, initialCount)}>
            {(item) => {
              const { lecture, section } = item();
              const i = places.indexOf(item());
              const here =
                s.address()?.lecture === lecture.id &&
                (props.section ?? s.address()?.section) === section.anchor;
              const chapter = chapterName(book.lectures.indexOf(lecture) + 1, lecture.title);
              const label = section.title === lecture.title ? lecture.headline : section.title;
              const duplicate = places.some(
                (p) =>
                  p.section !== section && p.lecture.id === lecture.id && p.section.title === section.title,
              );
              const lead = duplicate ? section.blocks.find((block) => block.kind === "text") : undefined;
              const quote =
                lead?.kind === "text"
                  ? lead.markdown
                      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
                      .replace(/[*_`$]/g, "")
                      .replace(/\s+/g, " ")
                      .trim()
                  : "";
              const excerpt = Array.from(quote);
              const title = !duplicate
                ? label
                : label +
                  "　" +
                  (excerpt.length
                    ? excerpt.slice(0, 36).join("") + (excerpt.length > 36 ? "…" : "")
                    : "第 " + (lecture.sections.indexOf(section) + 1) + " 段");
              if (!map && here)
                return (
                  <View testID={"current-" + i} style={{ padding: t.space[12], gap: t.gap.label }}>
                    <Label>正在读</Label>
                    <Note>{chapter + "　" + title}</Note>
                  </View>
                );
              return (
                <Line
                  id={"study-" + i}
                  buttonRef={props.firstAction}
                  title={chapter}
                  hint={title}
                  prominent
                  trailing
                  right={map ? (s.mapSource() ? "临时查阅" : here ? "继续阅读" : "阅读") : "回顾"}
                  onPress={() => {
                    close();
                    if (map) {
                      choose();
                      if (s.mapSource()) {
                        s.explore(lecture.id, section.anchor);
                        return;
                      }
                      if (
                        s.progress().main?.lecture === lecture.id &&
                        s.progress().main?.section === section.anchor
                      )
                        s.go("lesson", {
                          tab: "read",
                          fromMap: true,
                          studyNode: id,
                          studyLecture: lecture.id,
                        });
                      else s.start(lecture.id, section.anchor, true);
                    } else s.explore(lecture.id, section.anchor, props.sourceLink);
                  }}
                />
              );
            }}
          </Each>
        </Lines>
        <If when={places.length > initialCount}>
          <View class="self-start">
            <Action
              id="more-explanations"
              label={showOthers() ? "收起其他讲解" : "其他 " + (places.length - initialCount) + " 处讲解"}
              expanded={showOthers()}
              onPress={() => showOthers.set(!showOthers())}
            />
          </View>
        </If>
        <If when={!map || s.mapLayer() !== "path"}>
          <View class="self-start">
            <Action
              id="to-map"
              buttonRef={props.firstAction}
              label={
                places.some((p) => p.lecture.id !== places[0]?.lecture.id) && props.lecture
                  ? "查看第 " + (book.lectures.findIndex((l) => l.id === props.lecture) + 1) + " 节地图"
                  : "在地图中查看"
              }
              onPress={() => {
                close();
                s.jump(id, props.lecture, props.via);
              }}
            />
          </View>
        </If>
      </View>
      <If when={map && missed.length > 0}>
        <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
          <Action
            id="node-correct"
            variant="secondary"
            label={"独立订正 " + missed.length + " 题"}
            hint="只练这些错题，计入掌握度"
            onPress={() => {
              close();
              choose();
              s.startPractice({ id: "practice:mistakes", title: "独立订正", questions: missed }, "daily");
            }}
          />
          <Action
            id="node-retry"
            label="自由重做，不计分"
            onPress={() => {
              close();
              choose();
              s.startPractice(
                { id: "retry:original", title: concept.title + " 错题", questions: missed },
                "free",
              );
            }}
          />
        </View>
      </If>
      <If when={map}>{offer()}</If>
      {(
        [
          { label: "建议先读", links: concept.requires },
          { label: "相关知识", links: concept.related },
          { label: "所属主题", links: concept.partOf },
          {
            label: "包含的知识点",
            links: book.concepts.filter((c) => c.partOf?.includes(id)).map((c) => c.id),
          },
        ] as const
      ).map(({ label, links }) => (
        <If when={links?.length}>
          <View style={{ gap: t.gap.inline }}>
            <Label>{label}</Label>
            <Lines>
              {links?.map((target) => (
                <Line
                  id={"related-" + target}
                  hint={disambiguate(target)}
                  title={book.concepts.find((c) => c.id === target)!.title}
                  trailing
                  onPress={() =>
                    props.show({
                      id: target,
                      source: props.source,
                      via: map ? parents(target) : undefined,
                      section: props.section,
                      sourceLink: props.sourceLink,
                    })
                  }
                />
              ))}
            </Lines>
          </View>
        </If>
      ))}
    </View>
  );
}

function Attempt(props: { entry: Evidence }) {
  const e = props.entry,
    q = e.question;
  const when = new Date(e.at);
  const origin =
    e.mode === "assessment"
      ? isRubric(q)
        ? "随文核对"
        : "随文测评"
      : e.mode === "exam"
        ? "独立考试"
        : "日常练习";
  const outcome =
    (e.results?.[0]?.source === "review"
      ? "已对照"
      : e.results?.some((r) => r.source === "self")
        ? "自评"
        : e.correct
          ? "答对"
          : "答错") +
    (e.hint ? "，用过提示" : "") +
    (rubricOrigin(e.plan)
      ? "，修订稿"
      : e.seenAnswer && !isRubric(q) && e.question.parts?.[0]?.kind !== "self-assess"
        ? "，看过答案"
        : "");
  return (
    <View style={{ gap: t.gap.label }}>
      <Label>
        {(isRubric(q) ? rubricTime(e.at) : when.getMonth() + 1 + " 月 " + when.getDate() + " 日") +
          "　" +
          origin +
          "　" +
          outcome}
      </Label>
      <Body>{q.prompt}</Body>
      <If
        when={e.results?.length}
        else={
          <>
            <Note>{"你的答案　" + responseLabel(q, e)}</Note>
            <If when={!e.correct}>
              <Note>{"参考答案　" + responseLabel(q)}</Note>
            </If>
            <Note>{q.feedback?.[e.choice!] ?? q.explanation}</Note>
          </>
        }
      >
        {e.results?.map((r) => {
          const p = q.parts![r.part];
          if (r.source === "review" || r.source === "self")
            return (
              <View style={{ gap: t.gap.label }}>
                <Reviewed part={p} value={e.work!.values[r.part]} />
                <If when={!("reference" in p) || p.reason !== p.reference}>
                  <Note>{p.reason}</Note>
                </If>
                <If
                  when={q.explanation !== p.reason && (!("reference" in p) || q.explanation !== p.reference)}
                >
                  <Note>{q.explanation}</Note>
                </If>
              </View>
            );
          return (
            <View style={{ gap: t.gap.label }}>
              <If when={p.kind === "sequence"}>
                <Note>
                  {p.kind === "sequence" ? p.frames + " 个页框，访问 " + p.sequence.join("、") : ""}
                </Note>
              </If>
              <Note>
                {(r.correct ? "正确" : "需回顾") + "　" + p.label + "　" + display(p, e.work?.values[r.part])}
              </Note>
              <If when={p.kind === "number" && !!numericContext(p)}>
                <Note>{p.kind === "number" ? numericContext(p, e.work?.values[r.part] as string) : ""}</Note>
              </If>
              <OriginalInput id={"attempt-" + e.id + "-" + r.part} part={p} value={e.work?.values[r.part]} />
              <If when={p.kind === "match"}>
                <Note>{r.earned + " / " + r.possible + " 对正确"}</Note>
              </If>
              <If when={!r.correct}>
                <Note>{"参考答案　" + display(p)}</Note>
              </If>
              <Note>{p.reason}</Note>
            </View>
          );
        })}
      </If>
    </View>
  );
}
