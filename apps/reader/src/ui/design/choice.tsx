import {
  windowSize,
  type ViewRef,
  inputModality,
  createAnimatedValue,
  createMotion,
  Image,
  Text,
  View,
} from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import check from "../icons/check.svg";
import cross from "../icons/close.svg";
import { finale, press, pressing, refuse, rejoice, respond, teach, teaching } from "./motion";
import { ink, over, pilot, raise, reduced, ring, solid, t, tint, tool } from "./theme";
import { joined, tr } from "../words";

type Props = {
  id: string;
  first?: (node: ViewRef) => void;
  optionRef?: (index: number, node: ViewRef) => void;
  focusSelection?: boolean;
  prompt: string;
  options: readonly string[];
  value: number | null;
  onSelect: (index: number) => void;
  // Omit until grading. The radio remains checked only for the learner's choice.
  correctIndex?: number;
  previewIndex?: number;
  // Restore a checked result without replaying the learner’s gesture.
  silent?: boolean;
};

// Move a clipping window over the check. The counter-translation keeps
// the ink stationary. Nothing outside this icon moves.
function WriteCheck(props: { size?: number; delay?: number; finale?: boolean }) {
  const size = props.size ?? t.component.icon.size;
  const edge = createAnimatedValue(-size);
  const counter = edge.mul(-1);
  void edge.timing(0, props.finale ? finale() : teaching(props.delay));
  return (
    <View style={{ width: size, height: size, overflow: "hidden", transform: [{ translateX: edge }] }}>
      <Image
        accessible={false}
        src={check}
        style={{ width: size, height: size, tintColor: ink("success"), transform: [{ translateX: counter }] }}
      />
    </View>
  );
}

// The end of a section gets one larger check, written once.
export function FinishMark() {
  const size = t.space[32];
  return (
    <If
      when={!reduced()}
      else={<Image accessible={false} src={check} style={{ width: size, height: size, tintColor: ink("success") }} />}
    >
      <WriteCheck size={size} finale />
    </If>
  );
}

export function Mark(props: { correct: boolean; chosen: boolean; id: string; delay?: number }) {
  const size = t.component.icon.size;
  // Decide once on submission. Turning animations back on never replays a grade.
  const animate = props.chosen && !reduced();
  const settle =
    animate && !props.correct
      ? createMotion({
          enter: {
            keyframes: {
              // A wrong answer never bounces. The reader keeps the accepted cross for now.
              scale: pilot()
                ? [t.space[12] / size, 1]
                : [
                    t.space[12] / size,
                    { value: 1 + t.optical.step / size, offset: respond() / teach() },
                    1,
                  ],
            },
            ...teaching(props.delay),
          },
        })
      : undefined;
  return (
    <View class="w-full h-full" testID={animate ? props.id + "-animated" : props.id + "-static"}>
      <If when={animate && props.correct}>
        <WriteCheck delay={props.delay} />
      </If>
      <If when={!animate || !props.correct}>
        <Image
          accessible={false}
          src={props.correct ? check : cross}
          style={{
            width: size,
            height: size,
            tintColor: ink(props.correct ? "success" : "error"),
            transform: settle?.transform,
          }}
        />
      </If>
    </View>
  );
}

