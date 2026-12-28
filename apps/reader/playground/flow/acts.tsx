// The few things a reader does inside a lesson, always on the picture itself.
// An act shows and changes its value. The button at the foot of the page checks it.
import { Text, View, signal } from "nsh";
import { Button } from "nsh/base";
import { respond, place, teach, wave } from "../../src/ui/design/motion";
import { depth, ink, over, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Mark } from "../../src/ui/design/choice";
import { FaultChart, max } from "../primitives/adjust";
import { WordBoard } from "../primitives/assemble";
import { Piece, pigments, scaled, type Box } from "../primitives/kit";
import { card, PageCard } from "./figures";
import { settled, type Work } from "./course";
import type { Part } from "./lessons";

type Of<K extends Part["kind"]> = Extract<Part, { kind: K }>;
export type Act = Of<"order" | "frames" | "mark" | "clock" | "build">;
type Tried = { frames: number; seen: number[] };

export const isAct = (part: Part): part is Act =>
  part.kind === "order" || part.kind === "frames" || part.kind === "mark" || part.kind === "clock" || part.kind === "build";

const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join();
export function initial(part: Act): unknown {
  switch (part.kind) {
    case "order":
      return part.start;
    case "frames":
      return { frames: 2, seen: [2] };
    case "clock":
      return 0;
    default:
      return [];
  }
}
export function solution(part: Act): unknown {
  switch (part.kind) {
    case "order":
    case "mark":
      return part.answer;
    case "build":
      return part.answers[0];
    case "frames":
      return { frames: 4, seen: [2, 3, 4] };
    case "clock":
      return turns.length - 1;
  }
}
// Something has been done that is worth checking.
export function ready(part: Act, value: unknown) {
  if (part.kind === "order") return !same(value as number[], part.start);
  return !Array.isArray(value) || value.length > 0;
}
export function judge(part: Act, value: unknown) {
  switch (part.kind) {
    case "order":
      return same(value as number[], part.answer);
    case "mark":
      return same([...(value as number[])].sort((a, b) => a - b), part.answer);
    case "build":
      return part.answers.some((a) => same(a, value as number[]));
    case "frames": {
      const { seen } = value as Tried;
      return seen.includes(3) && seen.includes(4);
    }
    case "clock":
      return value === turns.length - 1;
  }
}
// Two acts are driven by the main button itself, one step a press.
export function forward(part: Act, value: unknown): { label: string; value: unknown } | undefined {
  if (part.kind === "clock") return { label: "看下一步", value: (value as number) + 1 };
  if (part.kind === "frames") {
    const { frames, seen } = value as Tried;
    // Dragged past the answer to the end of the range, the button leads back to it.
    const n = frames < max ? frames + 1 : seen.includes(3) ? 4 : 3;
    return { label: frames < max ? "加一个页框" : "回到 " + n + " 个页框", value: { frames: n, seen: [...new Set([...seen, n])] } };
  }
  return undefined;
}

type Props<K extends Act["kind"]> = {
  id: string;
  part: Of<K>;
  work: () => Work | undefined;
  set: (value: unknown) => void;
  width: () => number;
};
function use<T>(props: { part: Act; work: () => Work | undefined }) {
  return {
    value: () => (props.work()?.value ?? initial(props.part)) as T,
    state: () => props.work()?.state ?? "open",
    open: () => (props.work()?.state ?? "open") === "open",
  };
}

