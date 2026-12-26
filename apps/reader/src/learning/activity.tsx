import { copyRubric, isRubric } from "./rubric";
import { pressBoundary } from "./press-boundary";
import { reduced } from "../ui/design/theme";
import { type InputRef, type ViewRef, inputModality, signal, Text, View } from "nsh";
import { Action } from "../ui/design/button";
import { ChoiceList } from "../ui/design/choice";
import { Label } from "../ui/design/library";
import { HelpNotice } from "./help-notice";
import { Body, Note } from "../ui/design/type";
import { ink, ring, t } from "../ui/design/theme";
import type { Question, Composite } from "./content";
import type { ActivityState, Session } from "./state";
import { inlineExposure, sharedHelp, record as logAnswer, type Evidence } from "./drill-state";
import { compared, reviewLabel, freezeQuestion, ready, checkpoint, type Work } from "./behavior";
import { ResponseEditor, addsExplanation } from "./response";

// A feedback layout can move the next activity under a second release.
// Scope the guard to this reader session, including adjacent activities.
const lastAction = new WeakMap<Session, number>();
export function justSubmitted(s: Session) {
  return Date.now() - (lastAction.get(s) ?? -Infinity) < 3 * t.motion.normal;
}
const fresh = (): ActivityState => ({
  id: crypto.randomUUID(),
  choice: null,
  hint: false,
  peek: false,
  checked: false,
});

