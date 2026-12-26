import { pressBoundary } from "./press-boundary";
import { MaterialInput, MaterialReview, orderedFocus } from "./composition";
import { TrialInput } from "./preview-input";
import { FullText, Option, RelationEditor, RelationFeedback, taskPrompt } from "./relations";
import {
  type InputRef,
  type ViewRef,
  inputModality,
  windowSize,
  effect,
  keyboardFrame,
  Keyboard,
  signal,
  Text,
  View,
} from "nsh";
import { Input } from "nsh/base";
import { LongEntry } from "./long-entry";
import { Action } from "../ui/design/button";
import { Mark, ChoiceList } from "../ui/design/choice";
import { Label, motion, Selector } from "../ui/design/library";
import { Body, Note } from "../ui/design/type";
import { reduced, ink, ring, t, type } from "../ui/design/theme";
import type { Composite, Question } from "./content";
import {
  choiceNames,
  textDifference,
  hasInk,
  gradePart,
  replyLimit,
  tooLong,
  faults,
  numericContext,
  numericConversion,
  sequenceDifference,
  numericIssue,
  respond,
  validReply,
  display,
  type Part,
  type Work,
  type Reply,
  ratings,
  type RevealState,
  type Reflection,
} from "./behavior";

type Props = {
  editSequence?: (active: boolean) => void;
  composition?: (ongoing: boolean) => void;
  id: string;
  question: Composite;
  work?: Work;
  change: (work: Work) => void;
  checked?: boolean;
  exam?: boolean;
  preview?: boolean;
  readOnlyPreview?: boolean;
  silent?: boolean;
  follow?: boolean;
  first?: (node: ViewRef) => void;
  input?: (i: number, ref: InputRef) => void;
  register?: (i: number, ref: ViewRef) => void;
  partFocus?: (index: number, active: boolean) => void;
  control?: (i: number, ref: ViewRef) => void;
};
type Entry = {
  editSequence?: (active: boolean) => void;
  composition?: (ongoing: boolean) => void;
  control?: (ref: ViewRef) => void;
  input?: (ref: InputRef) => void;
  start?: boolean;
  docked?: boolean;
  immediate?: boolean;
  first?: (node: ViewRef) => void;
  id: string;
  part: Part;
  value: Reply;
  set: (value: Reply) => void;
};

