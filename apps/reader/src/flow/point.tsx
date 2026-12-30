// One point: its part of the section's lesson, and at the end the way on.
import { Row } from "../ui/design/row";
import { IconTap } from "../ui/design/tap";
import type { Passage } from "../compose/manifest";
import { Scroll, View, safeArea, batch, effect, signal, untracked, windowSize, type ScrollRef } from "nsh";
import { Action } from "../ui/design/button";
import { handheld, ink, t } from "../ui/design/theme";
import { Heading } from "../ui/design/type";
import type { Flow, Trail } from "./course";
import { sectionsOf, written, type Point } from "./outline";
import { Paper, unread } from "./paper";
import { RailFrame, Spot, Tools, tide } from "./dock";
import { Arrive, Bar, Caption, Column, Keys, Later, Main, Panel, Side, dockHeight, inset, nav, lift, panelPad, railWidth, tail, top } from "./parts";
import { Sight, type Page } from "../compose/fit";
import { Looks } from "./settings";
import { many, tr } from "../ui/words";

// What lies around this page: the points of the same section, never the whole book.
export function Neighbours(props: { flow: Flow; point: Point; trail?: Trail; close?: () => void }) {
  const { flow, point } = props;
  const section = sectionsOf(flow.book()).find((s) => s.id === point.section)!;
  return (
    <View style={{ gap: t.space[4] }}>
      {section.steps.map((step) => (
        <Row
          id={"near-" + step.id}
          dense
          title={step.title}
          selected={step.id === point.id}
          right={
            !written(step) ? tr("flow.state.unwritten") : flow.again(step) ? tr(flow.again(step) === "reread" ? "flow.state.retry" : "flow.state.missed") : flow.owed(step).length ? many("flow.state.owed", flow.owed(step).length) : flow.isDone(step) ? tr("flow.finished") : undefined
          }
          onPress={() => {
            props.close?.();
            if (step.id === point.id) return;
            if (written(step)) flow.open(step, props.trail);
            else flow.show(step);
          }}
        />
      ))}
    </View>
  );
}

