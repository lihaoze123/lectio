import {
  View,
  Scroll,
  Image,
  Text,
  batch,
  computed,
  keymap,
  Clipboard,
  platform,
  inputModality,
  effect,
  untracked,
  windowSize,
  signal,
  fontScale,
  type ViewRef,
  type ScrollRef,
} from "nsh";
import { type Lecture, type Block } from "./content";
import { type Session, chapterSets } from "./state";
import type { ShowPanel } from "./shell";
import { Action } from "../ui/design/button";
import { FifoDemo, LandscapeFifo } from "../ui/design/fifo";
import { ink, t, reduced, compact, type, ring } from "../ui/design/theme";
import { Body, Heading, Paragraph, Note } from "../ui/design/type";
import { inset, Label, Lead, Line, Lines, Selector } from "../ui/design/library";
import { lectureTraces } from "./trace-state";
import { CapturedActivity } from "./capture";
import { Activity } from "./activity";
import { Illustration, StepResult } from "./figure";
import { lastExam } from "./drill-state";
import { LocalPractice, PracticeOffer } from "./drill";

import { Prose, DisplayMath, codeLines } from "./prose";
// A matching column width is only a hint. Font fallback and the measure
// pass for a long chapter can move an otherwise identical paragraph.
export function canReuseOffset(
  offset: number,
  local: number,
  y: number,
  height: number,
  leading: number,
  firstBlock = false,
) {
  // The chapter heading is above block zero. A short trailing fragment
  // deliberately points to the next paragraph, not the previous one.
  return offset === 0 || ((firstBlock || local >= y - leading) && local <= y + height + leading);
}