function EntryField(props: {
  composition?: (ongoing: boolean) => void;
  input?: (ref: InputRef) => void;
  id: string;
  label: string;
  value: string;
  set: (v: string) => void;
  paragraph?: boolean;
  placeholder?: string;
  identifier?: boolean;
  decimal?: boolean;
  start?: boolean;
  unit?: string;
}) {
  const preview = TrialInput();
  const Field = props.identifier ? Input : LongEntry;
  const active = signal(false);
  let field: ViewRef | undefined;
  let edit: InputRef | undefined;
  let selection = { start: 0, end: 0 };
  function track() {
    if (preview && active())
      preview.current = { field: props.id, text: props.value, start: selection.start, end: selection.end };
  }
  const available = signal<number | undefined>(undefined);
  const capacity = replyLimit * 2;
  function paste(text: string) {
    if (!text) return;
    const value = props.value;
    const start = Math.min(selection.start, selection.end);
    const end = Math.max(selection.start, selection.end);
    const remaining = capacity - Array.from(value.slice(0, start) + value.slice(end)).length;
    // Never split an oversized paste or replace the selected text with
    // a prefix. Native selection offsets are UTF-16, limits count scalars.
    if (text.length > remaining * 2 || Array.from(text).length > remaining) {
      available.set(remaining);
      return;
    }
    available.set(undefined);
    edit?.insertText(text);
  }
  function followField() {
    if (!active()) return;
    requestAnimationFrame(() => {
      if (active()) field?.reveal({ vertical: "nearest", animated: false });
    });
  }
  // Allow reading elsewhere while editing. Rejoin the caret only after
  // another edit, focus change or resize, never on an ordinary scroll.
  effect(() => {
    if (!active()) return;
    windowSize();
    keyboardFrame();
    followField();
  });
  const separate = () => !!props.unit && (props.unit.length > 6 || props.unit.includes("\n"));
  return (
    <View style={{ gap: t.gap.label }}>
      <View
        ref={(node) => {
          field = node;
        }}
        class="flex-row items-center"
        style={{
          ...motion(),
          backgroundColor: ink("experiment"),
          boxShadow: active() ? ring() : undefined,
          paddingHorizontal: t.space[12],
          gap: t.gap.inline,
        }}
      >
        <Field
          ref={(node) => {
            edit = node;
            props.input?.(node);
            const prior = preview?.restore;
            if (preview && prior && prior.field === props.id && prior.text === props.value) {
              preview.restore = undefined;
              requestAnimationFrame(() => {
                if (preview.current || props.value !== prior.text) return;
                node.focus();
                node.setSelection(prior.start, prior.end);
                node.reveal({ vertical: "nearest", animated: false });
              });
            }
          }}
          class="flex-1"
          testID={props.id}
          value={props.value}
          autoFocus={props.start}
          placeholder={props.placeholder ?? (props.paragraph ? "写下你的思路" : "输入答案")}
          accessibilityLabel={props.label}
          multiline={props.paragraph}
          submitBehavior={props.paragraph ? "newline" : "submit"}
          keyboardType={props.decimal ? "numbers-and-punctuation" : "default"}
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={capacity}
          pasteBehavior="report"
          pasteMaxSize={0}
          onSelectionChange={(e) => {
            selection = e;
            track();
          }}
          onPaste={(e) => paste(e.text)}
          onChange={(e) => {
            available.set(undefined);
            props.set(e.value);
            track();
            followField();
          }}
          onFocus={() => {
            active.set(true);
            track();
          }}
          onCompositionChange={(e) => props.composition?.(e.composing)}
          onBlur={() => {
            active.set(false);
            if (preview?.current?.field === props.id) preview.current = undefined;
            props.composition?.(false);
          }}
          style={{
            ...type().body,
            color: ink("title"),
            placeholderColor: ink("secondary"),
            caretColor: ink("action"),
            paddingVertical: t.space[8],
            minHeight: props.paragraph ? t.hit.touch * 2 : t.hit.touch,
          }}
        />
        <If when={!!props.unit && !separate()}>
          <Label>{props.unit}</Label>
        </If>
      </View>
      <If when={available() !== undefined}>
        <View accessibilityLiveRegion="polite" testID={props.id + "-paste"}>
          <Text style={{ ...t.type.control, color: ink("error") }}>
            {"未粘贴，草稿此处还能放 " + available() + " 个字符。请缩短后重试。"}
          </Text>
        </View>
      </If>
      <If when={tooLong(props.value)}>
        <View accessibilityLiveRegion="polite" testID={props.id + "-limit"}>
          <Text style={{ ...t.type.control, color: ink("error") }}>
            {"超出 " +
              (Array.from(props.value).length - replyLimit) +
              " 个字符，最多 " +
              replyLimit +
              " 个。请缩短后再提交。"}
          </Text>
        </View>
      </If>
      <If when={separate()}>
        <Label>{"单位　" + props.unit}</Label>
      </If>
    </View>
  );
}
function Recall(props: Entry & { p: Extract<Part, { kind: "recall" }> }) {
  const state = (): Reflection =>
    (props.value as Reflection | null) ?? { text: "", revealed: false, criteria: [] };
  const opened = state().revealed;
  function showComparison(node: ViewRef) {
    if (opened) return;
    const key = inputModality() === "keyboard";
    requestAnimationFrame(() => {
      if (key) node.focus();
      node.reveal({ vertical: "start", animated: false });
    });
  }
  function change(patch: Partial<Reflection>) {
    props.set({ ...state(), ...patch });
  }
  return (
    <View style={{ gap: t.gap.intro }}>
      <If
        when={state().revealed}
        else={
          <>
            <EntryField
              composition={props.composition}
              input={props.input}
              paragraph
              label={props.p.label}
              id={props.id + "-input"}
              value={state().text}
              set={(text) => change({ text })}
            />
            <If when={!props.docked}>
              <View class="self-start">
                <Action
                  variant="secondary"
                  id={props.id + "-reveal"}
                  label="对照参考答案"
                  disabled={tooLong(state().text) || (!props.p.criteria && !hasInk(state().text))}
                  onPress={() => {
                    Keyboard.dismiss();
                    change({ revealed: true });
                  }}
                />
              </View>
            </If>
          </>
        }
      >
        <View
          ref={showComparison}
          testID={props.id + "-comparison"}
          focusable
          focusVisibleStyle={{ boxShadow: ring() }}
          style={{ gap: t.gap.inline }}
        >
          <Label>参考答案</Label>
          <Body>{props.p.reference}</Body>
          <If when={state().text}>
            <AnswerText text={state().text} id={props.id} inline />
          </If>
        </View>
        <If when={!!props.p.criteria}>
          <Label>勾出你想到了的要点</Label>
          {props.p.criteria?.map((text, i) => (
            <Option
              text={text}
              id={props.id + "-criterion-" + i}
              active={state().criteria.includes(i)}
              select={() => change({ criteria: toggle(state().criteria, i), rating: undefined })}
            />
          ))}
          <Selector
            id={props.id + "-rating"}
            label="自我检查，不作独立答对"
            items={["还要复习", "想起一部分", "能独立说明"]}
            index={state().rating ?? -1}
            select={(i) => change({ rating: i as 0 | 1 | 2 })}
          />
        </If>
      </If>
    </View>
  );
}
function Example(props: Entry & { p: Extract<Part, { kind: "reveal" }> }) {
  const open = () => !!(props.value as RevealState | null)?.open;
  let example: ViewRef | undefined;
  function toggleExample() {
    const opening = !open();
    props.set({ open: opening });
    if (opening)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!open() || !example) return;
          if (props.docked) return example.reveal({ vertical: "start", animated: false });
          const node = example;
          void node.measure().then((box) => {
            if (!open() || !box || example !== node) return;
            const available = windowSize().height - t.component.toolbar.height - t.hit.touch;
            if (box.pagePosition.y + Math.min(box.bounds.size.height, t.hit.touch * 2) > available)
              node.reveal({
                vertical: box.bounds.size.height < available / 2 ? "nearest" : "start",
                animated: false,
              });
          });
        }),
      );
  }
  return (
    <View
      ref={(node) => {
        example = node;
      }}
      style={{ gap: t.gap.intro }}
    >
      <View class="self-start">
        <Action
          id={props.id + "-reveal"}
          label={open() ? "收起示例" : props.value ? "再看示例" : "打开示例"}
          variant="secondary"
          expanded={open()}
          onPress={toggleExample}
        />
      </View>
      <If when={open()}>
        <View selectable accessibilityLiveRegion="polite">
          <Body>{props.p.reference}</Body>
        </View>
      </If>
    </View>
  );
}
function Rubric(props: Entry & { p: Extract<Part, { kind: "rubric" }> }) {
  const state = (): Reflection =>
    (props.value as Reflection | null) ?? { text: "", criteria: [], revealed: false };
  const change = (patch: Partial<Reflection>) => props.set({ ...state(), ...patch });
  let field: InputRef | undefined;
  let first: ViewRef | undefined;
  const count = () => state().criteria.length;
  return (
    <View style={{ gap: t.gap.action }}>
      <View style={{ gap: t.gap.inline }}>
        <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.inline }}>
          <Text
            testID={props.id + "-count"}
            role="status"
            accessibilityLiveRegion="polite"
            style={{ ...t.type.control, color: ink("secondary") }}
          >
            {state().revealed
              ? "都未做到，共 " + props.p.criteria.length + " 项"
              : "已勾 " + count() + " / " + props.p.criteria.length + " 项"}
          </Text>
          <Action
            id={props.id + "-write"}
            label={state().text ? "编辑修订稿" : "写修订稿"}
            onPress={() => {
              field?.focus();
              // Let the input complete its native focus reveal before
              // centering the editor above the practice footer.
              requestAnimationFrame(() =>
                requestAnimationFrame(() => field?.reveal({ vertical: "center", animated: !reduced() })),
              );
            }}
          />
        </View>
        {props.p.criteria.map((text, i) => (
          <Option
            id={props.id + "-criterion-" + i}
            text={i + 1 + "　" + text}
            label={"要点 " + (i + 1) + "，" + text}
            buttonRef={(ref) => {
              if (i === 0) {
                first = ref;
                props.first?.(ref);
              }
            }}
            mark
            active={state().criteria.includes(i)}
            select={() => change({ criteria: toggle(state().criteria, i), revealed: false })}
          />
        ))}
      </View>
      <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.inline }}>
        <If when={state().revealed}>
          <Label>已标记为都未做到</Label>
        </If>
        <Action
          id={props.id + "-none"}
          label={state().revealed ? "取消标记" : count() ? "清空勾选并记为都未做到" : "记为都未做到"}
          accessibilityLabel={
            state().revealed ? "取消都未做到的标记" : count() ? "清空勾选并记为都未做到" : "记为都未做到"
          }
          onPress={() => change({ revealed: !state().revealed, criteria: [] })}
        />
      </View>
      <View style={{ gap: t.gap.label }}>
        <Label>修订稿（可选）</Label>
        <EntryField
          composition={props.composition}
          id={props.id + "-input"}
          input={(node) => {
            field = node;
            props.input?.(node);
          }}
          paragraph
          label="修订稿，可选"
          placeholder="在这里写下改稿"
          value={state().text}
          set={(text) => change({ text })}
        />
        <View class="self-start">
          <Action
            id={props.id + "-checklist"}
            label="回到核对清单"
            onPress={() => {
              Keyboard.dismiss();
              first?.focus();
              first?.reveal({ vertical: "center", animated: !reduced() });
            }}
          />
        </View>
      </View>
    </View>
  );
}
const toggle = (list: number[], i: number) => (list.includes(i) ? list.filter((v) => v !== i) : [...list, i]);
// A radio group commits on arrow navigation. Immediate questions require
// an explicit activation, so the options are individual actions.
function ImmediateOptions(props: {
  id: string;
  options: string[];
  first?: (node: ViewRef) => void;
  activate: (index: number) => void;
  compact: boolean;
}) {
  const buttons: ViewRef[] = [];
  let at = 0;
  function focus(index: number) {
    at = index;
    const node = buttons[at];
    node?.reveal({ vertical: "nearest", animated: false });
    // Wrapped immediate choices may begin fully outside the clip. Let
    // scrolling expose the target before asking it to take native focus.
    requestAnimationFrame(() => {
      if (at !== index || inputModality() !== "keyboard") return;
      node?.focus();
      requestAnimationFrame(() => {
        if (at === index && inputModality() === "keyboard") {
          node?.reveal({ vertical: "nearest", animated: false });
          node?.focus();
        }
      });
    });
  }
  return (
    <View
      captureKeys={["down", "up", "left", "right", "home", "end"]}
      onKeyDown={(e) => {
        const n = props.options.length;
        if (e.key === "End") focus(n - 1);
        else if (e.key === "Home") focus(0);
        else if (e.key === "ArrowDown" || e.key === "ArrowRight") focus((at + 1) % n);
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") focus((at + n - 1) % n);
      }}
      class={props.compact ? "flex-row flex-wrap" : ""}
      style={{ gap: t.space[8] }}
    >
      {props.options.map((text, i) => (
        <Option
          id={props.id + "-option-" + i}
          text={text}
          label={text + "，确认后立即核对"}
          buttonRef={(node) => {
            buttons[i] = node;
            if (!i) props.first?.(node);
          }}
          focused={() => {
            at = i;
            buttons[i]?.reveal({ vertical: "nearest", animated: false });
          }}
          compact={props.compact}
          active={false}
          select={() => {
            if (inputModality() !== "keyboard") return props.activate(i);
            // A hidden button may still own native keyboard focus. Reveal
            // it instead of committing a grade the reader cannot see.
            const node = buttons[i];
            void node?.measure().then((box) => {
              if (!box || node !== buttons[i]) return;
              const y = box.pagePosition.y;
              if (y + box.bounds.size.height <= t.component.toolbar.height || y >= windowSize().height)
                node.reveal({ vertical: "nearest", animated: false });
              else props.activate(i);
            });
          }}
        />
      ))}
    </View>
  );
}
function Editor(props: Entry) {
  const p = props.part,
    id = props.id;
  if ((p.kind === "mark" || p.kind === "select") && p.display) {
    const values = () => (Array.isArray(props.value) ? props.value : []);
    const blocked = signal(-1);
    const min = p.kind === "mark" ? 1 : p.min;
    const max = p.kind === "mark" ? p.segments.length : p.max;
    const hint = p.kind === "mark" ? "已标 " : "已选 ";
    const rule =
      p.kind === "mark"
        ? " 处，再点可取消"
        : max === 1
          ? " 项，单选"
          : " 项，需选 " + (min === max ? min : min + " 至 " + max) + " 项";
    return (
      <View style={{ gap: t.gap.inline }}>
        <If when={!props.immediate}>
          <View accessibilityLiveRegion="polite">
            <Note>{hint + values().length + rule}</Note>
          </View>
        </If>
        <MaterialInput
          id={id}
          material={p.display}
          task={p.label}
          labels={p.kind === "mark" ? p.segments : p.options}
          immediate={props.immediate}
          first={props.first}
          active={(i) => values().includes(i)}
          blocked={blocked()}
          limit={max}
          choose={(i) => {
            if (max === 1) return props.set([i]);
            const next = toggle(values(), i);
            if (next.length > max) return blocked.set(i);
            blocked.set(-1);
            props.set(next.length ? next : null);
          }}
        />
      </View>
    );
  }
  if (
    p.kind === "match" ||
    p.kind === "classify" ||
    p.kind === "place" ||
    p.kind === "mark" ||
    p.kind === "connect"
  )
    return <RelationEditor first={props.first} id={id} part={p} value={props.value} set={props.set} />;
  const values = () => (Array.isArray(props.value) ? props.value : []);
  const input = () => (typeof props.value === "string" ? props.value : "");
  if (p.kind === "self-assess")
    return (
      <ChoiceList
        id={id + "-rating"}
        focusSelection
        first={props.first}
        prompt={p.label}
        options={ratings(p)}
        value={props.value as number | null}
        onSelect={props.set}
      />
    );
  if (p.kind === "reveal") return <Example {...props} p={p} />;
  if (p.kind === "rubric") return <Rubric {...props} p={p} />;
  if (p.kind === "recall") return <Recall {...props} p={p} />;
  if (p.kind === "text" || p.kind === "number") {
    const base = p.kind === "number" ? (p.base ?? 10) : 10;
    return (
      <View style={{ gap: t.gap.inline }}>
        <If when={p.kind === "text" && p.accept.some((v) => v.toLowerCase() !== v.toUpperCase())}>
          <Note>
            {p.kind === "text" && p.foldCase
              ? "转成小写后核对，连续空白按一个空格处理"
              : "区分大小写，连续空白按一个空格处理"}
          </Note>
        </If>
        <If when={p.kind === "text" && input().length > 0 && !hasInk(input())}>
          <Note>只输入了空白或不可见字符，请补充答案。</Note>
        </If>
        <If when={p.kind === "number" && (base !== 10 || !!p.tolerance)}>
          <Note>
            {base + " 进制" + (p.kind === "number" && p.tolerance ? "，允许误差 ±" + p.tolerance : "")}
          </Note>
        </If>
        <EntryField
          composition={props.composition}
          id={id + "-input"}
          input={props.input}
          start={props.start}
          label={p.kind === "number" && p.unit ? p.label + "，单位" + p.unit : p.label}
          value={input()}
          set={props.set}
          identifier={
            p.kind === "number" ||
            (p.kind === "text" &&
              p.accept.every((v) => v.length <= 128 && /[0-9]/.test(v) && /^[A-Za-z0-9+._-]+$/.test(v)))
          }
          decimal={p.kind === "number" && base === 10}
          unit={p.kind === "number" && (p.unit?.length ?? 0) <= 6 ? p.unit : undefined}
        />
        <If when={p.kind === "number" && !!input().trim() && !tooLong(input()) && !validReply(p, input())}>
          <View
            accessibilityLiveRegion="polite"
            ref={(node) => requestAnimationFrame(() => node.reveal({ vertical: "nearest", animated: false }))}
          >
            <Note>{numericIssue(input(), base)}</Note>
          </View>
        </If>
        <If when={p.kind === "number" && (p.unit?.length ?? 0) > 6}>
          <Label>{p.kind === "number" ? "单位　" + p.unit : ""}</Label>
        </If>
      </View>
    );
  }
  if (p.kind === "adjust") {
    const direct = (p.max - p.min) / p.step > 10;
    let edit: InputRef | undefined;
    const text = signal(
      typeof props.value === "number" || typeof props.value === "string" ? String(props.value) : "",
    );
    const at = () => (typeof props.value === "number" ? props.value : p.min);
    const invalid = () => typeof props.value !== "number" && !!text();
    function set(n: number) {
      if (!validReply(p, n)) return;
      text.set(String(n));
      props.set(n);
      // After a step in a second row, never send typing to the previous row.
      if (inputModality() === "pointer" && direct) edit?.focus();
    }
    function typeNumber(input: string) {
      text.set(input);
      const value = input.trim().replace(/[０-９]/g, (x) => String(x.charCodeAt(0) - 0xff10));
      const n = Number(value);
      props.set(/^\d+$/.test(value) && validReply(p, n) ? n : input || null);
    }
    return (
      <View style={{ gap: t.gap.inline }}>
        <View style={{ maxWidth: t.hit.touch * 6, gap: t.gap.inline }}>
          <If when={direct}>
            <EntryField
              composition={props.composition}
              input={(node) => {
                edit = node;
                props.input?.(node);
              }}
              id={id + "-input"}
              decimal
              label={p.label}
              value={text()}
              set={typeNumber}
            />
          </If>
          <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
            <Action
              id={id + "-minus"}
              label="−"
              accessibilityLabel={at() <= p.min ? "已到下限 " + p.min : "减去 " + p.step}
              variant="secondary"
              retainAtLimit={!invalid()}
              disabled={invalid() || at() <= p.min}
              onPress={() => set(at() - p.step)}
            />
            <If when={!direct}>
              <View class="flex-1">
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    ...t.type.navSelected,
                    fontVariant: "tabular-nums",
                    textAlign: "center",
                    color: ink(typeof props.value === "number" ? "title" : "secondary"),
                  }}
                >
                  {typeof props.value === "number" ? at() : "未选"}
                </Text>
              </View>
            </If>
            <Action
              id={id + "-plus"}
              buttonRef={(node) => {
                if (!direct) props.control?.(node);
              }}
              label="＋"
              accessibilityLabel={at() >= p.max ? "已到上限 " + p.max : "加上 " + p.step}
              variant="secondary"
              retainAtLimit={!invalid()}
              disabled={invalid() || at() >= p.max}
              onPress={() => set(at() + p.step)}
            />
            <If when={direct}>
              <Action
                id={id + "-use"}
                label={"设为 " + p.min}
                variant="secondary"
                onPress={() => set(p.min)}
              />
            </If>
          </View>
        </View>
        <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.inline }}>
          <If when={!direct}>
            <Action id={id + "-use"} label={"设为 " + p.min} variant="secondary" onPress={() => set(p.min)} />
          </If>
          <View style={{ flexShrink: 1 }} accessibilityLiveRegion="polite">
            <If when={invalid()} else={<Note>{p.min + " 至 " + p.max + "，步长 " + p.step}</Note>}>
              <Text
                ref={(node) =>
                  requestAnimationFrame(() => node.reveal({ vertical: "nearest", animated: false }))
                }
                style={{ ...t.type.control, color: ink("error") }}
              >
                {"请输入 " + p.min + " 至 " + p.max + " 的整数，步长 " + p.step}
              </Text>
            </If>
          </View>
        </View>
      </View>
    );
  }
  if (props.immediate && p.kind === "select") {
    return (
      <ImmediateOptions
        id={id}
        options={choiceNames(p)}
        compact={p.presentation === "compact"}
        first={props.first}
        activate={(i) => props.set([i])}
      />
    );
  }
  if (p.kind === "select" && p.max === 1 && p.presentation !== "compact") {
    return (
      <ChoiceList
        focusSelection
        id={id + "-option"}
        prompt={p.label}
        options={choiceNames(p)}
        first={props.first}
        value={values()[0] ?? null}
        onSelect={(i) => props.set([i])}
      />
    );
  }
  if (p.kind === "select" || p.kind === "sequence") {
    const seq = p.kind === "sequence";
    const compact = seq || p.presentation === "compact";
    const options = seq ? p.sequence.map((n) => String(n)) : choiceNames(p);
    const min = seq ? 1 : p.min,
      max = seq ? options.length : p.max;
    const blocked = signal(-1);
    let notice: ViewRef | undefined;
    function choose(i: number) {
      if (max === 1) return props.set([i]);
      const next = toggle(values(), i);
      if (next.length > max) {
        blocked.set(i);
        requestAnimationFrame(() => notice?.reveal({ vertical: "nearest", animated: false }));
        return;
      }
      blocked.set(-1);
      props.set(next.length ? next : null);
    }
    return (
      <View style={{ gap: t.gap.inline }}>
        <If when={seq}>
          <Note>
            {p.kind === "sequence" ? p.frames + " 个空页框，按 FIFO 置换。选中每次缺页的位置。" : ""}
          </Note>
        </If>
        <If when={max !== 1}>
          <Note>
            {seq
              ? "已标记 " + values().length + " 处"
              : (min === max
                  ? "选 " + min + " 项"
                  : max === options.length
                    ? "可多选"
                    : "选 " + min + " 至 " + max + " 项") +
                "，已选 " +
                values().length}
          </Note>
        </If>
        <View class={compact ? "flex-row flex-wrap" : ""} style={{ gap: t.space[4] }}>
          {options.map((text, i) => (
            <View style={{ maxWidth: "100%", gap: t.space[4] }}>
              <Option
                compact={compact}
                buttonRef={i ? undefined : props.first}
                id={id + "-option-" + i}
                text={text}
                label={seq ? "第 " + (i + 1) + " 次访问，页 " + text : text}
                active={values().includes(i)}
                mark
                right={seq ? "第 " + (i + 1) + " 步" : undefined}
                select={() => choose(i)}
              />
              <If when={!compact && blocked() === i}>
                <View
                  ref={(node) => {
                    notice = node;
                  }}
                  accessibilityLiveRegion="polite"
                >
                  <Note>{"已选满 " + max + " 项，先取消一项再选"}</Note>
                </View>
              </If>
            </View>
          ))}
        </View>
        <If when={compact && blocked() >= 0}>
          <View
            ref={(node) => {
              notice = node;
            }}
            accessibilityLiveRegion="polite"
          >
            <Note>{"已选满 " + max + " 项，先取消一项再选"}</Note>
          </View>
        </If>
      </View>
    );
  }
  const options = choiceNames(p);
  const slots = orderedFocus(
    () => (paged ? 0 : values().length),
    false,
    () => (paged ? 0 : tools.clearance()),
  );
  const limit = p.kind === "assemble" ? 16 : options.length;
  const used = (i: number) => p.kind !== "assemble" && values().includes(i);
  // Selections are stored in teaching order. Swapping two occupied slots never
  // creates a hole, duplicates a slot or discards the rest of the response.
  const guard = pressBoundary();
  const paged = options.some((text) => text.length > 448 || text.split("\n", 26).length > 24);
  // A tall item cannot be centered clear of a sticky sibling on a
  // short keyboard viewport. Let the toolbar scroll with such items.
  const brief = options.every((value) => value.length <= 64 && value.split("\n", 4).length <= 3);
  const pinned = taskPrompt(brief);
  const clearance = () => (paged ? 0 : pinned.clearance());
  const candidates = orderedFocus(() => (paged ? 0 : options.length), false, clearance);
  const editing = signal(-1);
  effect(() => {
    if (editing() < 0) return;
    props.editSequence?.(true);
    return () => props.editSequence?.(false);
  });
  const tools = taskPrompt(brief);
  const inserting = signal(false);
  let anchor: ViewRef | undefined;
  let title: ViewRef | undefined;
  function prompt() {
    const key = inputModality() === "keyboard";
    requestAnimationFrame(() => {
      if (key) {
        title?.focus();
        anchor?.reveal({ vertical: "start", animated: false });
      } else title?.reveal({ vertical: "nearest", animated: false });
    });
  }
  function cancel() {
    editing.set(-1);
    inserting.set(false);
  }
  function stopEditing() {
    cancel();
    if (inputModality() === "keyboard") prompt();
  }
  function removeSlot() {
    const at = editing();
    stopEditing();
    remember(values().filter((_, i) => i !== at));
  }
  // Undo the most recent edit, including replacement or a swap. Restored
  // drafts start a fresh edit history and still support removing the last item.
  const history: number[][] = [];
  const canUndo = signal(false);
  const remember = (next: number[]) => {
    if (next.length === values().length && next.every((v, i) => v === values()[i])) return;
    history.push(values().slice());
    if (history.length > 64) history.shift();
    canUndo.set(true);
    props.set(next.length ? next : null);
  };
  function swap(slot: number) {
    const first = editing();
    if (first === -1) {
      editing.set(slot);
      return;
    }
    if (inserting()) {
      editing.set(slot);
      return;
    }
    cancel();
    if (first !== slot && first < values().length && slot < values().length) {
      const next = values().slice();
      [next[first], next[slot]] = [next[slot], next[first]];
      remember(next);
    }
  }
  function append(i: number) {
    if (used(i)) {
      if (inserting()) return;
      return swap(values().indexOf(i));
    }
    if (editing() >= 0) {
      const slot = editing();
      const insert = inserting();
      cancel();
      if (insert) {
        const next = values().slice();
        next.splice(slot, 0, i);
        return remember(next);
      }
      return remember(values().map((v, k) => (k === slot ? i : v)));
    }
    if (values().length < limit) remember([...values(), i]);
  }
  const direction = () => {
    const at = editing();
    if (p.kind === "order") {
      if (inserting()) return "选未排项插入第 " + (at + 1) + " 位";
      if (at >= 0)
        return (
          "第 " +
          (at + 1) +
          " 位" +
          (values().length === limit ? "　点另一项交换" : "　已排项交换，未排项替换")
        );
      return values().length === limit
        ? "已排好 " + limit + " 项"
        : "按顺序点选　" + values().length + " / " + limit;
    }
    if (at >= 0) {
      if (inserting()) return "选一项插入第 " + (at + 1) + " 位之前";
      return "修改第 " + (at + 1) + " 位，选择替换项或交换位置";
    }
    return values().length === limit
      ? "已到上限，点序列中的一项可修改"
      : "已放 " + values().length + " 项，可重复，最多 " + limit + " 项";
  };
  return (
    <View onTouchStartCapture={guard.start} style={{ gap: t.gap.inline }}>
      <View
        ref={(n) => {
          anchor = n;
        }}
        style={{ gap: t.gap.inline }}
      >
        <View
          onLayout={(e) => pinned.measure(e.bounds.size.height)}
          style={{
            position: paged ? "relative" : pinned.position(),
            top: 0,
            backgroundColor: ink("canvas"),
            paddingVertical: t.space[8],
            gap: t.gap.label,
          }}
        >
          <View
            class="flex-row items-center"
            style={{ gap: t.space[4], minHeight: p.kind === "order" ? t.hit.touch : undefined }}
          >
            <View
              class="flex-1"
              accessibilityLiveRegion="polite"
              ref={(n) => {
                title = n;
              }}
              focusable
              focusVisibleStyle={{ boxShadow: ring() }}
            >
              <Label>{direction()}</Label>
            </View>
            <If when={p.kind === "order" && editing() >= 0}>
              <Action id={id + "-stop-edit"} label="取消" onPress={stopEditing} />
            </If>
          </View>
        </View>
        {p.display ? (
          <MaterialInput
            id={id}
            material={p.display}
            task={p.label}
            labels={options}
            clearance={clearance}
            first={props.first}
            active={(i) => values().includes(i)}
            order={values()}
            editing={p.kind === "order" ? values()[editing()] : undefined}
            repeat={p.kind === "assemble"}
            choose={append}
          />
        ) : (
          <View class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
            {options.map((text, i) => (
              <Option
                buttonRef={(node) => {
                  candidates.nodes[i] = node;
                  if (!i) props.first?.(node);
                }}
                compact
                focused={() => candidates.focus(i)}
                blurred={() => candidates.leave(i)}
                ordinal={p.kind !== "assemble"}
                right={p.kind !== "assemble" ? (used(i) ? String(values().indexOf(i) + 1) : "　") : undefined}
                id={id + "-option-" + i}
                number={i + 1}
                text={text}
                active={used(i)}
                editing={p.kind === "order" && values()[editing()] === i}
                label={
                  used(i)
                    ? text +
                      "，第 " +
                      (values().indexOf(i) + 1) +
                      (values()[editing()] === i ? " 位，正在修改" : " 项已选")
                    : text
                }
                select={() => append(i)}
              />
            ))}
          </View>
        )}
      </View>
      <View style={{ gap: t.gap.inline }}>
        <View
          onLayout={(e) => tools.measure(e.bounds.size.height)}
          style={{
            position: paged ? "relative" : tools.position(),
            top: 0,
            backgroundColor: ink("canvas"),
            gap: t.gap.label,
            paddingVertical: t.space[4],
          }}
        >
          <If when={editing() >= 0}>
            <View class="flex-row flex-wrap items-center" style={{ gap: t.space[4] }}>
              <If when={!inserting() && values().length < limit}>
                <Action
                  blocked={guard.blocked}
                  id={id + "-insert"}
                  label="插入到前面"
                  accessibilityLabel="在前面插入"
                  variant="secondary"
                  onPress={() => {
                    inserting.set(true);
                    prompt();
                  }}
                />
              </If>
              <If when={!inserting()}>
                <Action blocked={guard.blocked} id={id + "-remove"} label="移除" onPress={removeSlot} />
              </If>
              <Action id={id + "-cancel"} label="取消" onPress={stopEditing} />
            </View>
          </If>
          <If when={editing() < 0 && (values().length > 0 || canUndo())}>
            <View class="flex-row flex-wrap">
              <Action
                id={id + "-undo"}
                label={canUndo() ? "撤回一步" : "移除末项"}
                onPress={() => {
                  cancel();
                  const previous = history.pop() ?? values().slice(0, -1);
                  canUndo.set(history.length > 0);
                  props.set(previous.length ? previous : null);
                  // When undo itself disappears, keep keyboard traversal
                  // inside this question, one Tab before the candidates.
                  if (!previous.length && !history.length && inputModality() === "keyboard") prompt();
                }}
              />
              <If when={values().length > 1}>
                <Action
                  blocked={guard.blocked}
                  id={id + "-reset"}
                  label={p.kind === "order" ? "清空顺序" : "清空组合"}
                  onPress={() => {
                    stopEditing();
                    remember([]);
                  }}
                />
              </If>
            </View>
          </If>
          <View accessibilityLiveRegion="polite">
            <If when={values().length > 0}>
              <Label>
                {editing() >= 0
                  ? inserting()
                    ? "从上方选一项插入"
                    : "已选第 " +
                      (editing() + 1) +
                      " 位，点另一项交换" +
                      (p.kind === "assemble" ? "或上滑替换" : "")
                  : p.kind === "assemble"
                    ? "点已放入的片段可编辑"
                    : "点两项交换位置"}
              </Label>
            </If>
          </View>
        </View>
        <View class="flex-row flex-wrap" style={{ gap: t.space[4] }}>
          {Array.from({ length: limit }, (_, slot) => (
            <If when={values().length > slot}>
              <Option
                id={id + "-slot-" + slot}
                buttonRef={(node) => {
                  slots.nodes[slot] = node;
                }}
                focused={() => slots.focus(slot)}
                blurred={() => slots.leave(slot)}
                compact
                active={editing() === slot}
                mark
                text={
                  "第 " +
                  (slot + 1) +
                  " 位　" +
                  (paged ? "候选 " + (values()[slot] + 1) + "　" : "") +
                  (options[values()[slot]] ?? "")
                }
                label={
                  "第 " +
                  (slot + 1) +
                  " 项，" +
                  (paged ? "候选 " + (values()[slot] + 1) + "，" : "") +
                  (options[values()[slot]] ?? "") +
                  (p.kind === "assemble" ? "，点按编辑片段" : "，点两项交换")
                }
                select={() => swap(slot)}
              />
            </If>
          ))}
        </View>
        <If when={p.kind === "assemble" && values().length === limit}>
          <Note>最多可用 16 项，撤回后可以改选。</Note>
        </If>
      </View>
    </View>
  );
}

