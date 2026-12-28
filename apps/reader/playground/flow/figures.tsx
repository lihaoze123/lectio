// Still pictures of a lesson. The same page keeps the same paper everywhere.
import { Text, View, colorScheme, type JSX } from "nsh";
import { SymbolIcon } from "../../src/ui/design/symbols";
import { compact, digit, ink, t, tint, tool } from "../../src/ui/design/theme";
import { Stage } from "../stage";
import { pigmentInk, pigments, scaled } from "../primitives/kit";
import { inset } from "./parts";
import type { Figure } from "./lessons";

// What the reader looks at or handles lies on one ground. A phone gives it the
// whole width of the screen, a wider window sets it around the text.
export function Board(props: {
  id: string;
  task?: string;
  note?: string;
  tone?: "success" | "title" | "secondary";
  children: JSX.Element;
}) {
  return (
    <Bleed>
      <View
        testID={props.id}
        selectable={false}
        style={{
          gap: t.gap.paragraph,
          paddingVertical: compact() ? t.space[16] : t.pilot.stage.inset,
          paddingHorizontal: inner(),
          borderRadius: compact() ? 0 : t.pilot.stage.corner,
          borderCurve: "continuous",
          backgroundColor: ink("experiment"),
        }}
      >
        <If when={!!props.task}>
          <Text testID={props.id + "-task"} style={{ ...tool.prompt, color: ink("title") }}>
            {props.task}
          </Text>
        </If>
        {props.children}
        <If when={!!props.note}>
          <Text
            testID={props.id + "-note"}
            accessibilityLiveRegion="polite"
            style={{ ...tool.content, color: ink(props.tone ?? "secondary") }}
          >
            {props.note}
          </Text>
        </If>
      </View>
    </Bleed>
  );
}
export const inner = () => (compact() ? inset() : t.pilot.stage.inset);
export function Bleed(props: { children: JSX.Element }) {
  return (
    <If when={compact()} else={<Stage>{props.children}</Stage>}>
      <View style={{ marginHorizontal: -inset() }}>{props.children}</View>
    </If>
  );
}

const cardWidth = t.pilot.stage.compactInset + t.space[48];
export const card = { w: cardWidth, h: Math.round((cardWidth * t.fifo.height) / t.fifo.width) };
export function PageCard(props: { page: number; faded?: boolean; label?: string; w?: number }) {
  const p = pigments[props.page - 1];
  const dark = () => colorScheme() === "dark";
  return (
    <View
      accessible
      accessibilityLabel={"第 " + props.page + " 页" + (props.label ? "，" + props.label : "")}
      class="items-center justify-center"
      style={{
        width: props.w ?? card.w,
        height: Math.round(((props.w ?? card.w) * card.h) / card.w),
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        backgroundColor: dark() ? p.darkPaper : p.paper,
        opacity: props.faded ? t.state.disabledOpacity : 1,
      }}
    >
      <Text style={{ ...digit(true), fontVariant: "tabular-nums", color: pigmentInk(p) }}>{props.page}</Text>
    </View>
  );
}
function Under(props: { children?: string }) {
  return (
    <Text
      style={{
        ...t.type.caption,
        minHeight: scaled(t.type.caption.lineHeight),
        textAlign: "center",
        color: ink("secondary"),
      }}
    >
      {props.children ?? ""}
    </Text>
  );
}
function Labelled(props: { page: number; under?: string; faded?: boolean }) {
  return (
    <View class="items-center" style={{ gap: t.space[4] }}>
      <PageCard page={props.page} faded={props.faded} label={props.under} />
      <Under>{props.under}</Under>
    </View>
  );
}
function Pages(props: { children: JSX.Element }) {
  return (
    <View class="flex-row justify-center items-start" style={{ gap: t.space[12] }}>
      {props.children}
    </View>
  );
}
function Name(props: { children: string }) {
  return <Text style={{ ...t.type.control, color: ink("secondary") }}>{props.children}</Text>;
}
function Middle(props: { children: JSX.Element }) {
  return (
    <View class="justify-center" style={{ height: card.h }}>
      {props.children}
    </View>
  );
}

function Cells(props: { rows: readonly (readonly [string, string])[] }) {
  return (
    <View class="flex-row" style={{ gap: t.optical.limit }}>
      {props.rows.map(([value, name]) => (
        <View class="items-center" style={{ gap: t.space[4] }}>
          <View
            class="items-center justify-center"
            style={{
              minWidth: t.space[48] + t.space[32],
              minHeight: t.hit.touch,
              borderRadius: t.radius.small,
              borderCurve: "continuous",
              backgroundColor: tint("tile"),
            }}
          >
            <Text style={{ ...tool.prompt, fontVariant: "tabular-nums", color: ink("title") }}>{value}</Text>
          </View>
          <Under>{name}</Under>
        </View>
      ))}
    </View>
  );
}

const drawings: Record<Figure, () => JSX.Element> = {
  full: () => (
    <Pages>
      <Labelled page={3} under="页框 0" />
      <Labelled page={1} under="页框 1" />
      <Labelled page={2} under="页框 2" />
      <Middle>
        <SymbolIcon name="back" />
      </Middle>
      <Labelled page={4} under="放哪里？" />
    </Pages>
  ),
  waiting: () => (
    <Pages>
      <Labelled page={1} under="刚又读过" />
      <Labelled page={2} />
      <Labelled page={3} />
      <Middle>
        <SymbolIcon name="back" />
      </Middle>
      <Labelled page={4} under="要装入" />
    </Pages>
  ),
  "first-out": () => (
    <Pages>
      <Labelled page={1} under="换出" faded />
      <Middle>
        <SymbolIcon name="back" />
      </Middle>
      <Labelled page={2} under="下一个走" />
      <Labelled page={3} />
      <Labelled page={4} under="刚装入" />
    </Pages>
  ),
  "two-queues": () => (
    <View style={{ gap: t.space[16] }}>
      <View style={{ gap: t.space[8] }}>
        <Name>3 个页框：接着读 1 和 2，都命中</Name>
        <Pages>
          <Labelled page={1} under="先走" />
          <Labelled page={2} />
          <Labelled page={5} under="刚装入" />
        </Pages>
      </View>
      <View style={{ gap: t.space[8] }}>
        <Name>4 个页框：接着读 1 和 2，都缺页</Name>
        <Pages>
          <Labelled page={2} under="先走" />
          <Labelled page={3} />
          <Labelled page={4} />
          <Labelled page={5} under="刚装入" />
        </Pages>
      </View>
    </View>
  ),
  address: () => (
    <View class="items-center" style={{ gap: t.space[12] }}>
      <Name>虚拟地址 8205 = 2 × 4096 + 13</Name>
      <Cells rows={[["2", "页号"], ["13", "页内偏移"]]} />
      <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
        <SymbolIcon name="down" size={t.component.icon.inline} />
        <Name>查页表，第 2 页在页框 7</Name>
      </View>
      <Cells rows={[["7", "页框号"], ["13", "页内偏移"]]} />
    </View>
  ),
};
export const Drawing = (props: { figure: Figure }) => drawings[props.figure]();
