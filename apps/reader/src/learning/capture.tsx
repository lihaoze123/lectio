import { inputModality, type InputRef, signal, View, type ViewRef } from "nsh";
import { Action } from "../ui/design/button";
import { Label } from "../ui/design/library";
import { t } from "../ui/design/theme";
import { Body, Note } from "../ui/design/type";
import { Activity, justSubmitted } from "./activity";
import { pressBoundary } from "./press-boundary";
import { captureQuestion } from "./bindings";
import type { Composite } from "./content";
import type { Session } from "./state";
import type { TraceModel } from "./trace-state";

// Explicit entry, never on layout. The author specifies the stopping point;
// the learner controls the capacity. An already started attempt owns its copy.
export function CapturedActivity(props: {
  s: Session;
  question: Composite;
  record: boolean;
  model: TraceModel;
  group: number;
}) {
  const { s, question: q, model, group, record } = props;
  const guard = pressBoundary();
  const spec = q.capture!;
  const id = "activity-" + q.id;
  const current = () => s.progress().activities?.[q.id];
  const frozen = () => current()?.frozen?.captured;
  const done = () => current()?.checked || current()?.peek;
  const changed = () => model.capacity() !== frozen()?.frames;
  const position = () => s.state().interactive && model.step() !== spec.at;
  const step = "第 " + spec.at + " 步";
  const source = "第 " + group + " 组";
  const condition = (frames: number) => source + "，" + step + "，" + frames + " 个页框";
  const unavailable = signal(false);
  let launch: ViewRef | undefined;
  let entry: InputRef | undefined;
  const untouched = () => {
    const a = current();
    return (
      !!a?.frozen &&
      !a.checked &&
      !a.peek &&
      !a.hint &&
      a.choice === null &&
      !a.work?.locks.length &&
      !a.work?.values.some((v) => v !== null && v !== "")
    );
  };
  function release() {
    if (!untouched() || s.error()) return;
    const activities = { ...s.progress().activities };
    delete activities[q.id];
    const keyboard = inputModality() === "keyboard";
    s.update({}, { activities });
    requestAnimationFrame(() => {
      if (current()) return;
      if (keyboard) launch?.focus();
      card?.reveal({ vertical: "nearest", animated: false });
    });
  }
  let card: ViewRef | undefined;

  let repositioned: string | undefined;
  function begin() {
    // The new seek action can appear where Submit was on pointer release.
    // Do not consume another click in that burst, or throttle the trace itself.
    if (done() && repositioned !== current()?.id && guard.blocked() && justSubmitted(s)) return;
    if (model.scrubbing() || s.error() || (frozen() && (!done() || !changed()))) return;
    if (position()) {
      repositioned = current()?.id;
      model.seek(spec.at);
      return;
    }
    const question = captureQuestion(s.book(), q, model.capacity());
    unavailable.set(!question);
    if (!question) return;
    const activity = {
      id: crypto.randomUUID(),
      choice: null,
      checked: false,
      hint: false,
      peek: false,
      frozen: question,
    };
    s.update({}, { activities: { ...s.progress().activities, [q.id]: activity } });
    orient(activity.id);
  }

  function orient(attempt: string) {
    const keyboard = inputModality() === "keyboard";
    requestAnimationFrame(() => {
      if (current()?.id !== attempt) return;
      if (keyboard) entry?.focus();
      // Focus can scroll a newly mounted field into view on Linux. Rejoin
      // its conditions after that native scroll, keeping the caret visible.
      requestAnimationFrame(() => {
        if (current()?.id !== attempt || done()) return;
        card?.reveal({ vertical: "start", animated: false });
        if (keyboard) entry?.reveal({ vertical: "nearest", animated: false });
      });
    });
  }

  function Start() {
    return (
      <View style={{ gap: t.gap.inline }}>
        <View accessibilityLiveRegion="polite">
          <Note>
            {unavailable()
              ? "当前条件无法出题。请重新打开教材检查推演。"
              : position()
                ? source + "在第 " + model.step() + " 步。先将推演移到" + step + "。"
                : "将固定" +
                  condition(model.capacity()) +
                  (!s.state().interactive
                    ? "。开始后会显示当时的队列。"
                    : model.comparing()
                      ? "。要更改页框数，请先收起对比。"
                      : "。作答期间可以继续推演。")}
          </Note>
        </View>
        <View class="self-start">
          <Action
            id={id + "-start"}
            buttonRef={(node) => {
              launch = node;
            }}
            variant={frozen() ? "secondary" : "primary"}
            disabled={model.scrubbing() || !!s.error()}
            swapLabel
            label={
              position()
                ? "定位到" + step
                : frozen()
                  ? "用 " + model.capacity() + " 个页框再答"
                  : record
                    ? "固定条件，开始测评"
                    : "固定条件，开始作答"
            }
            onPress={begin}
          />
        </View>
      </View>
    );
  }
  return (
    <View
      testID={id + "-capture"}
      onTouchStartCapture={guard.start}
      ref={(node) => (card = node)}
      style={{ gap: t.gap.intro }}
    >
      <If
        when={frozen()}
        else={
          <View style={{ gap: t.gap.inline }}>
            <Label>{record ? "随文测评，提交后计入掌握度" : "先想一想，不计入掌握度"}</Label>
            <Body>{q.prompt}</Body>
            <Start />
          </View>
        }
      >
        {(snapshot) => (
          <View style={{ gap: t.gap.inline }}>
            <View testID={id + "-condition"} style={{ gap: t.gap.label }}>
              <Label>{"已固定" + condition(snapshot().frames)}</Label>
              <Body>
                {"队首到队尾　" + snapshot().queue.join("、") + "。下一步读第 " + snapshot().next + " 页。"}
              </Body>
              <If when={!done() && (changed() || position())}>
                <Note>推演已变化，本题仍按上面的队列核对。</Note>
              </If>
            </View>
            <Activity
              s={s}
              question={q}
              record={record}
              restartCapture={orient}
              firstInput={(node) => (entry = node)}
            />
            <If when={untouched()}>
              <View class="self-start">
                <Action
                  id={id + "-release"}
                  label="取消本次，重选条件"
                  disabled={!!s.error()}
                  onPress={release}
                />
              </View>
            </If>
            <If when={done()}>
              <View testID={id + "-replay"} style={{ gap: t.gap.inline }}>
                <Note>
                  {"按原条件走一步，换出第 " +
                    snapshot().queue[0] +
                    " 页。新队列为 " +
                    [...snapshot().queue.slice(1), snapshot().next].join("、") +
                    "。"}
                </Note>
                <If
                  when={changed()}
                  else={
                    <If when={s.state().interactive}>
                      <Note>也可以在推演中换一个页框数，再按新条件作答。</Note>
                    </If>
                  }
                >
                  <Start />
                </If>
              </View>
            </If>
          </View>
        )}
      </If>
    </View>
  );
}