// Cards in a row, the first to leave on the left.
function OrderCards(props: Props<"order">) {
  const { value: order, state, open } = use<number[]>(props);
  const { width } = props;
  const held = signal<number | null>(null);
  let before = order();
  const count = props.part.start.length;
  const gap = () => (width() < t.window.short ? t.space[8] : t.space[16]);
  const w = () => Math.min(t.fifo.width, Math.floor((width() - gap() * (count - 1)) / count));
  const h = () => Math.round((w() * t.fifo.height) / t.fifo.width);
  const left = () => (width() - count * (w() + gap()) + gap()) / 2;
  const top = () => scaled(t.type.caption.lineHeight) + t.space[8];
  const slot = (i: number): Box => ({ x: left() + i * (w() + gap()), y: top(), w: w(), h: h() });
  function move(page: number, to: number) {
    const target = Math.max(0, Math.min(count - 1, to));
    if (order().indexOf(page) === target) return;
    const next = order().filter((p) => p !== page);
    next.splice(target, 0, page);
    props.set(next);
  }
  function press(page: number) {
    const picked = held();
    if (picked === null) {
      before = order();
      held.set(page);
    } else {
      if (picked !== page) move(picked, order().indexOf(page));
      held.set(null);
    }
  }
  const verdict = (page: number) => {
    if (state() === "right") return "right" as const;
    if (state() !== "wrong") return undefined;
    return order().indexOf(page) === props.part.answer.indexOf(page) ? ("right" as const) : ("wrong" as const);
  };
  return (
    <View style={{ height: top() + h() }}>
      {["最先换出", "最后换出"].map((label, i) => (
        <Text
          class="absolute"
          style={{ ...t.type.caption, top: 0, ...(i ? { right: left() } : { left: left() }), color: ink("secondary") }}
        >
          {label}
        </Text>
      ))}
      {props.part.start.map((_, i) => (
        <View
          accessible={false}
          class="absolute"
          style={{
            left: slot(i).x,
            top: slot(i).y,
            width: w(),
            height: h(),
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor: tint("well"),
          }}
        />
      ))}
      {props.part.start.map((page) => (
        <Piece
          id={props.id + "-page-" + page}
          label={String(page)}
          place={"第 " + (order().indexOf(page) + 1) + " 个换出"}
          box={() => slot(order().indexOf(page))}
          width={width}
          held={() => held() === page}
          locked={() => !open()}
          centered
          sideways
          pigment={pigments[page - 1]}
          verdict={() => verdict(page)}
          turn={() => (state() === "right" ? wave(order().indexOf(page), count) : 0)}
          keys={{
            left: () => move(page, order().indexOf(page) - 1),
            right: () => move(page, order().indexOf(page) + 1),
            escape: () => {
              props.set(before);
              held.set(null);
            },
          }}
          onPress={() => press(page)}
          onLift={() => {
            before = order();
            held.set(null);
          }}
          onDrag={(x) => move(page, Math.floor((x - left() + gap() / 2) / (w() + gap())))}
          onDrop={(_, __, finished) => {
            if (!finished) props.set(before);
          }}
        />
      ))}
    </View>
  );
}

function Frames(props: Props<"frames">) {
  const { value } = use<Tried>(props);
  return (
    <FaultChart
      id={props.id}
      width={props.width}
      frames={() => value().frames}
      seen={() => value().seen}
      choose={(n) => {
        const frames = Math.max(1, Math.min(max, Math.round(n)));
        if (frames !== value().frames) props.set({ frames, seen: [...new Set([...value().seen, frames])] });
      }}
    />
  );
}