export function addsExplanation(q: Question) {
  return !q.parts?.some(
    (p) => (p.kind === "recall" || p.kind === "reveal") && p.reference.trim() === q.explanation.trim(),
  );
}

function Matches(props: { part: Extract<Part, { kind: "match" }>; value?: Reply; count?: number }) {
  const p = props.part;
  return (
    <View style={{ gap: t.gap.inline }}>
      <Label>
        {props.value === undefined ? "参考答案" : props.count + " / " + p.answer.length + " 对正确"}
      </Label>
      {p.left.map((item, i) => {
        const chosen = () => (props.value === undefined ? p.answer[i] : (props.value as number[])[i]);
        const ok = () => p.answer[i] === chosen();
        return (
          <View style={{ gap: t.space[4] }}>
            <Text style={{ ...t.type.navSelected, color: ink("title") }}>{i + 1 + "　" + item}</Text>
            <Text
              style={{
                ...type().body,
                color: ink(props.value === undefined ? "body" : ok() ? "success" : "error"),
              }}
            >
              {(props.value === undefined ? "配对　" : ok() ? "正确　" : "误选　") + p.right[chosen()]}
            </Text>
            <If when={!ok()}>
              <Note>{"应配对　" + p.right[p.answer[i]]}</Note>
            </If>
          </View>
        );
      })}
    </View>
  );
}
function SequenceGaps(props: { part: Extract<Part, { kind: "sequence" | "select" }>; value: Reply }) {
  const expected = props.part.kind === "sequence" ? faults(props.part) : props.part.answer;
  const selected = () => props.value as number[];
  const extra = () => selected().filter((i) => !expected.includes(i));
  const missing = () => expected.filter((i) => !selected().includes(i));
  return (
    <View style={{ gap: t.space[4] }}>
      <If when={extra().length > 0}>
        <Note>{"多选　" + display(props.part, extra())}</Note>
      </If>
      <If when={missing().length > 0}>
        <Note>{"漏选　" + display(props.part, missing())}</Note>
      </If>
    </View>
  );
}
function CompleteReference(props: { id: string; answers: string[] }) {
  const expanded = signal(false);
  return (
    <View style={{ gap: t.gap.inline }}>
      <View class="self-start">
        <Action
          id={props.id + "-reference"}
          expanded={expanded()}
          label={expanded() ? "收起完整参考" : "查看完整参考"}
          onPress={() => expanded.set(!expanded())}
        />
      </View>
      <If when={expanded()}>
        <View
          selectable
          accessibilityLiveRegion="polite"
          style={{ gap: t.gap.paragraph }}
          ref={(node) => requestAnimationFrame(() => node.reveal({ vertical: "start", animated: false }))}
        >
          {props.answers.map((a, i) => (
            <View style={{ gap: t.gap.label }}>
              <Label>
                {(props.answers.length > 1 ? "参考写法 " + (i + 1) : "完整参考") +
                  "　" +
                  Array.from(a).length +
                  " 个字符"}
              </Label>
              <Text testID={props.id + "-full-" + i} style={{ ...type().body, color: ink("body") }}>
                {a}
              </Text>
            </View>
          ))}
        </View>
      </If>
    </View>
  );
}
export function OriginalInput(props: { id: string; part: Part; value?: Reply }) {
  const open = signal(false);
  const text = () => (typeof props.value === "string" ? props.value : "");
  const unit = props.part.kind === "number" ? props.part.unit : "";
  const full = () => text() + (unit ? " " + unit : "");
  const difference = () =>
    props.part.kind === "text" && text() ? textDifference(props.part, text()) : undefined;
  return (
    <>
      <If when={difference()}>
        <Note>{difference()}</Note>
      </If>
      <If when={props.part.kind === "text" && display(props.part) !== props.part.accept.join(" 或 ")}>
        <CompleteReference id={props.id} answers={props.part.kind === "text" ? props.part.accept : []} />
      </If>
      <If when={typeof props.value === "string" && display(props.part, props.value) !== full()}>
        <View style={{ gap: t.gap.inline }}>
          <View class="self-start">
            <Action
              id={props.id + "-original"}
              label={open() ? "收起原始输入" : "查看原始输入"}
              expanded={open()}
              onPress={() => open.set(!open())}
            />
          </View>
          <If when={open()}>
            <View selectable style={{ gap: t.gap.label }}>
              <Note>{Array.from(text()).length + " 个字符，含空白"}</Note>
              <Text style={{ ...t.type.code, color: ink("body") }}>{text()}</Text>
              <If when={unit}>
                <Note>{"单位　" + unit}</Note>
              </If>
            </View>
          </If>
        </View>
      </If>
    </>
  );
}