function CopyCode(props: { source: string; id: string }) {
  const label = signal("复制代码");
  let iteration = 0;
  async function copy() {
    const current = ++iteration;
    const ok = await Clipboard.writeText(props.source).catch(() => "failed");
    if (current !== iteration) return;
    label.set(ok === "failed" ? "请选取复制" : "已复制");
    setTimeout(() => {
      if (current === iteration) label.set("复制代码");
    }, 1600);
  }
  return <Action id={props.id} label={label()} onPress={() => void copy()} />;
}
function Code(props: { id: string; source: string }) {
  const width = signal(0);
  const available = signal(0);
  let code: ScrollRef,
    offset = 0;
  const overflow = () => available() > 0 && width() > available() + 1;
  return (
    <View style={{ gap: t.gap.inline }}>
      <If when={available() && width() > available() + 1}>
        <Note>
          {platform.name === "ios" || platform.name === "android"
            ? "左右滑动查看整行"
            : "按住 Shift 滚动或用左右键查看整行"}
        </Note>
      </If>
      <Scroll
        horizontal
        testID={props.id}
        onLayout={(e) => available.set(e.bounds.size.width)}
        accessibilityLabel="代码，左右方向键横向查看"
        focusable={overflow()}
        focusVisibleStyle={{ boxShadow: ring() }}
        captureKeys={overflow() ? ["left", "right"] : []}
        ref={(node) => {
          code = node;
        }}
        onScroll={(e) => {
          offset = e.offset.x;
        }}
        onKeyDown={(e) => {
          if (!overflow() || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
          const jump = Math.max(t.space[48], Math.round(available() * 0.75));
          offset = Math.max(
            0,
            Math.min(width() - available(), offset + (e.key === "ArrowRight" ? jump : -jump)),
          );
          code.scrollTo({ x: offset, animated: false });
        }}
      >
        <Text onLayout={(e) => width.set(e.bounds.size.width)} style={{ ...t.type.code, color: ink("body") }}>
          {codeLines(props.source)}
        </Text>
      </Scroll>
    </View>
  );
}

function Reflection(props: { s: Session; id: string; item: Extract<Block, { kind: "reflect" }> }) {
  const { s, id } = props;
  const current = () => s.progress().reflections?.[id] ?? { open: false, grade: -1 };
  const save = (open: boolean, grade: number) =>
    s.update({}, { reflections: { ...s.progress().reflections, [id]: { open, grade } } });
  const open = () => current().open;
  const grade = () => current().grade;
  const item = props.item;
  return (
    <View style={{ gap: t.gap.intro, marginTop: t.space[16] }}>
      <Label>想一想</Label>
      <Body>{item.prompt}</Body>
      <View class="self-start">
        <Action
          id="reflect"
          label={open() ? "收起参考答案" : "核对思路"}
          expanded={open()}
          variant="secondary"
          onPress={() => save(!open(), grade())}
        />
      </View>
      <If when={open()}>
        <Body>{item.answer}</Body>
        {item.criteria.map((v, i) => (
          <Note>{i + 1 + "　" + v}</Note>
        ))}
        <Selector
          label="自我检查，不计分"
          id="reflection"
          items={["再想想", "想到了部分", "都想到了"]}
          index={grade()}
          select={(v) => save(open(), v)}
        />
      </If>
    </View>
  );
}

// NSH's native fallback sends paging keys to the region under the pointer.
// Bind the active lecture explicitly. Local controls still own their shortcuts.
function Paging(props: { move: (delta: number) => void }) {
  keymap.bind(
    {
      pageup: () => props.move(-1),
      pagedown: () => props.move(1),
      home: () => props.move(-Infinity),
      end: () => props.move(Infinity),
      space: () => props.move(1),
      "shift+space": () => props.move(-1),
    },
    { when: "notEditing", repeat: true },
  );
  return <></>;
}
export function Reading(props: { s: Session; lecture: Lecture; show: ShowPanel; panel?: boolean }) {
  const { s, lecture } = props;
  const b = s.book();
  const idx = b.lectures.indexOf(lecture);
  const next = b.lectures[idx + 1];
  const legacy = s.legacy;
  const illustration = legacy?.illustration(lecture.id);
  const { models, labels, number } = lectureTraces(s, lecture);
  const targets = new Map<string, ViewRef>();
  const preview = s.desktop?.preview ? s.desktop : undefined;
  const selected = signal(preview?.previewTrace?.id ?? "");
  if (preview)
    effect(() => {
      if (!s.immersive()) preview.previewTrace = undefined;
    });
  const current = () => models.get(selected())!;
  const width = signal(0);
  const short = () => windowSize().height < t.window.short && windowSize().width >= t.window.medium;
  const enabled = () => s.state().interactive;
  function copy(markdown: string) {
    if (legacy && !enabled())
      return markdown.replace(
        /\[([^\]]+)\]\(#(?:six|three|four|end|(?:seek|frames):[a-z0-9.-]+:[0-9]+)\)/g,
        "$1",
      );
    return markdown;
  }

  const positions = new Map<string, number>();
  const blocks = new Map<string, { y: number; height: number }>();
  const layout = () => Math.round(width() / fontScale());
  let scroll: ScrollRef;
  let topY = 0,
    viewportHeight = 0;
  function page(delta: number) {
    if (!scroll || !initialized || !readingHere()) return;
    // A page navigation supersedes the keyboard position restored from a
    // temporary lookup. Do not let the next sheet return to that old link.
    navigate();
    trigger?.blur();
    const jump = Math.max(
      t.space[48],
      viewportHeight - Math.ceil(t.type.regular.body.lineHeight * fontScale()),
    );
    if (delta === Infinity) scroll.scrollToEnd({ animated: false });
    else scroll.scrollTo({ y: Math.max(0, topY + jump * delta), animated: false });
  }

  let initialized = false;
  let measuredWidth = 0;
  let scale = 0;

  const returningLink = s.takeSourceLink();
  let trigger: ViewRef | undefined;
  let landing = s.address();
  let fromTrace = s.immersive();
  // Image decoding can change the position of a later section several frames
  // after the initial layout. Track the target rather than polling the scroll
  // offset. Never correct after the reader has started navigating.
  let landingActive = true;
  // A short page can clamp a jump well above its target. Until the reader
  // moves, preserve the requested passage across rotation, not that clamp.
  let pinnedVisit =
    !!s.review() ||
    (!!landing && (s.progress().fromMap || (landing.offset === 0 && landing.block === undefined)));
  let activeCheck: string | undefined;
  function scrollManually() {
    // Moving on from an inline assessment must not leave Enter armed.
    if (activeCheck !== undefined) {
      activeCheck = undefined;
      scroll.focus();
    }
    navigate();
  }
  function navigate() {
    pinnedVisit = false;
    finishLanding();
  }
  let pendingAnchor = false;
  function finishLanding() {
    landingActive = false;
  }
  function placed(section: string, y: number) {
    const before = positions.get(section);
    positions.set(section, y);
    if (
      !landingActive ||
      before === undefined ||
      y === before ||
      pendingAnchor ||
      !initialized ||
      landing?.section !== section ||
      returningLink
    )
      return;
    pendingAnchor = true;
    requestAnimationFrame(() => {
      pendingAnchor = false;
      if (landingActive && readingHere() && !s.immersive()) restore(landing);
    });
  }
  let focus: ViewRef | undefined;
  function target(id: string, node: ViewRef) {
    if (s.takeFocus(id) && inputModality() === "keyboard") focus = node;
  }
  const visitDepth = s.reviewDepth();
  effect(() => {
    const request = s.restart();
    if (request?.lecture === lecture.id)
      untracked(() => {
        requestAnimationFrame(() => {
          if (!readingHere() || !scroll) return;
          const from = request.passage;
          if (!from) {
            scroll.scrollTo({ y: 0, animated: false });
            return;
          }
          const block = blocks.get(from.key);
          const y = (positions.get(from.section) ?? 0) + (block?.y ?? 0);
          const dy = from.layout === layout() ? from.delta : 0;
          scroll.scrollTo({ y: Math.max(0, y + dy), animated: false });
        });
        s.restart.set(null);
      });
  });
  const readingHere = () =>
    s.book() === b &&
    s.reviewDepth() === visitDepth &&
    (s.route() === "lesson" || !!s.review()) &&
    s.address()?.lecture === lecture.id;
  function restore(a = s.address()) {
    if (!readingHere() || !scroll || s.immersive()) return;
    if (!a || a.lecture !== lecture.id) return;
    const pos = positions.get(a.section);
    if (pos === undefined) return;
    const y = a.section === lecture.sections[0].anchor ? 0 : pos - t.space[16];
    const part = a.block === undefined ? undefined : blocks.get(a.section + "-" + a.block);
    const raw = y + a.offset;
    const reflow =
      part &&
      Number.isFinite(a.within) &&
      (a.layout !== layout() ||
        !canReuseOffset(
          a.offset,
          raw + t.space[16] - pos,
          part.y,
          part.height,
          t.type.regular.body.lineHeight * fontScale() + t.gap.block,
          a.block === 0,
        ));
    // A saved pixel offset is precise only when the line measure has not changed.
    const inside =
      reflow &&
      (part.height > windowSize().height ||
        lecture.sections.find((v) => v.anchor === a.section)?.blocks[a.block!]?.kind === "steps")
        ? Math.floor(a.within! * part.height)
        : 0;
    const top = reflow ? pos + part.y + inside - t.space[16] : raw;
    scroll.scrollTo({ y: Math.max(top, 0), animated: false });
    if (focus) {
      focus.focus();
      focus.reveal({ vertical: "nearest", animated: false });
      focus = undefined;
    }
  }
  function remember(y: number) {
    if (!readingHere() || s.immersive() || !initialized || pinnedVisit) return;
    const section =
      lecture.sections
        .filter((section) => (positions.get(section.anchor) ?? Infinity) <= y + t.space[24])
        .pop() ?? lecture.sections[0];
    const offset = Math.round(
      Math.max(
        0,
        y - (section === lecture.sections[0] ? 0 : (positions.get(section.anchor) ?? 0) - t.space[16]),
      ),
    );
    const local = y + t.space[16] - (positions.get(section.anchor) ?? 0);
    let block = section.blocks.findIndex((_, i) => {
      const box = blocks.get(section.anchor + "-" + i);
      return !!box && box.height > 0 && local <= box.y + box.height;
    });
    const first = blocks.get(section.anchor + "-" + block);
    // When the old screen starts on a trailing fragment, prefer the next whole paragraph.
    if (
      first &&
      section.blocks[block]?.kind === "text" &&
      section.blocks[block + 1]?.kind === "text" &&
      first.y + first.height - local <= t.type.regular.body.lineHeight * fontScale()
    )
      block++;
    const box = blocks.get(section.anchor + "-" + block);
    const point = box ? { block, within: Math.max(0, (local - box.y) / box.height), layout: layout() } : {};
    if (visitDepth) {
      s.rememberVisit({ lecture: lecture.id, section: section.anchor, offset, ...point });
      return;
    }
    const prev = s.progress().main;
    if (prev?.section !== section.anchor || prev?.offset !== offset)
      s.update(
        {},
        {
          main: { lecture: lecture.id, section: section.anchor, offset, ...point },
          ...(prev?.section !== section.anchor
            ? {
                studyLecture: lecture.id,
                studyNode: section.teaches.find((id) =>
                  b.path.some((n) => "concept" in n && n.concept === id),
                ),
              }
            : {}),
        },
      );
  }
  function visitTrace(id: string, section?: string, key?: string) {
    // Following a link is intentional navigation even when the reader
    // never touched the wheel or the scroll view behind the link.
    navigate();
    // Consecutive trace links can originate beside different questions.
    // Save the closest paragraph first, retaining older points for Back.
    if (section && key) {
      const block = blocks.get(key);
      const delta = topY - (positions.get(section) ?? 0) - (block?.y ?? 0);
      s.markPassage({ lecture: lecture.id, section, key, delta, layout: layout() });
    }
    // Wait for the queue to reflow after a comparison mode change.
    const keyboard = inputModality() === "keyboard";
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        const target = targets.get(id);
        if (!readingHere() || !target) return;
        const metrics = await target.measure();
        if (!readingHere() || !metrics || target !== targets.get(id)) return;
        const large = metrics.bounds.size.height + t.space[24] >= viewportHeight;
        target.reveal({ vertical: large ? "start" : "center", animated: !keyboard && !reduced() });
        if (keyboard)
          requestAnimationFrame(() => {
            if (!readingHere()) return;
            models.get(id)?.slider?.focus();
          });
      }),
    );
  }
  function follow(link: string, section?: string, key?: string, sourceLink?: string) {
    const id = link.slice(1);
    if (b.concepts.some((c) => c.id === id)) {
      props.show({ id, source: "ref", section, sourceLink });
      return;
    }
    const [action, target, value, preset] = id.split(":");
    if (action === "cite") {
      props.show({ id: target, source: "citation" });
      return;
    }
    if (legacy && !enabled()) return;
    if (legacy) {
      const model = models.get("");
      model?.go(link);
      if (link === "#six") model?.comparing.set(true);
      targets.get("")?.reveal({ vertical: "nearest", animated: !reduced() });
      return;
    }
    const model = models.get(target);
    if (!model) return;
    if (action === "seek") {
      batch(() => {
        if (preset === "both") model.comparing.set(true);
        if (preset === "3" || preset === "4") {
          model.comparing.set(false);
          model.capacity.set(preset === "3" ? 3 : 4);
        }
        model.seek(Number(value));
      });
    }
    if (action === "frames" && (value === "3" || value === "4")) {
      model.comparing.set(false);
      model.capacity.set(value === "3" ? 3 : 4);
    }
    visitTrace(target, section, key);
  }
  const artHeight = t.type.control.lineHeight + t.gap.inline + t.type.regular.title.lineHeight;
  function block(item: Block, key: string, section: string) {
    switch (item.kind) {
      case "text":
        return legacy ? (
          <Paragraph
            id={"text-" + key}
            prose
            markdown={copy(item.markdown)}
            follow={(link) => follow(link, section, key)}
          />
        ) : (
          <Prose
            id={"text-" + key}
            markdown={copy(item.markdown)}
            active={(link) => {
              const [action, target, value, preset] = link.slice(1).split(":");
              const model = models.get(target);
              if (!model) return false;
              const n = Number(action === "frames" ? value : preset);
              if (action === "frames") return !model.comparing() && model.capacity() === n;
              return (
                action === "seek" &&
                model.step() === Number(value) &&
                (!preset ||
                  (preset === "both" ? model.comparing() : !model.comparing() && model.capacity() === n))
              );
            }}
            ready={(id, node) => {
              if (returningLink === id) trigger = node;
            }}
            follow={(link, origin) => follow(link, section, key, origin)}
          />
        );
      case "reflect":
        return <Reflection s={s} id={lecture.id + ":" + section + ":" + key} item={item} />;
      case "code":
        return (
          <View style={{ gap: t.gap.caption }}>
            <View class="flex-row items-center justify-between" style={{ gap: t.gap.inline }}>
              <View class="flex-1">
                <Label>{item.language || "代码"}</Label>
              </View>
              <CopyCode id={"copy-code-" + key} source={item.source} />
            </View>
            <View
              selectable
              style={{
                padding: t.space[16],
                backgroundColor: ink("experiment"),
                borderRadius: t.radius.control,
                borderCurve: "continuous",
              }}
            >
              <Code id={"code-" + key} source={item.source} />
            </View>
          </View>
        );
      case "math":
        return <DisplayMath tex={item.tex} id={"formula-" + key} />;
      case "cite": {
        let origin: ViewRef | undefined;
        const cite = b.citations?.find((v) => v.id === item.citation);
        return (
          <Lines>
            <Line
              id={"citation-" + key}
              buttonRef={(node) => {
                origin = node;
              }}
              title={cite?.title ?? "查看出处"}
              hint={cite?.locator ?? "查看出处"}
              trailing
              onPress={() => {
                origin?.focus();
                props.show({ id: item.citation, source: "citation" });
              }}
            />
          </Lines>
        );
      }
      case "image": {
        const asset = s.desktop?.assets.find((v) => v.id === item.asset);
        return asset ? <Illustration image={asset} alt={item.alt} /> : <Note>{item.alt}</Note>;
      }
      case "activity": {
        const question = b.questions.find((q) => q.id === item.question)!;
        if (question.capture) {
          const target = question.capture.trace;
          return (
            <CapturedActivity
              s={s}
              question={question}
              record={item.record}
              model={models.get(target)!}
              group={number(target)}
            />
          );
        }
        return (
          <Activity
            s={s}
            focusChanged={(on) => {
              if (on) activeCheck = item.question;
              else if (activeCheck === item.question) activeCheck = undefined;
            }}
            question={question}
            record={item.record}
          />
        );
      }
      case "fallback":
        return (
          <View style={{ gap: t.gap.inline }}>
            <Label>静态讲解</Label>
            <Body>{item.alt}</Body>
          </View>
        );
      case "steps": {
        const model = models.get(item.trace)!;
        return (
          <View style={{ gap: t.gap.block }}>
            {item.steps.map(({ at, caption }) => (
              <View style={{ gap: t.gap.inline }}>
                <If when={enabled()} else={<Label>{"第 " + at + " 步"}</Label>}>
                  <Lines>
                    <Line
                      id={"step-" + key + "-" + at}
                      prominent
                      selected={model.step() === at}
                      title={"第 " + at + " 步，访问第 " + model.trace.sequence[at - 1] + " 页"}
                      hint={model.step() === at ? "查看当前推演" : "在推演中查看"}
                      trailing
                      onPress={() => {
                        model.comparing.set(true);
                        model.seek(at);
                        visitTrace(item.trace, section, key);
                      }}
                    />
                  </Lines>
                </If>
                <StepResult track={model.trace} step={at} caption={caption} />
              </View>
            ))}
          </View>
        );
      }
      case "walkthrough":
        return <If when={enabled()}>{legacy?.steps(models.get("")!.seek, models.get("")!.step())}</If>;
      case "prediction":
        return legacy?.prediction(
          b.questions.find((q) => q.scope === "inline" && q.lecture === lecture.id),
          () => models.get("")!.go("#end"),
        );
      case "trace":
      case "fifo": {
        const id = item.kind === "trace" ? item.id : "";
        const model = models.get(id)!;
        const expand = id ? "expand-" + id : "expand";
        return (
          <If
            when={enabled()}
            else={
              <View ref={(node) => targets.set(id, node)} style={{ gap: t.gap.inline }}>
                <Label>{labels.has(id) ? "静态讲解　" + labels.get(id) : "静态讲解"}</Label>
                <Body>
                  {item.kind === "trace" ? item.alt : "静态讲解模式。下方按步骤列出两组队列和缺页次数。"}
                </Body>
                <If when={item.kind === "trace" && model.step() > 0}>
                  <Each of={[model.step()]}>
                    {(at) => (
                      <View testID={"static-" + id} style={{ gap: t.gap.inline }}>
                        <Label>
                          {"第 " + at() + " 步，访问第 " + model.trace.sequence[at() - 1] + " 页"}
                        </Label>
                        <StepResult
                          track={model.trace}
                          step={at()}
                          caption={"从队首到队尾，按装入时间排列。"}
                        />
                      </View>
                    )}
                  </Each>
                </If>
              </View>
            }
          >
            <View
              ref={(node) => {
                targets.set(id, node);
              }}
              testID={"experiment-" + id}
              style={{ gap: t.gap.label }}
            >
              <If when={labels.has(id)}>
                <Label>{labels.get(id)}</Label>
              </If>
              <FifoDemo model={model} />
              <View class="flex-row items-center justify-between flex-wrap">
                <If when={!!legacy} else={<Label>先进先出（FIFO）</Label>}>
                  <Action
                    id="fault"
                    buttonRef={(node) => target("fault", node)}
                    label="缺页中断"
                    onPress={() => follow("#page-fault")}
                    popup
                  />
                </If>
                <Action
                  id={expand}
                  buttonRef={(node) => {
                    if (selected() === id) target("expand", node);
                  }}
                  label="展开推演"
                  icon="expand"
                  onPress={() => {
                    navigate();
                    remember(topY);
                    landing = s.address();
                    fromTrace = true;
                    selected.set(id);
                    if (preview) preview.previewTrace = { lecture: lecture.id, id };
                    s.immersive.set(true);
                  }}
                />
              </View>
            </View>
          </If>
        );
      }
    }
  }
  return (
    <If
      when={s.immersive()}
      else={
        <Scroll
          class="flex-1"
          testID="reading"
          ref={(node) => {
            scroll = node;
            initialized = false;
          }}
          accessibilityLabel="讲义正文"
          onWheel={scrollManually}
          onScrollDragStart={scrollManually}
          onKeyDown={navigate}
          onPressDown={navigate}
          focusable
          onLayout={(e) => {
            const resized = viewportHeight > 0 && e.bounds.size.height !== viewportHeight;
            viewportHeight = e.bounds.size.height;
            if (resized && pinnedVisit && initialized)
              requestAnimationFrame(() => {
                if (pinnedVisit) restore(landing);
              });
          }}
          onScroll={(e) => {
            topY = e.offset.y;
          }}
          onScrollEnd={(e) => {
            topY = e.offset.y;
            remember(e.offset.y);
            for (const model of models.values()) {
              const node = model.control();
              if (!node || model.scrubbing() || !readingHere()) continue;
              void node.measure().then((box) => {
                if (
                  node !== model.control() ||
                  model.scrubbing() ||
                  !readingHere() ||
                  s.immersive() ||
                  props.panel
                )
                  return;
                if (
                  !box ||
                  box.pagePosition.y + box.bounds.size.height <= t.component.toolbar.height ||
                  box.pagePosition.y >= t.component.toolbar.height + viewportHeight
                )
                  scroll.focus();
              });
            }
            const link = trigger;
            if (link)
              void link.measure().then((box) => {
                if (!box || !readingHere() || props.panel) return;
                if (
                  box.pagePosition.y + box.bounds.size.height <= t.component.toolbar.height ||
                  box.pagePosition.y >= windowSize().height
                )
                  link.blur();
              });
          }}
        >
          <If when={!props.panel && !s.error()}>
            <Paging move={page} />
          </If>
          <View
            class="self-center w-full"
            style={{
              maxWidth: t.reader.measure + 2 * inset(),
              paddingHorizontal: inset(),
              paddingTop: t.space[16],
              paddingBottom: t.space[48],
              gap: t.gap.block,
            }}
            onLayout={(e) => {
              const size = e.bounds.size;
              width.set(size.width - 2 * inset());
              if (!initialized || measuredWidth !== size.width || scale !== fontScale()) {
                const mounting = !initialized;
                if (mounting) {
                  landingActive = true;
                  setTimeout(finishLanding, 1000);
                } else finishLanding();
                scale = fontScale();
                initialized = true;
                measuredWidth = size.width;
                requestAnimationFrame(() => {
                  if (mounting && !landingActive) return;
                  restore(mounting || pinnedVisit ? landing : s.address());
                  if (
                    mounting &&
                    (visitDepth ||
                      fromTrace ||
                      returningLink ||
                      (landing && landing.offset === 0 && landing.block === undefined))
                  )
                    requestAnimationFrame(() => {
                      if (!landingActive || !readingHere() || s.immersive()) return;
                      // Images, wrapped links and reader-width changes can alter
                      // the source geometry on the first measured frame.
                      restore(landing);
                      if (fromTrace) {
                        fromTrace = false;
                        if (landing?.layout !== layout())
                          targets.get(selected())?.reveal({ vertical: "start", animated: false });
                        return;
                      }
                      if (trigger) {
                        trigger.reveal({ vertical: "nearest", animated: false });
                        if (inputModality() === "keyboard")
                          requestAnimationFrame(() => {
                            if (readingHere() && inputModality() === "keyboard") trigger?.focus();
                          });
                      }
                    });
                });
              }
            }}
          >
            <View class="flex-row items-center justify-between">
              <View class="flex-1">
                <Heading
                  id="headline"
                  label={lecture.title === lecture.headline ? undefined : lecture.title}
                  title={lecture.headline}
                />
              </View>
              <If when={!!illustration && !compact() && width() / fontScale() >= t.container.compare}>
                <Image
                  src={illustration!}
                  accessible={false}
                  style={{ aspectRatio: 208 / 130, height: artHeight, objectFit: "contain" }}
                />
              </If>
            </View>
            {lecture.sections.map((section, i) => (
              <View
                testID={"section-" + section.anchor}
                onLayout={(e) => placed(section.anchor, e.bounds.origin.y)}
                style={{ gap: t.gap.paragraph }}
              >
                <If
                  when={
                    i > 0 ||
                    (!legacy && section.title !== lecture.headline && section.title !== lecture.title)
                  }
                >
                  <If when={s.reviewTarget() === section.anchor} else={<Lead>{section.title}</Lead>}>
                    <Text
                      role="header"
                      accessibilityLabel={"正在回顾，" + section.title}
                      testID="review-destination"
                      style={{ ...type().heading, color: ink("action") }}
                    >
                      {section.title}
                    </Text>
                  </If>
                </If>
                {section.blocks.map((item, j) => {
                  const key = section.anchor + "-" + j;
                  return (
                    <View
                      testID={"block-" + key}
                      onLayout={(e) =>
                        blocks.set(key, { y: e.bounds.origin.y, height: e.bounds.size.height })
                      }
                    >
                      {block(item, key, section.anchor)}
                    </View>
                  );
                })}
              </View>
            ))}
            <View style={{ gap: t.gap.block, marginTop: t.space[16] }}>
              <View class="self-start">
                <Action
                  id="read-complete"
                  icon={s.progress().read.includes(lecture.id) ? "reset" : "check"}
                  label={s.progress().read.includes(lecture.id) ? "标为未读" : "标记为已读"}
                  onPress={() =>
                    s.progress().read.includes(lecture.id) ? s.unread(lecture.id) : s.complete(lecture.id)
                  }
                />
              </View>
              <If
                when={!!s.review()}
                else={
                  <>
                    <ChapterPractice s={s} lecture={lecture} last={!next} />
                    <Lines>
                      <If when={next}>
                        <Line
                          id="next-lecture"
                          title={next?.title ?? ""}
                          hint="下一节"
                          trailing
                          prominent
                          onPress={() => s.start(next.id)}
                        />
                      </If>
                      <If when={!next}>
                        <Line id="return-home" title="回到目录" trailing onPress={() => s.tab("read")} />
                      </If>
                    </Lines>
                  </>
                }
              >
                <View class="self-start">
                  <Action
                    id="return-source"
                    icon="back"
                    variant="secondary"
                    label={s.route() === "drill" ? "返回练习" : "返回原文"}
                    onPress={s.returnToSource}
                  />
                </View>
              </If>
            </View>
          </View>
        </Scroll>
      }
    >
      <Scroll testID="full-trace" class="flex-1">
        <If
          when={short()}
          else={
            <View
              class="self-center w-full"
              style={{ maxWidth: t.reader.measure + 2 * inset(), padding: inset(), gap: t.gap.paragraph }}
            >
              <Heading title="先进先出" label={lecture.title} />
              <If when={labels.has(selected())}>
                <Label>{labels.get(selected())}</Label>
              </If>
              <FifoDemo model={current()} />
              <Note>队首在左。命中时顺序不变。缺页且没有空位时，换出队首的页。</Note>
              <View class="self-end">
                <Action
                  id="collapse-trace"
                  label="收起推演"
                  icon="collapse"
                  onPress={() => s.immersive.set(false)}
                />
              </View>
            </View>
          }
        >
          <View
            class="self-center w-full"
            style={{ maxWidth: t.window.large, paddingHorizontal: t.space[16] }}
          >
            <If when={labels.has(selected())}>
              <Label>{labels.get(selected())}</Label>
            </If>
            <LandscapeFifo model={current()} />
          </View>
        </If>
      </Scroll>
    </If>
  );
}

