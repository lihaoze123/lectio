// One point: its part of the section's lesson, and at the end the way on.
import type { Passage } from "../compose/manifest";
import { Scroll, View, batch, effect, signal, type ScrollRef } from "nsh";
import { Action } from "../../src/ui/design/button";
import { ink, t } from "../../src/ui/design/theme";
import { Heading } from "../../src/ui/design/type";
import type { Flow, Trail } from "./course";
import { sectionsOf, written, type Point } from "./outline";
import { Paper } from "./paper";
import { Arrive, Bar, Caption, Column, Keys, Main, Panel, Row, Side, inset, panelPad, top, wide } from "./parts";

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
            !written(step) ? "样张没写" : flow.again(step) ? (flow.again(step) === "reread" ? "再做一题" : "要再看") : flow.owed(step).length ? flow.owed(step).length + " 题不会" : flow.isDone(step) ? "学完了" : undefined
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
    if (restored || !height() || length() < from + height()) return;
    restored = true;
    requestAnimationFrame(() => scroll?.scrollTo({ y: from, animated: false }));
  });

  const after = flow.following(point, trail);
  const home = trail ? "返回清单" : found ? "返回查找" : "返回地图";
  const onward = !after ? (trail ? "看完了，回清单" : "学完了，回地图") : after.kind === "drill" ? "做小节练习" : "下一个：" + after.title;
  // The set at the end of a section can wait. Nobody asks why.
  const later = () => batch(() => { flow.finish(point.id); flow.skip(after!); flow.home(); });
  const keepPlace = () => {
    if (restored && !seek) flow.keep(point.id, { y: y() });
  };
  const back = () => batch(() => { keepPlace(); if (trail) flow.route.set(trail.back); else if (found) flow.route.set({ page: "search" }); else flow.leaveTo(point); });

  const near = signal(false);
  const rail = signal(true);
  const docked = () => wide() && rail();
  return (
    <View class="flex-1 flex-row" testID="point">
      <If when={!near()}>
        <Keys map={{ escape: back }} />
      </If>
      <If when={docked()}>
        <View
          testID="point-rail"
          style={{ width: t.reader.side, backgroundColor: ink("sidebar"), paddingHorizontal: t.space[12], gap: t.gap.block }}
        >
          <View class="flex-row items-center justify-between" style={{ minHeight: t.component.toolbar.height }}>
            <Action id="point-back" shell icon="back" label={home} onPress={back} />
            <Action id="rail-hide" shell icon="panel" iconOnly label="收起目录" onPress={() => rail.set(false)} />
          </View>
          <View style={{ gap: t.gap.inline }}>
            <View style={{ paddingHorizontal: t.space[12] }}>
              <Caption>{section.number + " " + section.title}</Caption>
            </View>
            <Neighbours flow={flow} point={point} trail={trail} />
          </View>
        </View>
      </If>
      <View class="flex-1">
        <Bar
          line={y() > 0}
          lead={docked() ? inset() : undefined}
          left={
            <If when={!docked()}>
              <Action id="point-back" shell icon="back" iconOnly={!wide()} label={home} onPress={back} />
            </If>
          }
          right={
            <If when={!docked()}>
              <Action
                id="point-contents"
                shell
                icon={wide() ? "panelOpen" : "stack"}
                iconOnly
                popup={!wide()}
                label="这一小节的内容"
                onPress={() => (wide() ? rail.set(true) : near.set(true))}
              />
            </If>
          }
        />
        <Arrive>
          <Scroll
            testID="reading"
            class="flex-1"
            ref={(node) => { scroll = node; }}
            onLayout={(e) => height.set(e.bounds.size.height)}
            onScroll={(e) => y.set(Math.max(0, e.offset.y))}
            onScrollEnd={keepPlace}
          >
            <View onLayout={(e) => length.set(e.bounds.size.height)}>
              <Column top={top()} bottom={t.space[48]}>
                <Heading label={section.number + " " + section.title + "　" + point.title} title={point.part.split(/(?<=，)/)} />
                <View style={{ marginTop: t.gap.paragraph }}>
                  <Paper point={point} seek={seek} />
                </View>
                <View class="flex-row items-center justify-end" style={{ marginTop: t.pilot.gap.section, gap: t.gap.action }}>
                  <If when={after?.kind === "drill" && !flow.isDone(point)}>
                    <Side>
                      <Action id="later" snug size="large" label="先不做" onPress={later} />
                    </Side>
                  </If>
                  <Main>
                    <Action id="proceed" variant="primary" truncate label={onward} onPress={() => flow.leavePoint(point, trail)} />
                  </Main>
                </View>
              </Column>
            </View>
          </Scroll>
        </Arrive>
      </View>
      <Panel open={near()} side="left" title={section.number + " " + section.title} close={() => near.set(false)}>
        <View style={{ paddingHorizontal: panelPad(), paddingBottom: t.space[24] }}>
          <Neighbours flow={flow} point={point} trail={trail} close={() => near.set(false)} />
        </View>
      </Panel>
    </View>
  );
}