function AnswerText(props: { text: string; id: string; inline?: boolean }) {
  const long = () => props.text.length > 1024 || props.text.split("\n", 33).length > 32;
  return (
    <If
      when={long()}
      else={props.inline ? <Note>{"你的回答　" + props.text}</Note> : <Body>{props.text}</Body>}
    >
      <Note>{(props.inline ? "你的回答　" : "") + Array.from(props.text).length + " 个字符"}</Note>
      <FullText id={props.id + "-manuscript"} text={props.text} caption="查看原答" />
    </If>
  );
}

export function Reviewed(props: { id?: string; part: Part; value: Reply }) {
  const p = props.part;
  const state = () => props.value as Reflection;
  if (p.kind === "self-assess") return <Body>{"你的自评　" + display(p, props.value)}</Body>;
  if (p.kind === "reveal") return <Body>{p.reference}</Body>;
  if (p.kind !== "recall" && p.kind !== "rubric") return <></>;
  return (
    <View selectable style={{ gap: t.gap.inline }}>
      <If when={p.kind === "recall"}>
        <Label>你的回答</Label>
        <AnswerText text={state().text || "未填写"} id={props.id ?? "reviewed"} />
        <Label>参考写法</Label>
        <Body>{p.kind === "recall" ? p.reference : ""}</Body>
      </If>
      {p.kind === "rubric" && (
        <Label>
          {state().revealed
            ? "本次核对　都未做到"
            : "本次核对　已勾 " + state().criteria.length + " / " + p.criteria.length + " 项"}
        </Label>
      )}
      {p.criteria?.map((item, i) => (
        <Note>
          {(state().criteria.includes(i) ? (p.kind === "rubric" ? "已勾　" : "已想到　") : "可补充　") +
            (p.kind === "rubric" ? i + 1 + "　" : "") +
            item}
        </Note>
      ))}
      <If when={p.kind === "rubric" && !!state().text}>
        <Label>修订稿</Label>
        <Body>{state().text}</Body>
      </If>
      <If when={p.kind === "recall" && !!p.criteria}>
        <Label>{"你的自评　" + display(p, props.value)}</Label>
      </If>
    </View>
  );
}
// Full sequences can contain sixteen sentence-length items. Keep the
// exact answer in the record, but let the reader compare it by position.
function PositionedReview(props: {
  part: Extract<Part, { kind: "order" | "assemble" }>;
  value: Reply;
  id: string;
}) {
  const p = props.part;
  const expanded = signal(false);
  const names = choiceNames(p);
  const given = () => (Array.isArray(props.value) ? props.value : []);
  const positions = () => Array.from({ length: Math.max(p.answer.length, given().length) }, (_, i) => i);
  const differences = () => positions().filter((i) => p.answer[i] !== given()[i]);
  const differentLength = () => p.answer.length !== given().length;
  const title = () =>
    !differences().length
      ? "顺序正确，共 " + p.answer.length + " 项"
      : differentLength()
        ? sequenceDifference(p, props.value)
        : "有 " + differences().length + " 处顺序不符";
  const visible = () => (expanded() ? positions() : differentLength() ? [] : differences().slice(0, 3));
  return (
    <View style={{ gap: t.gap.inline }} accessibilityLiveRegion="polite">
      <Text
        role="header"
        style={{ ...t.type.navSelected, color: ink(differences().length ? "title" : "success") }}
      >
        {title()}
      </Text>
      {visible().map((i) => (
        <View style={{ gap: t.gap.label }}>
          <Label>{"第 " + (i + 1) + " 位"}</Label>
          <If when={given()[i] !== p.answer[i]} else={<Body>{names[p.answer[i]]}</Body>}>
            <If when={given()[i] !== undefined}>
              <Text style={{ ...type().body, color: ink("error") }}>
                {"你选了　" + (names[given()[i]] ?? "")}
              </Text>
            </If>
            <Body>{p.answer[i] === undefined ? "此处不需要再放一项" : "应为　" + names[p.answer[i]]}</Body>
          </If>
        </View>
      ))}
      <View class="self-start">
        <Action
          id={props.id + "-positions"}
          label={expanded() ? "收起完整顺序" : "核对完整顺序"}
          onPress={() => expanded.set(!expanded())}
        />
      </View>
    </View>
  );
}