// An explicit inline assessment is scoped to this one question. Displaying an
// explanation, asking for a hint or selecting an option is never a submission.
export function Activity(props: {
  s: Session;
  question: Question;
  record: boolean;
  focusChanged?: (on: boolean) => void;
  firstInput?: (node: InputRef) => void;
  restartCapture?: (id: string) => void;
}) {
  const { s, question: q, record } = props;
  const id = "activity-" + q.id;
  let card: ViewRef | undefined;
  let endReview: ViewRef | undefined;
  const longReview = () => q.parts?.[0]?.kind === "reveal" && q.parts[0].reference.length > 160;
  const reset = (captured?: Question): ActivityState => ({
    ...fresh(),
    seenAnswer: undefined,
    outsideHint: undefined,
    work: undefined,
    frozen: q.generator ? freezeQuestion(q) : captured,
  });
  const start = reset();
  const restored = s.progress().activities?.[q.id];
  const current = () => s.progress().activities?.[q.id] ?? start;
  const save = (change: Partial<ActivityState>, event?: Evidence) => {
    const activities = { ...s.progress().activities, [q.id]: { ...current(), ...change } };
    s.update({}, { activities, ...(event ? s.practiceTrail([event]) : {}) }, event);
  };
  const item = () => current().frozen ?? q;
  const done = () => current().checked || current().peek;
  const disabled = () => (q.parts ? !ready(item() as Composite, current().work) : current().choice === null);
  const label = reviewLabel(q.parts?.[0]);
  const consulted = () => compared(q.parts?.[0], current().work?.values[0]);
  const immediate = q.timing === "immediate";
  const more = () =>
    q.parts && q.timing === "checkpoint" && (current().work?.locks.length ?? 0) + 1 < q.parts.length;
  const parts = new Map<number, ViewRef>();
  let again: ViewRef | undefined;
  let first: ViewRef | undefined;
  let entry: InputRef | undefined;
  let check: ViewRef | undefined;
  function retain(kind: "check" | "again") {
    if (inputModality() !== "keyboard") return;
    requestAnimationFrame(() => {
      const ref = kind === "again" ? again : (first ?? check);
      if (inputModality() === "keyboard") {
        ref?.focus();
        ref?.reveal({ vertical: "nearest", animated: false });
      }
    });
  }
  const repeated = () => justSubmitted(s);
  let confirmedAt: number | undefined;
  const guard = pressBoundary();
  const composing = signal(false);
  const editingSequence = signal(false);
  const hiddenHint = signal("");
  let hintBody: ViewRef | undefined;
  const hintVisible = () => current().hint && hiddenHint() !== current().id;
  function toggleHint() {
    if (hintVisible()) {
      hiddenHint.set(current().id);
      return;
    }
    hiddenHint.set("");
    if (!current().hint) save({ hint: true });
    const keyboard = inputModality() === "keyboard";
    requestAnimationFrame(() => {
      if (!hintVisible() || done()) return;
      if (keyboard) hintBody?.focus();
      hintBody?.reveal({ vertical: "nearest", animated: false });
    });
  }
  function beginAgain(revise: boolean) {
    if (!done() || (revise && !current().checked)) return;
    if (
      confirmedAt !== undefined &&
      inputModality() === "keyboard" &&
      Date.now() - confirmedAt < t.motion.normal * 2
    )
      return;
    if (immediate && repeated()) return;
    if (immediate) lastAction.set(s, Date.now());
    first = undefined;
    entry = undefined;
    const attempt = reset(q.capture ? current().frozen : undefined);
    if (revise) {
      attempt.work = copyRubric(item(), current().work);
      if (!attempt.work) return;
      attempt.hint = current().hint;
      attempt.outsideHint = current().outsideHint;
      if (record) attempt.seenAnswer = true;
    }
    save(attempt);
    if (props.restartCapture) return props.restartCapture(attempt.id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (done() || current().id !== attempt.id) return;
        if (entry && (revise || !isRubric(q))) {
          entry.focus();
          if (revise) entry.reveal({ vertical: "center", animated: !reduced() });
          else parts.get(0)?.reveal({ vertical: "nearest", animated: false });
        } else {
          card?.reveal({ vertical: "start", animated: false });
          retain("check");
        }
      }),
    );
  }
  function showReference() {
    const attempt = current().id;
    save({ peek: true });
    const keyboard = inputModality() === "keyboard";
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (current().id !== attempt || !current().peek) return;
        const beginning = parts.get(0) ?? card;
        if (keyboard && parts.has(0)) beginning?.focus();
        beginning?.reveal({ vertical: "start", animated: !reduced() });
      }),
    );
  }
  function submit(work?: Work) {
    if (editingSequence() || composing() || (immediate && repeated())) return;
    const a = work ? { ...current(), work } : current();
    const it = item();
    if (done() || (it.parts ? !ready(it, a.work) : a.choice === null)) return;
    const next = it.parts && checkpoint(it, a.work);
    if (next) {
      save({ work: next });
      return;
    }
    confirmedAt = Date.now();
    lastAction.set(s, confirmedAt);
    // Old open drafts may have revealed this instance before the inline
    // question was first edited. Combine live help with the persisted flags.
    const help = record
      ? inlineExposure(
          it,
          sharedHelp(
            { book: s.book().id, version: s.book().version },
            s.progress().drafts.map((entry) => entry.drill),
          ),
        )
      : {};
    save(
      { checked: true, work: a.work, ...help },
      record
        ? logAnswer(it, a, {
            session: a.id,
            index: 0,
            plan: "activity:" + q.id,
            mode: "assessment",
            at: Date.now(),
            hint: a.hint || !!a.outsideHint || !!help.outsideHint,
            ...(a.seenAnswer || help.seenAnswer ? { seenAnswer: true } : {}),
            book: s.book().id,
            version: s.book().version,
          })
        : undefined,
    );
    if (!it.parts) retain("again");
    if (it.parts && (!immediate || inputModality() === "keyboard")) {
      const index = it.timing === "checkpoint" ? it.parts.length - 1 : 0;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (current().id !== a.id || !current().checked) return;
          if (it.parts?.[index]?.kind === "reveal") {
            if (longReview() && endReview) {
              endReview.focus();
              endReview.reveal({ vertical: "start", animated: false });
              return;
            }
            card?.reveal({ vertical: "start", animated: false });
            return;
          }
          const part = parts.get(index);
          if (inputModality() === "keyboard") part?.focus();
          part?.reveal({ vertical: "start", animated: it.parts?.[index]?.kind !== "mark" && !reduced() });
        }),
      );
    }
  }
  return (
    <View
      testID={id}
      onTouchStartCapture={guard.start}
      onFocusIn={() => {
        if (immediate) props.focusChanged?.(true);
      }}
      onFocusOut={() => props.focusChanged?.(false)}
      ref={(ref) => {
        card = ref;
      }}
      style={{ gap: t.gap.action, marginTop: t.space[8] }}
      onLayout={() => {
        // Freeze the displayed problem before any answer, including if
        // the reader leaves the lecture without touching this exercise.
        if (q.generator && !s.progress().activities?.[q.id] && !s.error()) save(start);
      }}
    >
      <View style={{ gap: t.gap.inline }}>
        <Label>
          {label
            ? record
              ? current().checked
                ? "已记录，不作客观评分"
                : "随文练习，提交后单独记录"
              : "随文练习，不计入掌握度"
            : record
              ? current().seenAnswer || current().outsideHint
                ? "随文测评，" +
                  (current().seenAnswer ? "已看过答案" : "已用过提示") +
                  (current().checked ? "，已记录" : "，不算独立作答")
                : current().checked
                  ? "随文测评，已记录"
                  : immediate
                    ? "随文测评，选中即计入掌握度"
                    : "随文测评，提交后计入掌握度"
              : "先想一想，不计入掌握度"}
        </Label>
        <If when={!done() ? s.exposureNote(item()) : undefined}>
          {(note) => <HelpNotice text={note()} full={() => s.exposureNote(item(), undefined, true)} />}
        </If>
        <Body>{item().prompt}</Body>
        <If when={immediate && !record && !done()}>
          <Note>选择后立即核对</Note>
        </If>
      </View>
      <If
        when={q.parts}
        else={
          <ChoiceList
            focusSelection
            id={id + "-option"}
            first={(node) => {
              first = node;
            }}
            prompt={q.prompt}
            options={q.options!}
            value={current().choice}
            onSelect={(i) => {
              if (!done()) save({ choice: i });
            }}
            silent={!!restored?.checked && restored.id === current().id}
            correctIndex={current().checked ? q.correct : undefined}
            previewIndex={current().peek ? q.correct : undefined}
          />
        }
      >
        <Each of={[current().id]}>
          {() => (
            <ResponseEditor
              editSequence={editingSequence.set}
              composition={(value) => composing.set(value)}
              id={id}
              first={(node) => {
                first = node;
              }}
              register={(index, node) => parts.set(index, node)}
              input={(i, node) => {
                if (!i) {
                  entry = node;
                  props.firstInput?.(node);
                }
              }}
              question={item() as Composite}
              work={current().work}
              checked={current().checked}
              preview={current().peek}
              readOnlyPreview={current().peek}
              silent={!!restored?.checked && restored.id === current().id}
              change={(work) => {
                if (!done()) {
                  if (immediate) submit(work);
                  else save({ work });
                }
              }}
            />
          )}
        </Each>
      </If>
      <If when={hintVisible() && !done() && !consulted()}>
        <View
          focusable
          ref={(n) => {
            hintBody = n;
          }}
          focusVisibleStyle={{ boxShadow: ring() }}
          accessibilityLiveRegion="polite"
        >
          <Note>{q.hint}</Note>
        </View>
      </If>
      <If
        when={!done()}
        else={
          <View
            ref={(node) => {
              endReview = node;
            }}
            focusable={longReview()}
            style={{ gap: t.gap.inline }}
          >
            <If when={longReview()}>
              <Label>{record ? "已记录，不作客观评分" : "已完成对照，不计入掌握度"}</Label>
            </If>
            <If when={!q.parts}>
              <Text role="header" style={{ ...t.type.navSelected, color: ink("title") }}>
                {current().peek ? "参考答案" : current().choice === q.correct ? "答对了" : "再看这一步"}
              </Text>
              <If when={current().checked}>
                <Body>{q.feedback![current().choice ?? 0]}</Body>
              </If>
            </If>
            <If when={addsExplanation(q)}>
              <Body>{q.explanation}</Body>
            </If>
            <If when={isRubric(q)}>
              <Note>
                {record ? "原稿已保留。再次保存会新增一份核对记录。" : "随文试写只保留当前稿和勾选。"}
              </Note>
            </If>
            <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
              <If when={isRubric(q) && current().checked}>
                <Action
                  id={id + "-revise"}
                  variant="secondary"
                  label="基于此稿修订"
                  blocked={guard.blocked}
                  onPress={() => beginAgain(true)}
                />
              </If>
              <Action
                blocked={guard.blocked}
                id={id + "-again"}
                buttonRef={(ref) => {
                  again = ref;
                }}
                label={
                  isRubric(q)
                    ? "从空白重做"
                    : q.capture
                      ? "重做原题"
                      : record && !label
                        ? "再次测评"
                        : "再试一次"
                }
                icon="reset"
                onPress={() => beginAgain(false)}
              />
            </View>
          </View>
        }
      >
        <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
          <If when={!immediate}>
            <Action
              blocked={guard.blocked}
              id={id + "-submit"}
              buttonRef={(ref) => {
                check = ref;
              }}
              label={
                editingSequence()
                  ? "请先完成编辑"
                  : composing()
                    ? "请先确认输入"
                    : (label ?? (more() ? "检查这一步" : record ? "提交测评" : "检查答案"))
              }
              variant="primary"
              disabled={editingSequence() || composing() || disabled()}
              onPress={() => submit()}
            />
          </If>
          <If when={!consulted()}>
            <Action
              blocked={guard.blocked}
              id={id + "-hint"}
              label={hintVisible() ? "收起提示" : record && !current().hint ? "提示（会记录）" : "提示"}
              expanded={hintVisible()}
              onPress={toggleHint}
            />
          </If>
          <If when={!record && !label}>
            <Action blocked={guard.blocked} id={id + "-show"} label="查看解析" onPress={showReference} />
          </If>
        </View>
      </If>
    </View>
  );
}