export function ChoiceList(props: Props) {
  const nodes: ViewRef[] = [];
  const graded = () => props.correctIndex !== undefined;
  const right = (i: number) => props.correctIndex === i;
  const selected = (i: number) => props.value === i;
  const marked = (i: number) => graded() && (selected(i) || right(i));
  const caption = (i: number) => {
    if (!marked(i)) return "";
    if (right(i)) return tr(selected(i) ? "lesson.look.wasRight" : "lesson.look.answer");
    return tr("lesson.look.yourPick");
  };
  const tone = (i: number) =>
    pilot() ? "title" : graded() ? (right(i) ? "success" : "body") : selected(i) ? "onSelected" : "body";
  const edge = (i: number) => {
    const line = (width: number, color: string) => "inset 0 0 0 " + width + "px " + color;
    if (!pilot()) return undefined;
    if (!selected(i)) return line(t.optical.step, solid("plain").edge);
    if (graded()) return line(t.optical.step, ink(right(i) ? "success" : "error"));
    return line(t.component.focus.width, ink("action"));
  };
  // It can be pressed, so it shows a thin side, in the color of its line.
  const under = (i: number, down: boolean) =>
    !pilot()
      ? undefined
      : edge(i) + ", inset 0 -" + (raise().edge - (down && !graded() ? raise().travel : 0)) + "px 0 " +
        (!selected(i) ? solid("plain").edge : graded() ? ink(right(i) ? "success" : "error") : ink("action"));
  const fill = (i: number) => {
    if (pilot()) return selected(i) && graded() && right(i) ? ink("correctSurface") : tint("tile");
    if (!selected(i)) return "transparent";
    if (!graded()) return ink("selected");
    return ink(right(i) ? "correctSurface" : "experiment");
  };
  return (
    <RadioGroup axis="vertical" accessibilityLabel={props.prompt} style={{ gap: pilot() ? t.space[8] : t.space[4] }}>
      {props.options.map((label, i) => {
        const tap = pressing(() => (pilot() && !graded() ? raise().travel : 0));
        const up = rejoice(() => pilot() && !props.silent && graded() && right(i) && selected(i), t.space[4]);
        const no = refuse(() => pilot() && !props.silent && graded() && !right(i) && selected(i));
        return (
        <Radio
          {...tap.on}
          ref={(node) => {
            nodes[i] = node;
            props.optionRef?.(i, node);
            if (i === 0) props.first?.(node);
          }}
          testID={props.id + "-" + i}
          accessibilityLabel={
            joined(label, marked(i) && (right(i) ? caption(i) : tr("lesson.look.yours")))
          }
          checked={selected(i)}
          disabled={graded()}
          onChange={(e) => {
            if (e.checked && !graded()) {
              const redirect = props.focusSelection && inputModality() === "pointer";
              if (redirect)
                nodes.forEach((node, j) => {
                  if (j !== i) node.blur();
                });
              props.onSelect(i);
              if (inputModality() === "keyboard" && !graded()) {
                requestAnimationFrame(() =>
                  requestAnimationFrame(async () => {
                    const node = nodes[i];
                    if (!node || !selected(i) || graded() || inputModality() !== "keyboard") return;
                    const box = await node.measure();
                    if (!box || !selected(i) || graded() || inputModality() !== "keyboard") return;
                    if (
                      box.bounds.size.height >
                      windowSize().height - t.component.toolbar.height - t.hit.touch * 2
                    ) {
                      node.focus();
                      node.reveal({ vertical: "start", animated: false });
                    }
                  }),
                );
              }
              if (redirect)
                requestAnimationFrame(() => {
                  if (selected(i) && !graded() && inputModality() === "pointer") nodes[i]?.focus();
                });
            }
          }}
          class="flex-row items-center"
          style={{
            minHeight: t.component.option.height,
            paddingHorizontal: t.space[12],
            paddingTop: t.space[8],
            paddingBottom: t.space[8] + (pilot() ? raise().edge : 0),
            transform: [{ translateY: tap.sink }, { translateY: up }, { translateX: no }],
            gap: t.space[12],
            borderRadius: t.component.option.corner,
            borderCurve: "continuous",
            backgroundColor: fill(i),
            boxShadow: under(i, tap.down()),
            transitionProperty: pilot() ? "background-color, box-shadow" : "background-color",
            transitionDuration:
              graded() ? (pilot() && right(i) && !props.silent ? teach() : 0) : tap.down() ? press(true) : props.value === null ? 0 : respond(),
          }}
          hoverStyle={{
            backgroundColor: pilot()
              ? graded()
                ? fill(i)
                : over("tile", "hover")
              : selected(i)
                ? ink("selected")
                : ink("hover"),
          }}
          activeStyle={{ backgroundColor: pilot() ? (graded() ? fill(i) : over("tile", "pressed")) : ink("pressed") }}
          focusVisibleStyle={{ boxShadow: ring(under(i, false)) }}
        >
          <View
            class="items-center justify-center"
            style={{ width: t.component.icon.size, height: t.component.icon.size }}
          >
            <If when={marked(i)}>
              <Mark id={props.id + "-" + i} correct={right(i)} chosen={selected(i) && !props.silent} />
            </If>
            <If when={!marked(i) && !graded()}>
              <View
                class="items-center justify-center rounded-full w-full h-full"
                style={{
                  borderColor: ink(graded() ? "pressed" : selected(i) ? "action" : "outline"),
                  borderWidth: selected(i) ? t.component.focus.width : t.optical.step,
                }}
              >
                <View
                  testID={props.id + "-" + i + "-dot"}
                  class="rounded-full"
                  style={{
                    width: t.space[8],
                    height: t.space[8],
                    backgroundColor: ink("action"),
                    opacity: selected(i) ? 1 : 0,
                    transform: [{ scale: selected(i) ? 1 : 0 }],
                    transitionProperty: "transform, opacity",
                    transitionDuration: respond(),
                  }}
                />
              </View>
            </If>
          </View>
          <Text
            class="flex-1"
            style={{
              ...(pilot() ? tool.content : t.type.compact.body),
              color: ink(tone(i)),
              fontWeight: right(i) && !pilot() ? t.weight.medium : t.weight.regular,
            }}
          >
            {label}
          </Text>
          <If when={props.previewIndex === i}>
            <Text style={{ ...t.type.caption, color: ink("success") }}>{tr("lesson.look.answer")}</Text>
          </If>
          <If when={marked(i)}>
            <Text style={{ ...t.type.caption, color: ink(right(i) ? "success" : "secondary") }}>
              {caption(i)}
            </Text>
          </If>
        </Radio>
        );
      })}
    </RadioGroup>
  );
}