function Outcome(props: {
  align?: boolean;
  part: Part;
  index: number;
  value: Reply;
  id: string;
  silent: boolean;
  explanation?: string;
}) {
  const p = props.part;
  if (p.kind === "recall" || p.kind === "self-assess" || p.kind === "reveal" || p.kind === "rubric") {
    return (
      <View testID={props.id + "-result"} style={{ gap: t.gap.intro }}>
        <Reviewed id={props.id} part={p} value={props.value} />
        <If when={p.reason !== props.explanation && (!("reference" in p) || p.reason !== p.reference)}>
          <Body>{p.reason}</Body>
        </If>
      </View>
    );
  }
  if ("display" in p && p.display) {
    return (
      <View
        testID={props.id + "-result"}
        style={{ gap: t.gap.intro }}
        accessibilityLiveRegion="polite"
        ref={(node) => {
          if (props.align) requestAnimationFrame(() => node.reveal({ vertical: "start", animated: false }));
        }}
      >
        <MaterialReview
          title={p.display.title}
          expected={p.answer}
          labels={p.kind === "mark" ? p.segments : p.options}
          value={props.value}
          ordered={p.kind === "order" || p.kind === "assemble"}
          correct={gradePart(p, props.value, props.index).correct}
        />
        <If when={p.reason.trim() !== props.explanation?.trim()}>
          <Body>{p.reason}</Body>
        </If>
      </View>
    );
  }
  if (p.kind === "classify" || p.kind === "place" || p.kind === "mark" || p.kind === "connect")
    return (
      <View
        testID={props.id + "-result"}
        style={{ gap: t.gap.intro }}
        ref={(node) => {
          if (props.align) {
            const keyboard = inputModality() === "keyboard";
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (keyboard && !props.silent) node.focus();
                node.reveal({ vertical: "start", animated: false });
              }),
            );
          }
        }}
      >
        <RelationFeedback id={props.id} part={p} value={props.value} />
        <If when={p.reason.trim() !== props.explanation?.trim()}>
          <Body>{p.reason}</Body>
        </If>
      </View>
    );
  if (
    (p.kind === "order" || p.kind === "assemble") &&
    (p.answer.length > 6 || display(p).length > 72 || display(p, props.value).length > 72)
  ) {
    return (
      <View
        testID={props.id + "-result"}
        focusable={!!props.align}
        style={{ gap: t.gap.intro }}
        ref={(node) => {
          if (!props.align) return;
          const keyboard = inputModality() === "keyboard";
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (keyboard && !props.silent) node.focus();
              node.reveal({ vertical: "start", animated: false });
            }),
          );
        }}
      >
        <PositionedReview id={props.id} part={p} value={props.value} />
        <If when={p.reason.trim() !== props.explanation?.trim()}>
          <Body>{p.reason}</Body>
        </If>
      </View>
    );
  }
  const result = () => gradePart(p, props.value, props.index);
  const ok = () => result().correct;
  return (
    <View
      style={{ gap: t.gap.inline }}
      accessibilityLiveRegion="polite"
      focusable={!!props.align}
      testID={props.id + "-result"}
      ref={(node) => {
        if (props.align) {
          const keyboard = inputModality() === "keyboard";
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (keyboard && !props.silent) node.focus();
              node.reveal({ vertical: "start", animated: false });
            }),
          );
        }
      }}
    >
      {(p.kind === "assemble" || p.kind === "order") && !ok() ? (
        <Text role="header" style={{ ...t.type.navSelected, color: ink("title") }}>
          {sequenceDifference(p, props.value)}
        </Text>
      ) : (
        <></>
      )}
      <If when={p.kind === "number" && !!numericContext(p)}>
        <Label>
          {p.kind === "number"
            ? numericContext(p, props.value as string) + (ok() ? "" : numericConversion(p, props.value))
            : ""}
        </Label>
      </If>
      <If when={p.kind === "sequence"}>
        <Note>
          {p.kind === "sequence" ? p.frames + " 个空页框，按 FIFO 访问 " + p.sequence.join("、") : ""}
        </Note>
      </If>
      <If
        when={p.kind !== "match"}
        else={p.kind === "match" ? <Matches part={p} value={props.value} count={result().earned} /> : <></>}
      >
        <View class="flex-row items-start" style={{ gap: t.space[8] }}>
          <View
            style={{ width: t.component.icon.size, height: t.component.icon.size, marginTop: t.space[4] }}
          >
            <Mark id={props.id + "-mark"} correct={ok()} chosen={!props.silent} />
          </View>
          <Text
            style={{
              ...t.type.navSelected,
              color: ink(
                !ok() && (p.kind === "sequence" || (p.kind === "select" && p.max > 1))
                  ? "title"
                  : ok()
                    ? "success"
                    : "error",
              ),
              flexShrink: 1,
            }}
          >
            {ok() ? "正确　" + display(p, props.value) : "你的答案　" + display(p, props.value)}
          </Text>
        </View>
        <OriginalInput id={props.id} part={p} value={props.value} />
        <If when={!ok()}>
          <Body>{"参考答案　" + display(p)}</Body>
          {p.kind === "sequence" || (p.kind === "select" && p.max > 1) ? (
            <SequenceGaps part={p} value={props.value} />
          ) : (
            <></>
          )}
        </If>
      </If>
      <If when={p.reason.trim() !== props.explanation?.trim()}>
        <Body>{p.reason}</Body>
      </If>
    </View>
  );
}