// The reader circles on the row of what comes next, as on a printed line.
function MarkRow(props: Props<"mark">) {
  const { value: marked, state, open } = use<number[]>(props);
  const done = () => settled(props.work());
  const { part } = props;
  return (
    <View style={{ gap: t.space[16] }}>
      <View style={{ gap: t.space[8] }}>
        <Text style={{ ...t.type.caption, color: ink("secondary") }}>内存里</Text>
        <View class="flex-row" style={{ gap: t.space[8] }}>
          {part.held.map((page) => (
            <View class="items-center" style={{ gap: t.space[4] }}>
              <PageCard page={page} faded={done() && page === part.out} label={done() && page === part.out ? "换出" : ""} />
              <Text style={{ ...t.type.caption, color: ink("title"), opacity: done() && page === part.out ? 1 : 0 }}>
                换出
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: t.space[8] }}>
        <Text style={{ ...t.type.caption, color: ink("secondary") }}>装入 4 以后，依次读</Text>
        <View class="flex-row" style={{ gap: t.space[4] }}>
          {part.next.map((page, i) => {
            const on = () => marked().includes(i);
            const right = () => part.answer.includes(i);
            // Only what the reader circled is graded. What they missed stays theirs to find.
            const wrong = () => state() === "wrong" && on() && !right();
            return (
              <Button
                testID={props.id + "-next-" + i}
                accessibilityLabel={
                  "第 " + (i + 1) + " 次，读第 " + page + " 页，" + (on() ? "已圈" : "未圈") + (wrong() ? "，不该圈" : "")
                }
                selected={on()}
                disabled={!open()}
                onPress={() => props.set(on() ? marked().filter((n) => n !== i) : [...marked(), i])}
                class="flex-1 items-center justify-center"
                style={{
                  maxWidth: t.space[48] + t.space[16],
                  minHeight: t.hit.touch,
                  borderRadius: t.radius.control,
                  borderCurve: "continuous",
                  backgroundColor: tint("tile"),
                  boxShadow: edge(on(), wrong()),
                  transitionProperty: "background-color, box-shadow",
                  transitionDuration: respond(),
                }}
                hoverStyle={{ backgroundColor: open() ? over("tile", "hover") : tint("tile") }}
                activeStyle={{ backgroundColor: over("tile", "pressed") }}
                focusVisibleStyle={{ boxShadow: ring(edge(on(), wrong())) }}
              >
                <Text style={{ ...tool.prompt, fontVariant: "tabular-nums", color: ink(wrong() ? "error" : "title") }}>
                  {page}
                </Text>
                <If when={state() === "right" && on()}>
                  <View
                    class="absolute"
                    style={{ top: 0, right: 0, width: t.component.icon.size, height: t.component.icon.size }}
                  >
                    <Mark id={props.id + "-mark-" + i} chosen correct delay={wave(part.answer.indexOf(i), part.answer.length)} />
                  </View>
                </If>
              </Button>
            );
          })}
        </View>
      </View>
    </View>
  );
}
const edge = (on: boolean, wrong: boolean) =>
  "inset 0 0 0 " +
  (on ? t.component.focus.width : t.optical.step) +
  "px " +
  (wrong ? ink("error") : on ? ink("action") : tint("divider"));

// What the hand does, turn by turn.
const turns = [
  { hand: 0, pages: [1, 2, 3, 4], bits: [1, 1, 0, 1], say: "指针停在第 1 页。" },
  { hand: 1, pages: [1, 2, 3, 4], bits: [0, 1, 0, 1], say: "第 1 页的访问位是 1，最近用过。改成 0，放过它。" },
  { hand: 2, pages: [1, 2, 3, 4], bits: [0, 0, 0, 1], say: "第 2 页也是 1，同样改成 0，继续往前。" },
  { hand: 3, pages: [1, 2, 5, 4], bits: [0, 0, 1, 1], say: "第 3 页是 0，换出它。第 5 页装进来，访问位设为 1，指针再往前一格。" },
];
export const saying = (step: number) => turns[step].say;

function Clock(props: Props<"clock">) {
  const { value } = use<number>(props);
  const turn = () => turns[value()];
  const label = scaled(t.type.caption.lineHeight);
  const box = { w: scaled(96), h: card.h + t.space[4] + label };
  const width = () => Math.min(props.width(), t.space[48] * 6);
  const height = box.h * 3 - t.space[16];
  const spots = () => [
    { x: width() / 2, y: box.h / 2 },
    { x: width() - box.w / 2, y: height / 2 },
    { x: width() / 2, y: height - box.h / 2 },
    { x: box.w / 2, y: height / 2 },
  ];
  const reach = (height - 2 * box.h) / 2;
  return (
    <View class="self-center" style={{ width: width(), height }}>
      <View
        testID={props.id + "-hand"}
        accessible={false}
        class="absolute items-center"
        style={{
          left: width() / 2 - reach,
          top: height / 2 - reach,
          width: 2 * reach,
          height: 2 * reach,
          transform: [{ rotate: turn().hand * 90 + "deg" }],
          transitionProperty: "transform",
          transitionDuration: place(),
          transitionTimingFunction: "ease-out",
        }}
      >
        <View
          class="rounded-full"
          style={{ width: t.space[4], height: reach, backgroundColor: ink("action") }}
        />
      </View>
      <View
        accessible={false}
        class="absolute rounded-full"
        style={{
          left: width() / 2 - t.space[8],
          top: height / 2 - t.space[8],
          width: t.space[16],
          height: t.space[16],
          backgroundColor: ink("action"),
        }}
      />
      {[0, 1, 2, 3].map((i) => {
        const here = () => turn().hand === i;
        const bit = () => turn().bits[i];
        const changed = () => value() > 0 && turns[value() - 1].bits[i] !== bit();
        return (
          <View
            testID={props.id + "-frame-" + i}
            accessible
            accessibilityLabel={
              "第 " + turn().pages[i] + " 页，访问位 " + bit() + (here() ? "，指针停在这里" : "")
            }
            class="absolute items-center"
            style={{ left: spots()[i].x - box.w / 2, top: spots()[i].y - box.h / 2, width: box.w, gap: t.space[4] }}
          >
            <View
              style={{
                borderRadius: t.radius.control,
                borderCurve: "continuous",
                boxShadow: here()
                  ? "0 0 0 " + t.component.focus.width + "px " + ink("action")
                  : depth("rest"),
                transitionProperty: "box-shadow",
                transitionDuration: teach(),
              }}
            >
              <Each of={[turn().pages[i]]} key={(p) => p}>
                {(page) => <PageCard page={page()} />}
              </Each>
            </View>
            <Text
              style={{
                ...t.type.caption,
                fontVariant: "tabular-nums",
                color: ink(changed() ? "onSelected" : "secondary"),
                fontWeight: changed() ? t.weight.medium : t.weight.regular,
              }}
            >
              访问位 {bit()}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Build(props: Props<"build">) {
  const { value, state, open } = use<number[]>(props);
  return (
    <WordBoard
      id={props.id}
      lead={props.part.lead}
      words={props.part.words}
      width={props.width}
      line={value}
      set={props.set}
      locked={() => !open()}
      passed={() => state() === "right"}
    />
  );
}

export function ActView(props: Omit<Props<never>, "part"> & { part: Act }) {
  const { part, ...rest } = props;
  switch (part.kind) {
    case "order":
      return <OrderCards {...rest} part={part} />;
    case "frames":
      return <Frames {...rest} part={part} />;
    case "mark":
      return <MarkRow {...rest} part={part} />;
    case "clock":
      return <Clock {...rest} part={part} />;
    case "build":
      return <Build {...rest} part={part} />;
  }
}
// The line under the picture: how to handle it, then what came of it.
export function remark(part: Act, work: Work | undefined): string {
  const state = work?.state ?? "open";
  if (part.kind === "clock") return saying((work?.value ?? 0) as number);
  if (part.kind === "frames") return state === "open" ? "也可以直接拖滑块，试过的结果会留在图上。" : part.right;
  if (state === "right") return part.right;
  if (state === "shown") return part.right.replace(/^对[，。]/, "");
  if (state === "wrong") return part.wrong;
  if (part.kind === "order") return "拖动卡片，或点一下拿起，再点要放的位置。";
  if (part.kind === "build") return "点一下放上去，再点一下放回来，也可以直接拖。";
  return "点一下圈上，再点一下取消。";
}