// One actionable set at a time. Other sets keep the author's wording and
// remain visible without turning a chapter ending into a second practice home.
function ChapterPractice(props: { s: Session; lecture: Lecture; last: boolean }) {
  const s = props.s,
    book = s.book();
  const manual = signal("");
  const groups = computed(() => chapterSets(book, props.lecture, s.events()));
  const current = () => groups().entries.find((v) => v.plan.id === manual()) ?? groups().selected;
  const exams = props.last ? book.plans.filter((p) => p.mode === "exam") : [];
  const all = signal(false);
  const drafts = () => s.progress().drafts.map((d) => d.drill);
  let top: ViewRef | undefined;
  function choose(id: string) {
    manual.set(id);
    requestAnimationFrame(() => top?.reveal({ vertical: "nearest", animated: !reduced() }));
  }
  return (
    <>
      <If when={!!current()}>
        <View style={{ gap: t.gap.intro }}>
          <View
            ref={(v) => {
              top = v;
            }}
          >
            <Label>{current()?.pending ? "回顾刚才的难点" : "本节练习"}</Label>
          </View>
          <Each of={current() ? [current()!.plan] : []} key={(p) => p.id}>
            {(p) => (
              <LocalPractice
                evidence={s.events()}
                book={book}
                scope={"lecture:" + props.lecture.id}
                drafts={drafts()}
                plan={p()}
                start={s.startPractice}
              />
            )}
          </Each>
          <If when={groups().entries.length > 1}>
            <Lines>
              <Each
                of={groups().entries.filter((v) => v.plan.id !== current()?.plan.id)}
                key={(v) => v.plan.id}
              >
                {(v) => (
                  <Line
                    id={"chapter-set-" + v().plan.id}
                    title={v().plan.title}
                    hint={
                      (v().pending ? "待回顾　" : v().count === v().plan.questions.length ? "练过　" : "") +
                      v().plan.questions.length +
                      " 题"
                    }
                    right="切换"
                    onPress={() => choose(v().plan.id)}
                  />
                )}
              </Each>
            </Lines>
          </If>
        </View>
      </If>
      <Each of={all() ? exams : exams.slice(0, 1)} key={(p) => p.id}>
        {(p) => (
          <PracticeOffer
            book={book}
            plan={p()}
            previous={lastExam(book, p(), s.events())}
            drafts={drafts()}
            start={s.startPractice}
            reopen={s.reopenExam}
          />
        )}
      </Each>
      <If when={exams.length > 1}>
        <Action
          id="chapter-exams"
          label={all() ? "收起其他考试" : "其他考试"}
          expanded={all()}
          onPress={() => all.set(!all())}
        />
      </If>
    </>
  );
}