export function ResponseEditor(props: Props) {
  const q = props.question;
  const step = () => q.timing === "checkpoint" && !props.exam;
  const count = () => props.work?.locks.length ?? 0;
  // Never steal focus while mounting saved work or restoring a lecture.
  const initial = count();
  const edits = new Set<number>();
  return (
    <View style={{ gap: t.gap.block }}>
      {q.parts.map((p, i) => {
        const id = props.id + "-part-" + i;
        const value = () => props.work?.values[i] ?? null;
        const entry = p.kind === "number" || p.kind === "text";
        const next = () => step() && i > initial && count() === i && !props.checked && !props.preview;
        function follow(node: ViewRef) {
          props.register?.(i, node);
          // A restored checkpoint is actionable straight away. Bring the
          // editable row into view without opening a soft keyboard or
          // scrolling the containing lecture away from its saved position.
          if (props.follow && step() && initial > 0 && initial === i && !props.checked) {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (count() === i && !props.checked && !props.preview)
                  node.reveal({ vertical: "center", animated: false });
              }),
            );
          }
          if (!next()) return;
          requestAnimationFrame(() => {
            if (!next()) return;
            if (!entry && inputModality() === "keyboard") node.focus();
            if (props.follow || inputModality() === "keyboard")
              node.reveal({ vertical: "nearest", animated: !reduced() });
          });
        }
        const locked = () => !!props.checked || (step() && i < count());
        return (
          <If when={!step() || i <= count() || props.checked || props.preview}>
            <View
              ref={follow}
              onFocusIn={() => props.partFocus?.(i, true)}
              onFocusOut={() => props.partFocus?.(i, false)}
              testID={id}
              focusable={
                ((!!props.checked || !!props.readOnlyPreview) && (!props.follow || p.kind === "rubric")) ||
                (!entry && (next() || (!!props.exam && !locked())))
              }
              focusVisibleStyle={{ boxShadow: ring() }}
              style={{ gap: t.gap.inline }}
            >
              <Text role="header" style={{ ...t.type.navSelected, color: ink("title") }}>
                {(step() && !props.checked && i === count()
                  ? "第 " +
                    (i + 1) +
                    " / " +
                    q.parts.length +
                    (q.parts.some((item) => "display" in item && item.display?.kind === "steps")
                      ? " 问　"
                      : " 步　")
                  : q.parts.length > 1
                    ? i + 1 + "　"
                    : "") + p.label}
              </Text>
              <If when={step() && !props.checked && i === count() && !props.preview}>
                <Note>{i === 0 ? "检查后本步将锁定" : "前 " + i + " 步已锁定"}</Note>
              </If>
              <If when={(!props.readOnlyPreview || locked()) && (!step() || i <= count() || props.checked)}>
                <If
                  when={locked()}
                  else={
                    <Editor
                      editSequence={(active) => {
                        if (active) edits.add(i);
                        else edits.delete(i);
                        props.editSequence?.(edits.size > 0);
                      }}
                      composition={props.composition}
                      id={id}
                      part={p}
                      input={(node) => props.input?.(i, node)}
                      control={(node) => props.control?.(i, node)}
                      docked={props.follow}
                      start={entry && next() && inputModality() === "keyboard"}
                      immediate={q.timing === "immediate" && !props.exam}
                      first={i ? undefined : props.first}
                      value={value()}
                      set={(v) => props.change(respond(q, props.work, i, v))}
                    />
                  }
                >
                  <Outcome
                    align={props.follow && props.checked && q.parts.length === 1}
                    explanation={props.checked ? q.explanation : undefined}
                    id={id}
                    part={p}
                    index={i}
                    value={value()}
                    silent={!!props.silent}
                  />
                </If>
              </If>
              <If when={props.preview && !locked()}>
                <If when={p.kind === "number" && !!numericContext(p)}>
                  <Note>{p.kind === "number" ? numericContext(p) : ""}</Note>
                </If>
                {p.kind === "match" ? (
                  <Matches part={p} />
                ) : "display" in p && p.display ? (
                  <MaterialReview
                    title={p.display.title}
                    expected={p.answer}
                    labels={p.kind === "mark" ? p.segments : p.options}
                    ordered={p.kind === "order" || p.kind === "assemble"}
                  />
                ) : (
                  <Body>
                    {p.kind === "self-assess"
                      ? p.reason
                      : p.kind === "rubric"
                        ? "核对要点　" + display(p)
                        : "参考答案　" + display(p)}
                  </Body>
                )}
              </If>
            </View>
          </If>
        );
      })}
    </View>
  );
}
