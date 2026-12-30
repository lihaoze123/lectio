import { Text, View, colorScheme, signal, type JSX } from "nsh";
import { felt } from "../../src/ui/design/feel";
import { afterwards } from "../../src/ui/design/motion";
import { Icon } from "../../src/ui/icons";
import { Action } from "../../src/ui/design/button";
import type { Box } from "../../src/ui/design/piece";
import { Heading, sentence } from "../../src/ui/design/type";
import { ink, stageCorner, stageInset, t, tool } from "../../src/ui/design/theme";
import { Stage } from "../stage";
import { tr } from "../../src/ui/words";

export type Pigment = (typeof t.fifo.pages)[keyof typeof t.fifo.pages];
export const pigments: readonly Pigment[] = Object.values(t.fifo.pages);
export const pigmentInk = (p: Pigment) => (colorScheme() === "dark" ? p.darkInk : p.ink);
export const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const inside = (b: Box, x: number, y: number) =>
  x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

export function useTask() {
  const checked = signal(false);
  return { checked };
}

type TrayProps = {
  id: string;
  // Left out where the page itself asks.
  task?: string;
  // Left out where nothing is checked: then there is no last row either.
  status?: string;
  ready?: boolean;
  checked?: boolean;
  passed?: boolean;
  onCheck?: () => void;
  onRetry?: () => void;
  // Work without a right answer names its own two actions.
  labels?: readonly [string, string];
  // Turning a page is not a check, so it carries no tick.
  icons?: readonly ["check" | "next" | "reset", "check" | "next" | "reset"];
  // Only what the reader has moved can be put back.
  onClear?: () => void;
  dirty?: boolean;
  children: (width: () => number, inset: () => number) => JSX.Element;
};
// The board every primitive is laid on: one sentence of task, the thing to
// handle, and one place for the result and the action.
export function Bench(props: TrayProps & { title: string; task: string }) {
  felt({ checked: () => !!props.checked, passed: () => props.passed });
  return (
    <View style={{ gap: t.gap.block }}>
      <Heading title={props.title} label="交互原语" id="primitive-title" />
      <Tray {...props} />
    </View>
  );
}
export function Tray(props: TrayProps) {
  const width = signal(0);
  const inset = () => stageInset(width());
  const inner = () => Math.max(0, width() - 2 * inset());
  const why = afterwards(() => !!props.checked && props.passed === false);
  return (
      <Stage>
        <View
          testID={props.id}
          selectable={false}
          onLayout={(e) => width.set(e.bounds.size.width)}
          style={{
            gap: t.gap.paragraph,
            padding: inset(),
            borderRadius: stageCorner(width()),
            borderCurve: "continuous",
            backgroundColor: ink("experiment"),
          }}
        >
          <If when={props.task !== undefined}>
            <Text
              testID={props.id + "-task"}
              style={{ ...tool.prompt, color: ink("title") }}
            >
              {sentence(props.task ?? "")}
            </Text>
          </If>
          <If when={inner() > 0}>{props.children(inner, inset)}</If>
          <If when={props.status !== undefined}>
          <View
            class="flex-row items-center justify-between"
            style={{ gap: t.gap.inline, minHeight: t.component.primary.height }}
          >
            <Text
              testID={props.id + "-status"}
              accessibilityLiveRegion="polite"
              style={{
                ...t.type.nav,
                flexShrink: 1,
                opacity: why,
                color: ink(props.checked ? (props.passed ? "success" : "title") : "secondary"),
              }}
            >
              {props.status}
            </Text>
            <View class="flex-row items-center" style={{ gap: t.gap.label }}>
              <If when={props.dirty && !props.checked && !!props.onClear}>
                <Action
                  id={props.id + "-clear"}
                  label={tr("lesson.clear")}
                  icon="reset"
                  iconOnly
                  onPress={() => props.onClear?.()}
                />
              </If>
              <If when={!!props.onCheck}>
                <Action
                  id={props.id + "-check"}
                  swapLabel
                  among={props.labels ?? [tr("lesson.check"), tr("lesson.retry")]}
                  size="large"
                  variant={props.checked ? "quiet" : "primary"}
                  icon={(props.icons ?? ["check", "reset"])[props.checked ? 1 : 0]}
                  label={(props.labels ?? [tr("lesson.check"), tr("lesson.retry")])[props.checked ? 1 : 0]}
                  disabled={!props.ready && !props.checked}
                  onPress={() => (props.checked ? props.onRetry?.() : props.onCheck?.())}
                />
              </If>
            </View>
          </View>
          </If>
        </View>
      </Stage>
  );
}

// Glyph kept beside the static text of a wrong answer, never color alone.
export function Correction(props: { children: string }) {
  return (
    <View class="flex-row items-center" style={{ gap: t.gap.label }}>
      <Icon name="next" size={t.component.icon.inline} ink="muted-foreground" />
      <Text style={{ ...t.type.nav, color: ink("body"), flexShrink: 1 }}>{props.children}</Text>
    </View>
  );
}