export function PointPage(props: { flow: Flow; point: Point; trail?: Trail; found?: { passage?: Passage } }) {
  const { flow, point, trail, found } = props;
  const section = sectionsOf(flow.book()).find((s) => s.id === point.section)!;
  // Learnt before: it opens at its beginning. Looked up: at what was found.
  const seek = found?.passage;
  const from = seek || flow.isDone(point) ? 0 : flow.visit(point.id).y;

  let scroll: ScrollRef | undefined;
  const y = signal(0);
  const height = signal(0);
  const length = signal(0);
  let restored = !from;
  effect(() => {
    if (restored || !height() || !length()) return;
    const far = length() - height();
    const land = () => {
      restored = true;
      requestAnimationFrame(() => scroll?.scrollTo({ y: Math.max(0, Math.min(from, far)), animated: false }));
    };
    if (far >= from) return land();
    // Shorter than it was, as when what opened the rest of it was done before the app was
    // closed. Then as far as it goes.
    const wait = setTimeout(land, 400);
    return () => clearTimeout(wait);
  });

  const after = flow.following(point, trail);
  const home = tr(trail ? "flow.back.plain" : found ? "flow.back.search" : "flow.back.map");
  const onward = !after ? tr(trail ? "flow.point.read" : "flow.point.home") : after.kind === "drill" ? tr("flow.point.drill") : tr("flow.point.next", { title: after.title });
  // The set at the end of a section can wait. Nobody asks why.
  const later = () => batch(() => { if (!shut()) flow.finish(point.id); flow.skip(after!); flow.home(); });
  const keepPlace = () => {
    if (restored && !seek) flow.keep(point.id, { y: y() });
  };
  const back = () => batch(() => { keepPlace(); if (trail) flow.route.set(trail.back); else if (found) flow.route.set({ page: "search" }); else flow.leaveTo(point); });

  const near = signal(false);
  const looks = signal(false);
  // On a tablet the page is for reading until one asks for what lies around it.
  const rail = signal(!handheld());
  const docked = () => nav() === "side" && rail();
  // What could not be opened has not been read.
  const shut = unread(point.lesson);
  const go = () => flow.leavePoint(point, trail, !shut());
  // The tools are there from the first line on. Only who has been at the end has read it.
  let read = false;
  const leaf = () => flow.leavePoint(point, trail, !shut() && (read || ended()));
  // The tools step aside for the one who reads on. At the end they are there with the way on.
  const away = signal(false);
  const reading = tide(away, (v) => away.set(v));
  // Where a board keeps its own buttons at the foot of the screen, they have the place.
  const busy = signal<readonly string[]>([]);
  const lies: Page["lies"] = (board, at) => {
    const now = untracked(busy);
    const foot = windowSize().height - dockHeight() - lift();
    const on = !!at && at.top < foot && at.bottom > foot;
    if (on !== now.includes(board)) busy.set(on ? [...now, board] : now.filter((x) => x !== board));
  };
  const show = () => batch(() => { busy.set([]); reading.show(); });
  const ended = () => length() > 0 && y() + height() >= length() - t.space[48];
  const list = () => near.set(true);
  const style = () => looks.set(true);
  return (
    <View class="flex-1 flex-row" testID="point">
      <If when={!near() && !looks()}>
        <Keys map={{ escape: back }} />
      </If>
      <If when={docked()}>
        <View
          testID="point-rail"
          style={{ width: t.reader.side, backgroundColor: ink("sidebar"), paddingTop: safeArea().top, paddingHorizontal: t.space[12], gap: t.gap.block }}
        >
          <View class="flex-row items-center justify-between" style={{ minHeight: t.component.toolbar.height, paddingVertical: t.space[8] }}>
            <Action id="point-back" shell icon="back" label={home} onPress={back} />
            <Action id="rail-hide" shell icon="panel" iconOnly label={tr("flow.point.hide")} onPress={() => rail.set(false)} />
          </View>
          <View style={{ gap: t.gap.inline }}>
            <View style={{ paddingHorizontal: t.space[12] }}>
              <Caption>{section.number + " " + section.title}</Caption>
            </View>
            <Later><Neighbours flow={flow} point={point} trail={trail} /></Later>
          </View>
        </View>
      </If>
      <View class="flex-1" style={{ paddingTop: safeArea().top }}>
        <Bar
          line={y() > 0}
          title={(nav() === "dock" || handheld()) && !docked() && y() > t.space[48] * 2 ? point.title : undefined}
          lead={docked() ? inset() : undefined}
          left={
            <If when={!docked()}>
              <Action id="point-back" shell icon="back" iconOnly={nav() !== "side"} label={home} onPress={back} />
            </If>
          }
          right={
            <View class="flex-row" style={{ gap: t.gap.inline }}>
              <If when={nav() === "dock" || handheld()}>
                <IconTap id="point-looks" name="type" label={tr("flow.point.looks")} popup onPress={style} />
              </If>
              <If when={nav() === "side" && !docked()}>
                <Action id="point-contents" shell icon="panelOpen" iconOnly label={tr("flow.point.section")} onPress={() => rail.set(true)} />
              </If>
            </View>
          }
        />
        <View class="flex-1" style={{ paddingLeft: nav() === "rail" ? railWidth : 0 }}>
        <Arrive>
          <Scroll
            testID="reading"
            class="flex-1"
            ref={(node) => { scroll = node; }}
            onLayout={(e) => height.set(e.bounds.size.height)}
            onScroll={(e) => {
              y.set(Math.max(0, e.offset.y));
              read ||= ended();
              reading.move(y(), ended());
            }}
            onScrollEnd={keepPlace}
          >
            <View onLayout={(e) => length.set(e.bounds.size.height)}>
              <Column top={top()} bottom={nav() === "dock" ? tail(dockHeight()) - t.space[24] : t.space[48] + safeArea().bottom}>
                <Heading label={section.number + " " + section.title + "　" + point.title} title={point.part.split(/(?<=，)/)} />
                <View style={{ marginTop: t.gap.paragraph }}>
                  <Sight.Provider value={{ height: () => height() || windowSize().height, y, lies, foot: () => (nav() === "dock" ? dockHeight() + lift() : 0) }}>
                    <Paper point={point} seek={seek} />
                  </Sight.Provider>
                </View>
                <View class="flex-row items-center justify-end" style={{ marginTop: t.pilot.gap.section, gap: t.gap.action }}>
                  <If when={after?.kind === "drill" && !flow.isDone(point)}>
                    <Side>
                      <Action id="later" snug size="large" label={tr("flow.point.later")} onPress={later} />
                    </Side>
                  </If>
                  <If when={nav() !== "dock"}>
                    <Main>
                      <Action id="proceed" variant="primary" truncate label={onward} onPress={go} />
                    </Main>
                  </If>
                </View>
              </Column>
            </View>
          </Scroll>
        </Arrive>
        </View>
        <If when={nav() === "dock"}>
          <Tools away={away() || busy().length > 0} show={show} main={{ label: onward, last: ended(), onPress: leaf }}>
            <Spot id="point-contents" icon="stack" title={tr("flow.contents")} label={tr("flow.point.section")} popup onPress={list} />
          </Tools>
        </If>
      </View>
      <If when={nav() === "rail"}>
        <View class="absolute left-0 top-0 bottom-0" style={{ pointerEvents: "box-none" }}>
          <RailFrame>
            <View class="flex-1">
              <Spot id="point-contents" icon="stack" title={tr("flow.contents")} label={tr("flow.point.section")} popup onPress={list} />
            </View>
            <View class="flex-1">
              <Spot id="next" icon="right" title={onward} main onPress={leaf} />
            </View>
          </RailFrame>
        </View>
      </If>
      <Panel open={looks()} title={tr("flow.point.looks")} close={() => looks.set(false)}>
        <View class="w-full self-center" style={{ maxWidth: t.window.short, paddingHorizontal: t.space[24], paddingTop: t.space[8], paddingBottom: t.space[24], gap: t.space[24] }}>
          <Looks />
        </View>
      </Panel>
      <Panel open={near()} side="left" title={section.number + " " + section.title} close={() => near.set(false)}>
        <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24] }}>
          <Neighbours flow={flow} point={point} trail={trail} close={() => near.set(false)} />
        </View>
      </Panel>
    </View>
  );
}
