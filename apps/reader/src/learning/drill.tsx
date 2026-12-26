import {
  selfDescription,
  replyLimit,
  tooLong,
  numericContext,
  textDifference,
  compared,
  objective,
  reviewLabel,
} from "./behavior";
import {
  Scroll,
  Text,
  View,
  computed,
  effect,
  createMotion,
  inputModality,
  keyboardFrame,
  Keyboard,
  keymap,
  safeAreaInsets,
  signal,
  windowSize,
  type ViewRef,
  type ScrollRef,
  fontScale,
} from "nsh";
import { Action } from "../ui/design/button";
import { ChoiceList, Mark } from "../ui/design/choice";
import { Label, Line, Lines, Selector, inset } from "../ui/design/library";
import { Body, Heading, Note } from "../ui/design/type";
import { compact, ink, reduced, t, type } from "../ui/design/theme";
import { SearchBox } from "../ui/design/search";
import { catalog, search, sectionNumber } from "./catalog";
import { display, validReply, respond, type Reflection } from "./behavior";
import { ResponseEditor, addsExplanation } from "./response";
import { Revise, RubricHistory, type RevisionHost } from "./rubric-history";
import { isRubric, rubricOrigin } from "./rubric";
import { HelpNotice } from "./help-notice";
import type { Setup } from "./state";
import type { Book, Plan, Question, Composite } from "./content";
import {
  completion,
  activeHelpSource,
  lastExam,
  transferItems,
  practiceScope,
  takeQuestions,
  advance,
  canSubmit,
  answered,
  validSheet,
  handIn,
  selectExam,
  responseLabel,
  checked,
  viewed,
  sameDrill,
  makeDrill,
  mistakePlan,
  mistaken,
  submit,
  type Drill,
  type Answer,
  type Evidence,
} from "./drill-state";

export { makeDrill, validateDrill, validateEvidence, type Drill, type Evidence } from "./drill-state";

type Offer = {
  book: Book;
  drafts: Drill[];
  previous?: Drill;
  reopen?: (exam: Drill) => void;
  plan: Plan;
  start: (plan: Plan, mode: Drill["mode"]) => void;
};

type Home = RevisionHost & {
  history?: Drill[];
  latestDaily?: Drill;
  reviewDaily?: () => void;
  reviewFree?: (id: string) => void;
  evidence: Evidence[];
  filter: string;
  onFilter: (v: string) => void;
  abandon?: (id: string) => void;
  customize: () => void;
  reopen: (exam: Drill) => void;

  start: Offer["start"];
};

type Screen = RevisionHost & {
  disclosure?: (q: Question, exclude?: string) => boolean;
  temporary?: boolean;
  corrections?: number;
  evidence?: Evidence[];
  exposureNote?: (q: Question, source: string, all?: boolean) => string;
  continueHelp?: (id: string) => void;
  correctMistakes?: () => void;
  draft: Drill;
  change: (state: Drill, event?: Evidence | Evidence[]) => void;
  pause: () => void;
  review: (lecture: string, anchor: string, trigger?: string) => void;
  takeFocus?: (id: string) => boolean;
  finish: () => void;
  returnLabel: string;
};

function seen(draft: Drill) {
  return draft.revealed?.includes(draft.questions[draft.index].id);
}
function aid(d: Drill) {
  if (d.peek || (seen(d) && !isRubric(d.questions[d.index]))) return "看过答案";
  return d.hint ? "用过提示" : "";
}
function modeName(draft: Drill) {
  return draft.mode === "exam" ? "独立考试" : draft.mode === "free" ? "自由练习" : "日常练习";
}

function solved(d: Drill, i: number) {
  return d.exam ? validSheet(d.questions[i], d.exam.sheets[i], true, true) : i < d.answers.length;
}
function completed(d: Drill) {
  return d.exam ? d.questions.filter((_, i) => solved(d, i)).length : d.answers.length;
}
// Disambiguate only collisions. Keep the stored author title and stable id
// intact, and use book order even when the shortcut list is re-ranked.
function planName(book: Book, plan: Plan) {
  const peers = book.plans.filter(
    (p) => p.title === plan.title && (p.mode === "exam") === (plan.mode === "exam"),
  );
  const index = peers.findIndex((p) => p.id === plan.id);
  if (peers.length < 2 || index < 0) return plan.title;
  const name = plan.title + "（" + (index + 1) + "）";
  if (plan.mode === "exam") return name;
  const question = book.questions.find((q) => q.id === plan.questions[0]);
  const prompt = Array.from(question?.prompt.trim().replace(/\s+/g, " ") || "");
  if (!prompt.length) return name;
  return name + "　" + prompt.slice(0, 18).join("") + (prompt.length > 18 ? "…" : "");
}

function ResumeSource(props: { source: Drill; resume: () => void }) {
  const d = () => props.source;
  return (
    <View class="items-start" style={{ gap: t.gap.label }}>
      <Note>
        {modeName(d()) +
          "「" +
          d().plan.title +
          "」共 " +
          d().questions.length +
          " 题，第 " +
          (d().index + 1) +
          " 题已用过帮助。先完成这一题，再独立订正。"}
      </Note>
      <Action
        id="continue-help"
        variant="primary"
        label={"继续" + modeName(d()) + "第 " + (d().index + 1) + " 题"}
        onPress={props.resume}
      />
    </View>
  );
}

function ExamOffer(props: Offer) {
  const old = () => props.drafts.find((d) => sameDrill(d, props.plan, "exam"));
  return (
    <View testID={"exam-" + props.plan.id} style={{ gap: t.gap.intro }}>
      <Text role="header" style={{ ...type().heading, color: ink("title"), maxWidth: "100%" }}>
        {planName(props.book, props.plan)}
      </Text>
      <Note>
        共 {props.plan.questions.length}{" "}
        题，不限时，可暂停和改答。答完所有题目才能交卷，交卷后统一判定并计入掌握度。
        {props.plan.questions.some(
          (id) => (props.book.questions.find((q) => q.id === id)?.parts?.length ?? 0) > 1,
        )
          ? "多分项题须全部答对才算答对一题。"
          : ""}
      </Note>
      <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
        <Action
          id={"exam-start-" + props.plan.id}
          label={old() ? (old()!.summary ? "查看考试结果" : "继续考试") : "开始考试"}
          variant="secondary"
          onPress={() => props.start(props.plan, "exam")}
        />
        <If when={props.previous && props.reopen && !old()?.summary}>
          <Action
            id={"exam-result-" + props.plan.id}
            label="上次结果"
            accessibilityLabel={"查看" + props.plan.title + "上次结果"}
            onPress={() => props.reopen?.(props.previous!)}
          />
        </If>
      </View>
    </View>
  );
}

export function PracticeOffer(
  props: Offer & {
    primaryRef?: (ref: ViewRef) => void;
    hideTitle?: boolean;
    secondary?: boolean;
    onlyNew?: boolean;
  },
) {
  if (props.plan.mode === "exam") return <ExamOffer {...props} />;
  const purpose = () => {
    const kinds = props.plan.questions.map((id) =>
      reviewLabel(props.book.questions.find((q) => q.id === id)?.parts?.[0]),
    );
    if (kinds.every(Boolean))
      return kinds.every((k) => k === "保存自评")
        ? "日常练习只记录自评。"
        : kinds.includes("保存自评")
          ? "日常练习只记录自评和对照。"
          : "日常练习只记录对照。";
    return kinds.some(Boolean) ? "日常练习中只有客观题计入掌握度。" : "日常练习计入掌握度，提示会留痕。";
  };
  const pending = computed(() => {
    if (props.plan.id !== "practice:mistakes" || props.drafts.some((d) => sameDrill(d, props.plan, "daily")))
      return;
    const ids = new Set(props.plan.questions);
    return activeHelpSource(
      props.book,
      props.drafts,
      props.book.questions.filter((q) => ids.has(q.id)),
    );
  });
  const existing = (mode: Drill["mode"]) => props.drafts.find((d) => sameDrill(d, props.plan, mode));
  return (
    <View testID="practice-offer" style={{ gap: t.gap.intro }}>
      <If when={!props.hideTitle}>
        <Text role="header" style={{ ...type().heading, color: ink("title"), maxWidth: "100%" }}>
          {planName(props.book, props.plan)}
        </Text>
      </If>
      <Note>
        {"共 " +
          props.plan.questions.length +
          " 题" +
          (props.plan.id.startsWith("practice:") &&
          props.plan.id !== "practice:mistakes" &&
          props.plan.questions.length > 1
            ? "，错题优先。"
            : "。")}
        {props.onlyNew && existing("daily")
          ? "日常练习已暂停。另开自由练习不计分。"
          : props.onlyNew && existing("free")
            ? "自由练习已暂停。" + purpose()
            : purpose() + "自由练习不计分。"}
      </Note>
      <If when={pending()}>
        {(source) => (
          <ResumeSource source={source()} resume={() => props.start(source().plan, source().mode)} />
        )}
      </If>
      <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
        <If when={!pending() && (!props.onlyNew || !existing("daily"))}>
          <Action
            id="practice-daily"
            buttonRef={(node) => props.primaryRef?.(node)}
            label={existing("daily") ? "继续日常练习" : "日常练习"}
            variant={props.secondary ? "secondary" : "primary"}
            onPress={() => props.start(props.plan, "daily")}
          />
        </If>
        <If when={!pending() && (!props.onlyNew || !existing("free"))}>
          <Action
            id="practice-free"
            label={existing("free") ? "继续自由练习" : "自由练习"}
            size="large"
            variant={props.onlyNew && existing("daily") ? "secondary" : "quiet"}
            onPress={() => props.start(props.plan, "free")}
          />
        </If>
      </View>
    </View>
  );
}

// A suggested set can be shorter than the material available for this
// concept or chapter. Let readers adjust the scope without losing their origin.
export function LocalPractice(
  props: Offer & { book: Book; evidence: Evidence[]; scope?: string; secondary?: boolean },
) {
  const pool = props.scope ? practiceScope(props.book, props.evidence) : undefined;
  const full = pool && [...pool.chapters, ...pool.topics].find((p) => p.id === props.scope);
  if (!full || (props.plan.questions.length === full.questions.length && full.questions.length === 1))
    return <PracticeOffer {...props} />;
  const customizing = signal(false);
  const amount = signal(Math.min(5, full.questions.length));
  const set = (v: number) => amount.set(Math.max(1, Math.min(v, full.questions.length)));
  return (
    <View style={{ gap: t.gap.inline }}>
      <If when={customizing()} else={<PracticeOffer {...props} />}>
        <Label>{full.title}</Label>
        <CountPicker limit={full.questions.length} value={amount()} set={set} />
        <PracticeOffer
          book={props.book}
          drafts={props.drafts}
          hideTitle
          plan={takeQuestions(full, amount())}
          start={props.start}
          secondary={props.secondary}
        />
      </If>
      <View class="self-start" style={{ marginLeft: -t.component.control.padX }}>
        <Action
          id="scope-local"
          label={
            customizing()
              ? "返回推荐题组"
              : (full.id.startsWith("lecture:") ? "本节" : "本知识点") +
                "共 " +
                full.questions.length +
                " 题，调整题量"
          }
          onPress={() => customizing.set(!customizing())}
          expanded={customizing()}
        />
      </View>
    </View>
  );
}

function CountPicker(props: { limit: number; value: number; set: (v: number) => void }) {
  const stops = () => [...new Set([1, 3, 5, 10, props.limit].filter((n) => n <= props.limit))];
  return (
    <View style={{ gap: t.gap.inline }}>
      <View class="flex-row items-center justify-between flex-wrap">
        <Label>题量</Label>
        <View class="flex-row items-center" style={{ gap: t.space[8] }}>
          <Action
            id="amount-less"
            label="−"
            accessibilityLabel="减少一题"
            variant="secondary"
            disabled={props.value <= 1}
            onPress={() => props.set(props.value - 1)}
          />
          <Text
            testID="amount-value"
            style={{ ...t.type.navSelected, color: ink("title") }}
            accessibilityLiveRegion="polite"
          >
            {props.value + " 题"}
          </Text>
          <Action
            id="amount-more"
            label="＋"
            accessibilityLabel="增加一题"
            variant="secondary"
            disabled={props.value >= props.limit}
            onPress={() => props.set(props.value + 1)}
          />
        </View>
      </View>
      <If when={props.limit > 5}>
        <View class="flex-row flex-wrap" style={{ gap: t.space[8] }}>
          <Each of={stops()} key={(n) => n}>
            {(n) => (
              <Action
                id={"amount-" + n()}
                label={n() === props.limit ? "全部 " + n() + " 题" : n() + " 题"}
                variant={props.value === n() ? "secondary" : "quiet"}
                onPress={() => props.set(n())}
              />
            )}
          </Each>
        </View>
      </If>
    </View>
  );
}
type ScopeProps = Pick<Home, "book" | "drafts" | "evidence" | "start"> & {
  restore?: Setup;
  remember?: (setup: Setup) => void;
};
export function PracticeBuilder(props: ScopeProps) {
  const b = props.book;
  const { all, chapters, topics } = practiceScope(b, props.evidence);
  const authored = b.plans.filter((p) => p.mode !== "exam");
  const groups = [
    { title: "全书", items: [all] },
    { title: "章节", items: chapters },
    { title: "知识点", items: topics },
    { title: "题组", items: authored },
  ].filter((g) => g.items.length > 0);
  const lookup = catalog(b);
  const prev = props.restore;
  const kind = signal(prev && groups[prev.kind] ? prev.kind : 0);
  const query = signal(prev?.query ?? "");
  const restored = groups[kind()].items.find((p) => p.id === prev?.selected) ?? (kind() === 0 ? all : null);
  const amount = signal(
    Math.min(Math.max(prev?.amount ?? 5, 1), restored?.questions.length ?? all.questions.length),
  );
  const limit = signal(prev?.limit ?? 8);
  const selected = signal<Plan | null>(restored);
  effect(() =>
    props.remember?.({
      kind: kind(),
      query: query(),
      amount: amount(),
      limit: limit(),
      selected: selected()?.id,
    }),
  );
  const selectedGroup = () => groups[kind()];
  let primary: ViewRef | undefined;
  const handle = (plan: Plan | null) => {
    selected.set(plan);
    if (plan && inputModality() === "keyboard") {
      requestAnimationFrame(() => {
        if (selected() !== plan) return;
        primary?.focus();
        primary?.reveal({ vertical: "nearest", animated: false });
      });
    }
    if (plan) amount.set(plan.id.includes(":") ? Math.min(5, plan.questions.length) : plan.questions.length);
  };
  const matches = computed(() => {
    const items = selectedGroup().items;
    const q = query().trim().toLowerCase();
    if (!q) return items;
    const keys = new Map(search(lookup, q).map((r, i) => [r.id, i]));
    const order = (p: Plan) =>
      p.title.toLowerCase() === q
        ? -1
        : (keys.get(p.id.startsWith("topic:") ? p.id.slice(6) : "plan:" + p.id) ?? Number.MAX_SAFE_INTEGER);
    const num = sectionNumber(q);
    return items
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.id.startsWith("topic:")
            ? keys.has(p.id.slice(6))
            : p.id.startsWith("lecture:")
              ? num !== undefined && b.lectures[num - 1]?.id === p.id.slice(8)
              : keys.has("plan:" + p.id)),
      )
      .sort((a, b) => order(a) - order(b));
  });
  const describe = (p: Plan) => {
    if (!p.id.startsWith("topic:")) return p.questions.length + " 题";
    const c = b.concepts.find((c) => c.id === p.id.slice(6));
    return p.questions.length + " 题　" + (c?.definition ?? "");
  };
  const plan = () => (selected()!.id.includes(":") ? takeQuestions(selected()!, amount()) : selected()!);
  return (
    <View testID="practice-builder" style={{ gap: compact() ? t.gap.paragraph : t.gap.block }}>
      <Heading title="自选练习" />
      <Selector
        id="scope"
        label="练习范围"
        items={groups.map((g) => g.title)}
        index={kind()}
        select={(i) => {
          kind.set(i);
          query.set("");
          limit.set(8);
          handle(i === 0 ? all : null);
        }}
      />
      <If
        when={selected()}
        else={
          <View style={{ gap: t.gap.inline }}>
            <If when={selectedGroup().items.length > 5}>
              <View class="flex-row">
                <SearchBox
                  id="scope-find"
                  placeholder={
                    selectedGroup().title === "知识点" ? "名称、别名或描述" : "搜索" + selectedGroup().title
                  }
                  label="筛选练习范围"
                  value={query()}
                  ready={() => {}}
                  submit={() => {
                    if (matches().length === 1) handle(matches()[0]);
                  }}
                  change={(v) => {
                    query.set(v);
                    limit.set(8);
                  }}
                />
              </View>
            </If>
            <Lines>
              <Each of={matches().slice(0, limit())} key={(p) => p.id}>
                {(p) => (
                  <Line
                    id={"scope-item-" + p().id}
                    title={planName(b, p())}
                    hint={describe(p())}
                    condensed={p().title.length < 36}
                    trailing
                    onPress={() => handle(p())}
                  />
                )}
              </Each>
            </Lines>
            <If when={limit() < matches().length}>
              <Action
                id="scope-more"
                label={"其余 " + (matches().length - limit()) + " 项"}
                onPress={() => limit.set(limit() + 16)}
              />
            </If>
            <If when={!matches().length}>
              <Note>没有找到相应的练习，换个关键词试试。</Note>
            </If>
          </View>
        }
      >
        {(item) => (
          <View style={{ gap: compact() ? t.gap.paragraph : t.gap.block }}>
            <If when={kind() !== 0}>
              <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
                <Text class="flex-1" style={{ ...type().heading, color: ink("title"), maxWidth: "100%" }}>
                  {planName(b, item())}
                </Text>
                <Action id="scope-change" label="重选" variant="secondary" onPress={() => handle(null)} />
              </View>
            </If>
            <If when={item().id.includes(":") && item().questions.length > 1}>
              <CountPicker
                limit={item().questions.length}
                value={amount()}
                set={(v) => amount.set(Math.max(1, Math.min(v, item().questions.length)))}
              />
            </If>
            <PracticeOffer
              book={props.book}
              hideTitle
              primaryRef={(ref) => {
                primary = ref;
              }}
              plan={plan()}
              start={props.start}
              drafts={props.drafts}
            />
          </View>
        )}
      </If>
    </View>
  );
}

function PendingExam(props: { home: Home; draft: Drill }) {
  const confirming = signal(false);
  const previous = lastExam(props.home.book, props.draft.plan, props.home.evidence);
  return (
    <View style={{ gap: t.gap.inline }}>
      <If
        when={confirming()}
        else={
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <If when={!!previous && !!props.home.reopen}>
              <Action
                id={"exam-result-" + props.draft.plan.id}
                label="上次结果"
                variant="secondary"
                onPress={() => props.home.reopen?.(previous!)}
              />
            </If>
            <Action
              id={"exam-discard-" + props.draft.plan.id}
              label="放弃本次"
              onPress={() => confirming.set(true)}
            />
          </View>
        }
      >
        <Note>放弃会清除本次未交的答卷，不计分。以前的成绩仍会保留。</Note>
        <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
          <Action
            id={"exam-keep-" + props.draft.plan.id}
            label="保留答卷"
            variant="secondary"
            onPress={() => confirming.set(false)}
          />
          <Action
            id={"exam-discard-confirm-" + props.draft.plan.id}
            label="确认放弃"
            onPress={() => props.home.abandon?.(props.draft.id)}
          />
        </View>
      </If>
    </View>
  );
}

export function PracticeHome(props: Home) {
  const more = signal(false);
  const fullSet = practiceScope(props.book, props.evidence).all;
  const showDrafts = signal(false);
  const done = (d: Drill) => d.answers.length === d.questions.length && d.questions.every(isRubric);
  const live = () => props.drafts.filter((d) => !done(d));
  const checkedDrafts = () => props.drafts.filter(done);
  const previousDrafts = signal(false);
  const keep = signal(0);
  const exams = computed(() =>
    props.book.plans.filter((p) => p.mode === "exam" && !props.drafts.some((d) => sameDrill(d, p, "exam"))),
  );
  const plans = computed(() => {
    const choices = props.book.plans
      .filter((p) => p.mode !== "exam")
      .sort((a, b) => Number(!!b.review) - Number(!!a.review));
    if (!choices.length && fullSet.questions.length)
      choices.push(takeQuestions(fullSet, Math.min(fullSet.questions.length, 5)));
    const mistakes = mistakePlan(props.book, props.evidence);
    if (mistakes) choices.push({ ...mistakes, title: "重练独立练习错题" });
    if (choices.length > 3) choices.splice(mistakes ? 2 : 3, choices.length - 3);
    return choices.filter(
      (plan) =>
        !(["free", "daily"] as const).every((mode) => props.drafts.some((d) => sameDrill(d, plan, mode))),
    );
  });
  const active = () =>
    Math.max(
      0,
      plans().findIndex((p) => p.id === props.filter),
    );
  return (
    <View testID="practice-home" style={{ gap: t.gap.section }}>
      <Heading title="练习" />
      <If when={live().length > 0}>
        <View style={{ gap: t.gap.block }}>
          <Each of={showDrafts() ? live() : live().slice(0, 2)} key={(d) => d.id}>
            {(draft, i) => (
              <View style={{ gap: t.gap.inline }} class="w-full items-start">
                <Text
                  class="w-full"
                  role="header"
                  style={{ ...type().heading, color: ink("title"), maxWidth: "100%" }}
                >
                  {planName(props.book, draft().plan)}
                </Text>
                <Note>{modeName(draft()) + "　" + completion(draft())}</Note>
                <If
                  when={props.drafts.some(
                    (other) =>
                      other.id !== draft().id &&
                      other.plan.title === draft().plan.title &&
                      other.mode === draft().mode &&
                      !draft().exam,
                  )}
                >
                  <Text style={{ ...t.type.nav, color: ink("body"), numberOfLines: 2 }}>
                    {"第 " + (draft().index + 1) + " 题　" + draft().questions[draft().index].prompt}
                  </Text>
                </If>
                <If when={aid(draft())}>
                  <Note>{aid(draft())}</Note>
                </If>
                <If
                  when={
                    !checked(draft()) &&
                    answered(draft()) &&
                    !draft().exam &&
                    (!draft().work ||
                      draft().work!.values.some(
                        (v) => v !== null && v !== "" && (!Array.isArray(v) || v.length > 0),
                      ))
                  }
                >
                  <Text
                    class="w-full"
                    style={{ ...t.type.nav, color: ink("secondary"), maxWidth: "100%", numberOfLines: 3 }}
                  >
                    {isRubric(draft().questions[draft().index])
                      ? "核对草稿，尚未提交　" + responseLabel(draft().questions[draft().index], draft())
                      : draft().work?.locks.length
                        ? "前 " +
                          draft().work!.locks.length +
                          " 步已锁定，继续第 " +
                          (draft().work!.locks.length + 1) +
                          " 步"
                        : draft().questions[draft().index]?.parts?.[0]?.kind === "recall"
                          ? ((draft().work?.values[0] as Reflection | null)?.revealed
                              ? "已展开参考，待确认"
                              : "草稿可编辑") +
                            "　" +
                            responseLabel(draft().questions[draft().index], draft())
                          : draft().questions[draft().index]?.parts?.[0]?.kind === "self-assess"
                            ? "还未提交　" +
                              selfDescription(
                                draft().questions[draft().index].parts?.[0],
                                Number(draft().work?.values[0]),
                              )
                            : "已填「" +
                              responseLabel(draft().questions[draft().index], draft()) +
                              "」，还未提交"}
                  </Text>
                </If>
                <Action
                  id={i() ? "practice-resume-" + i() : "practice-resume"}
                  variant={i() ? "secondary" : "primary"}
                  icon="next"
                  label={
                    draft().summary
                      ? "查看小结"
                      : checked(draft())
                        ? "查看第 " + (draft().index + 1) + " 题反馈"
                        : "继续" + modeName(draft())
                  }
                  accessibilityLabel={
                    modeName(draft()) +
                    "，" +
                    draft().plan.title +
                    "，第 " +
                    (draft().index + 1) +
                    " 题，" +
                    (draft().summary ? "查看小结" : checked(draft()) ? "查看反馈" : "继续")
                  }
                  onPress={() => props.start(draft().plan, draft().mode)}
                />
                <If when={!!draft().exam && !draft().summary && !!props.abandon}>
                  <PendingExam home={props} draft={draft()} />
                </If>
              </View>
            )}
          </Each>
          <If when={live().length > 2}>
            <Action
              id="practice-more"
              label={showDrafts() ? "收起" : "另外 " + (live().length - 2) + " 组未完成"}
              expanded={showDrafts()}
              onPress={() => showDrafts.set(!showDrafts())}
            />
          </If>
        </View>
      </If>
      <View style={{ gap: t.gap.intro }}>
        <If
          when={plans().length > 0}
          else={
            <If when={!props.drafts.length && !exams().length}>
              <Note>这本教材暂无独立练习。</Note>
            </If>
          }
        >
          <View style={{ gap: t.gap.paragraph }}>
            <If when={live().length > 0}>
              <Text role="header" style={{ ...t.type.control, color: ink("secondary") }}>
                新练习
              </Text>
            </If>
            <If when={plans().length > 1}>
              <Text role="header" style={{ ...type().heading, color: ink("title"), maxWidth: "100%" }}>
                选择题组
              </Text>
              <Each
                of={[
                  plans()
                    .map((p) => p.id)
                    .join(" "),
                ]}
                key={(id) => id}
              >
                {() => {
                  const choices = plans().map((p) => planName(props.book, p));
                  return (
                    <ChoiceList
                      id="practice-filter"
                      prompt="选择题组"
                      options={choices}
                      value={active()}
                      onSelect={(i) => props.onFilter(plans()[i].id)}
                    />
                  );
                }}
              </Each>
            </If>
            <PracticeOffer
              book={props.book}
              plan={plans()[active()]}
              onlyNew
              drafts={props.drafts}
              secondary={live().length > 0}
              hideTitle={plans().length > 1}
              start={props.start}
            />
          </View>
        </If>
        <If when={fullSet.questions.length > 0}>
          <Lines>
            <Line
              id="customize"
              title="自选练习"
              hint="按章节、知识点或题组选择"
              trailing
              onPress={props.customize}
            />
          </Lines>
        </If>
      </View>
      <If when={props.latestDaily}>
        {(d) => (
          <Lines>
            <Line
              id="daily-history"
              title="最近日常小结"
              hint={d().plan.title + "　" + d().questions.length + " 题"}
              trailing
              onPress={() => props.reviewDaily?.()}
            />
          </Lines>
        )}
      </If>
      <Each of={more() ? exams() : exams().slice(0, 2)} key={(p) => p.id}>
        {(plan) => (
          <ExamOffer
            book={props.book}
            plan={plan()}
            drafts={props.drafts}
            start={props.start}
            previous={lastExam(props.book, plan(), props.evidence)}
            reopen={props.reopen}
          />
        )}
      </Each>
      <If when={exams().length > 2}>
        <Action
          id="exam-more"
          label={more() ? "收起" : "另外 " + (exams().length - 2) + " 场考试"}
          expanded={more()}
          onPress={() => more.set(!more())}
        />
      </If>
      <If when={checkedDrafts().length}>
        <View style={{ gap: t.gap.inline }}>
          <Action
            id="past-checks"
            label={(previousDrafts() ? "收起" : "查看") + "已核对的练习（" + checkedDrafts().length + "）"}
            expanded={previousDrafts()}
            onPress={() => previousDrafts.set(!previousDrafts())}
          />
          <If when={previousDrafts()}>
            <Lines>
              <Each of={checkedDrafts()} key={(d) => d.id}>
                {(d, i) => (
                  <Line
                    id={"past-check-" + i()}
                    title={d().plan.title}
                    hint={
                      modeName(d()) +
                      "　" +
                      (d().summary ? "查看小结" : "查看反馈") +
                      "　" +
                      ((d().answers.at(-1)?.work?.values[0] as Reflection)?.text?.slice(0, 24) ?? "")
                    }
                    trailing
                    onPress={() => props.start(d().plan, d().mode)}
                  />
                )}
              </Each>
            </Lines>
          </If>
        </View>
      </If>
      <RubricHistory host={props} evidence={props.evidence} />
      <If when={!!props.history?.length}>
        <View style={{ gap: t.gap.inline }}>
          <Action
            id="free-history"
            label={keep() ? "收起自由练习记录" : "自由练习记录（" + props.history!.length + "）"}
            expanded={!!keep()}
            onPress={() => keep.set(keep() ? 0 : 8)}
          />
          <If when={!!keep()}>
            <Lines>
              <Each of={props.history!.slice(0, keep())} key={(d) => d.id}>
                {(d, i) => (
                  <Line
                    id={"free-history-" + i()}
                    title={d().plan.title}
                    trailing
                    hint={
                      historyDate(d()) +
                      "　" +
                      d().answers.length +
                      " 题" +
                      (d().answers.some((a) => !!a.skippedWork) ? "，含未完成的试答" : "")
                    }
                    onPress={() => props.reviewFree?.(d().id)}
                  />
                )}
              </Each>
            </Lines>
            <If when={keep() < props.history!.length}>
              <Action id="free-older" label="更早的记录" onPress={() => keep.set(keep() + 8)} />
            </If>
          </If>
        </View>
      </If>
    </View>
  );
}

function historyDate(d: Drill) {
  const date = new Date(d.answers.at(-1)!.at);
  const pad = (x: number) => String(x).padStart(2, "0");
  return (
    date.getFullYear() +
    " 年 " +
    (date.getMonth() + 1) +
    " 月 " +
    date.getDate() +
    " 日 " +
    pad(date.getHours()) +
    ":" +
    pad(date.getMinutes())
  );
}
const narrowHeight = () => windowSize().height - keyboardFrame().height < t.window.short;
const measure = () => ({
  maxWidth: t.container.sequence + 2 * inset(),
  paddingHorizontal: inset(),
});

function Progress(props: { draft: Drill; pause: () => void }) {
  const reviewing = () => !!props.draft.exam && props.draft.exam.stage !== "answer";
  const position = () => (reviewing() ? "已答 " + completed(props.draft) : String(props.draft.index + 1));
  return (
    <View
      class="w-full self-center flex-row items-center"
      style={{ ...measure(), minHeight: t.component.toolbar.height, gap: t.gap.intro }}
    >
      <Action id="drill-pause" icon="back" label="暂停" hint="保留进度，返回练习页" onPress={props.pause} />
      <View
        testID="drill-progress"
        class="flex-row flex-1"
        style={{ gap: t.gap.label }}
        accessible
        role="progressbar"
        accessibilityLabel="作答进度"
        accessibilityValue={{ min: 0, now: completed(props.draft), max: props.draft.questions.length }}
      >
        <Each of={props.draft.plan.questions}>
          {(_, i) => (
            <View
              class="flex-1 rounded-full"
              style={{
                height: t.space[4],
                backgroundColor: ink(solved(props.draft, i()) ? "action" : "pressed"),
                transitionProperty: "background-color",
                transitionDuration: reduced() ? t.motion.reduced : t.motion.fast,
              }}
            />
          )}
        </Each>
      </View>
      <Text
        testID="drill-number"
        style={{ ...t.type.control, fontVariant: "tabular-nums", color: ink("body") }}
        accessibilityLabel={
          (reviewing() ? position() : "第 " + position()) + " 题，共 " + props.draft.questions.length + " 题"
        }
      >
        {position()} / {props.draft.questions.length}
      </Text>
    </View>
  );
}

function reveal(node: ViewRef) {
  node.reveal({ vertical: "nearest", animated: !reduced() });
}

function restoreAction(screen: Pick<Screen, "takeFocus">, id: string, node: ViewRef) {
  if (!screen.takeFocus?.(id) || inputModality() !== "keyboard") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      node.focus();
      node.reveal({ vertical: "nearest", animated: false });
    }),
  );
}
// The question anchor is the fallback for a general explanation. For
// partial credit use the actual missed target, resolving its objective owner.
export function lessonLinks(book: Book, question: Question, answer?: Answer) {
  const sections = book.lectures.flatMap((l) =>
    l.sections.map((s) => ({ lecture: l.id, anchor: s.anchor, teaches: s.teaches })),
  );
  const results = answer?.results?.filter((r) => objective(r) && !r.correct);
  const topics = [...new Set(results?.map((r) => r.target) ?? [])];
  const links: { lecture: string; anchor: string; title: string }[] = [];
  for (const target of topics) {
    const concept = book.concepts.find((c) => c.id === target || c.objectives?.includes(target));
    if (!concept) continue;
    const choices = sections.filter((s) => s.teaches.includes(concept.id));
    const section =
      choices.find((s) => s.lecture === question.lecture && s.anchor === question.anchor) ??
      choices.find((s) => s.lecture === question.lecture) ??
      choices[0];
    if (!section || links.some((l) => l.lecture === section.lecture && l.anchor === section.anchor)) continue;
    links.push({ lecture: section.lecture, anchor: section.anchor, title: concept.title });
  }
  return links.length
    ? links
    : [{ lecture: question.lecture, anchor: question.anchor, title: topic(book, question, answer) }];
}
function ReviewLinks(props: {
  id: string;
  book: Book;
  question: Question;
  answer?: Answer;
  screen: Pick<Screen, "review" | "takeFocus">;
  single?: boolean;
  trail?: ReturnType<typeof recapTrail>;
}) {
  const links = lessonLinks(props.book, props.question, props.answer);
  return (
    <>
      {links.map((link, i) => {
        const id = props.id + (i ? "-" + i : "");
        return (
          <Action
            id={id}
            icon="next"
            buttonRef={(n) => {
              props.trail?.refs.set("link-" + i, n);
              restoreAction(props.screen, id, n);
            }}
            onFocusIn={() => props.trail?.focus("link-" + i, true)}
            onFocusOut={() => props.trail?.focus("link-" + i, false)}
            label={props.single && links.length === 1 ? "回顾讲义" : "回顾「" + link.title + "」"}
            onPress={() => props.screen.review(link.lecture, link.anchor, id)}
          />
        );
      })}
    </>
  );
}
function Feedback(props: {
  takeFocus?: Screen["takeFocus"];
  host: RevisionHost;
  change: Screen["change"];
  q: Question;
  draft: Drill;
  review: Screen["review"];
}) {
  const choice = () => props.draft.choice!;
  const answer = () => responseLabel(props.q);
  const correct = () => props.draft.answers[props.draft.index]?.correct;
  const reason = () => {
    if (props.q.parts) {
      const results = props.draft.answers[props.draft.index]?.results ?? [];
      const missed = results.filter((v) => objective(v) && !v.correct);
      if (results.length === 1 && props.q.parts[0].kind === "match") {
        const count = results[0].possible - results[0].earned;
        return count ? "有 " + count + " 对配错了。" : "全部配对正确。";
      }
      if (results.length === 1 && ["classify", "place", "mark", "connect"].includes(props.q.parts[0].kind))
        return missed.length ? "请按上面的标注核对。" : "答对了。";
      if (missed.length)
        return results.length === 1
          ? "再看看上面的参考答案。"
          : "请复习第 " + missed.map((v) => v.part + 1).join("、") + " 项。";
      if (isRubric(props.q)) return "已保存核对。修订后另存，原稿保留。";
      if (results.some((v) => v.source === "review")) return "已完成对照。";
      if (results.some((v) => v.source === "self"))
        return props.q.parts?.[0].kind === "self-assess"
          ? "自评已保存。"
          : "自评已保存，可对照要点再复述一次。";
      return results.length === 1 ? "答对了。" : "各项都答对了。";
    }
    return props.q.feedback[choice()];
  };
  const expanded = () => !!props.draft.explanation;
  return (
    <View
      testID="drill-feedback"
      style={{ gap: t.gap.inline }}
      ref={(n) => {
        const results = props.draft.answers[props.draft.index]?.results;
        // A single scored answer scrolls to its own verdict, above the explanation.
        if (isRubric(props.q) || (results?.length === 1 && objective(results[0]))) return;
        if (!results || !results.some((v) => objective(v) && !v.correct)) reveal(n);
      }}
      accessibilityLiveRegion="polite"
    >
      <If when={!props.q.parts && !correct()}>
        <Text style={{ ...t.type.navSelected, color: ink("success") }}>{"正确答案　" + answer()}</Text>
      </If>
      <Text
        testID="drill-reason"
        role="status"
        accessibilityLabel={
          props.q.parts
            ? reason()
            : (correct() ? "答对了。" : "回答错误，正确答案是" + answer() + "。") + reason()
        }
        style={{ ...type().body, color: ink("body") }}
      >
        {reason()}
      </Text>
      <View
        class="flex-row items-center flex-wrap"
        style={{ gap: t.gap.inline, marginLeft: isRubric(props.q) ? 0 : -t.component.control.padX }}
      >
        <If when={isRubric(props.q)}>
          <Revise id="drill-revise" host={props.host} answer={props.draft.answers[props.draft.index].id} />
        </If>
        <If when={addsExplanation(props.q)}>
          <Action
            id="drill-why"
            label={expanded() ? "收起解析" : "展开解析"}
            expanded={expanded()}
            onPress={() => props.change({ ...props.draft, explanation: !expanded() })}
          />
        </If>
        <ReviewLinks
          id="drill-review"
          screen={props}
          book={props.host.book}
          question={props.q}
          answer={props.draft.answers[props.draft.index]}
          single
        />
      </View>
      <If when={expanded()}>
        <Text ref={reveal} testID="drill-explanation" style={{ ...type().body, color: ink("body") }}>
          {props.q.explanation}
        </Text>
      </If>
    </View>
  );
}

// Give short Chinese clauses a chance to wrap together. Keep a single heading
// for assistive technology and let long clauses reflow at the reader's font size.
function QuestionTitle(props: { text: string }) {
  const split = () => props.text.lastIndexOf("。") + 1;
  return (
    <View
      testID="drill-prompt"
      role="header"
      accessible
      accessibilityLabel={props.text}
      style={{ gap: t.gap.inline }}
    >
      <If when={split() > 0}>
        <Text class="text-pretty" accessible={false} style={{ ...type().body, color: ink("body") }}>
          {props.text.slice(0, split())}
        </Text>
      </If>
      <View class="flex-row flex-wrap">
        {props.text
          .slice(split())
          .split(/(?<=，)/)
          .map((phrase) => (
            <Text
              accessible={false}
              style={{
                ...type().heading,
                fontWeight: t.weight.strong,
                color: ink("title"),
                maxWidth: "100%",
              }}
            >
              {phrase}
            </Text>
          ))}
      </View>
    </View>
  );
}

function QuestionPane(props: {
  editSequence: (value: boolean) => void;
  composition: (value: boolean) => void;
  screen: Screen;
  question: Question;
  register: (i: number, node: ViewRef) => void;
  input: (i: number, node: ViewRef) => void;
  focusCommit: () => void;
  hasFocus: () => boolean;
  feedback: () => void;
}) {
  const state = () => props.screen.draft;
  const q = () => props.question;
  // This pane has one identity per presented item. Later checks may animate, restored checks never do.
  const restored = checked(state());
  let scroll: ScrollRef,
    top = 0,
    height = 0;
  function scrollPage(dir: number) {
    if (dir === Infinity) scroll.scrollToEnd({ animated: false });
    else
      scroll.scrollTo({
        y: Math.max(
          0,
          top + dir * Math.max(t.space[48], height - Math.ceil(t.type.regular.body.lineHeight * fontScale())),
        ),
        animated: false,
      });
  }
  effect(() => {
    if (!checked(state()) && !(props.question.parts?.[0]?.kind === "reveal" && state().work?.values[0]))
      return;
    return keymap.bind(
      {
        pagedown: () => scrollPage(1),
        pageup: () => scrollPage(-1),
        home: () => scrollPage(-Infinity),
        end: () => scrollPage(Infinity),
      },
      { when: "notEditing", repeat: true },
    );
  });
  const showHint = signal(state().hint);
  const review = !!reviewLabel(props.question.parts?.[0]);
  const consulted = () => compared(q().parts?.[0], state().work?.values[0]);
  const showAnswer = signal(state().peek && !review);
  function hint() {
    showHint.set(!showHint());
    if (!state().hint) props.screen.change({ ...state(), hint: true });
  }
  function peek() {
    showAnswer.set(!showAnswer());
    if (!state().peek && state().mode === "free") props.screen.change({ ...state(), peek: true });
  }
  function choose(choice: number) {
    if (!checked(state())) {
      props.screen.change({ ...state(), choice });
      if (inputModality() === "pointer") props.focusCommit();
    }
  }
  const options: ViewRef[] = [];
  if (!props.question.parts)
    effect(() => {
      // Until a control has focus, arrows are the keyboard entry point.
      // Inside the task only the focused radio group may change the choice.
      if (props.hasFocus() || checked(state())) return;
      function move(direction: number) {
        if (props.hasFocus()) return;
        const n = q().options!.length;
        const next = ((state().choice ?? (direction > 0 ? -1 : 0)) + n + direction) % n;
        choose(next);
        options[next]?.reveal({ vertical: "nearest", animated: false });
      }
      return keymap.bind({ down: () => move(1), up: () => move(-1) }, { when: "notEditing" });
    });
  return (
    <Scroll
      testID="drill-scroll"
      ref={(n) => {
        scroll = n;
      }}
      onLayout={(e) => {
        height = e.bounds.size.height;
      }}
      onScroll={(e) => {
        top = e.offset.y;
      }}
      class="flex-1"
      fadingEdgeLength={t.space[12]}
      keyboardShouldPersistTaps="handled"
    >
      <View
        class="w-full self-center"
        style={{
          ...measure(),
          paddingTop: narrowHeight() ? t.gap.inline : compact() ? t.gap.block : t.gap.assessment,
          paddingBottom: t.gap.block,
          gap: compact() || narrowHeight() ? t.gap.paragraph : t.gap.block,
        }}
      >
        <View style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.control, color: ink("secondary") }}>
            {(state().mode === "free" ? "自由练习，不计分" : modeName(state())) +
              (narrowHeight() && !checked(state()) && !q().parts
                ? "　单选，共 " + q().options!.length + " 项"
                : "") +
              (state().peek ? "　看过答案" : state().hint ? "　用过提示" : "")}
          </Text>
          <If when={rubricOrigin(state().plan.id)}>
            <Note>{state().plan.title + (checked(state()) ? "，已另存。" : "，保存时另存。")}</Note>
          </If>
          <If when={state().mode !== "free" && !!reviewLabel(q().parts?.[0])}>
            <Note>仅记录本次练习，不作客观评分。</Note>
          </If>
          <If when={seen(state()) && !reviewLabel(q().parts?.[0])}>
            <Note>已看过答案。完成含这道题的练习后可重新测评。若随文题仍显示答案，先点「再次测评」。</Note>
          </If>
          <If
            when={
              !state().exam && !checked(state()) ? props.screen.exposureNote?.(q(), state().id) : undefined
            }
          >
            {(text) => (
              <HelpNotice
                text={text()}
                full={() => props.screen.exposureNote?.(q(), state().id, true) ?? text()}
              />
            )}
          </If>
          <QuestionTitle text={q().prompt} />
          <If when={!!state().exam && (q().parts?.length ?? 0) > 1}>
            <Note>
              {"已答 " +
                q().parts!.filter((p, i) => validReply(p, state().work?.values[i] ?? null)).length +
                " / " +
                q().parts!.length +
                " 项"}
            </Note>
          </If>
        </View>
        <If
          when={q().parts}
          else={
            <ChoiceList
              id="drill-choice"
              optionRef={(index, node) => {
                options[index] = node;
              }}
              prompt={q().prompt}
              options={q().options!}
              value={state().choice}
              silent={restored}
              previewIndex={!checked(state()) && showAnswer() ? q().correct : undefined}
              correctIndex={checked(state()) ? q().correct : undefined}
              onSelect={choose}
            />
          }
        >
          <ResponseEditor
            editSequence={props.editSequence}
            composition={props.composition}
            id="drill"
            register={props.register}
            input={props.input}
            control={props.input}
            follow
            question={q() as Composite}
            work={state().work}
            checked={checked(state())}
            preview={!checked(state()) && showAnswer()}
            silent={restored}
            exam={!!state().exam}
            change={(work) => {
              const d = { ...state(), work };
              if (!d.exam && q().timing === "immediate") {
                const result = submit(d);
                props.feedback();
                props.screen.change(result.state, result.event);
              } else props.screen.change(d);
            }}
          />
        </If>
        <If when={!checked(state()) && !state().exam && !consulted()}>
          <View style={{ gap: t.gap.inline }}>
            <View
              class="flex-row flex-wrap items-center justify-between"
              style={{ gap: t.gap.label, marginLeft: -t.component.control.padX }}
            >
              <Action
                id="drill-hint"
                label={showHint() ? "收起提示" : "给我提示"}
                onPress={hint}
                expanded={showHint()}
              />
              <If when={state().mode === "daily" && !state().hint}>
                <Note>使用提示会留下记录</Note>
              </If>
              <If when={state().mode === "free" && !review}>
                <Action
                  id="drill-peek"
                  label={showAnswer() ? "收起答案" : "查看答案"}
                  onPress={peek}
                  expanded={showAnswer()}
                />
              </If>
            </View>
            <If when={showHint()}>
              <Text
                ref={reveal}
                testID="drill-clue"
                accessibilityLiveRegion="polite"
                style={{ ...type().body, color: ink("body") }}
              >
                {q().hint}
              </Text>
            </If>
            <If when={showAnswer()}>
              <View ref={reveal} accessibilityLiveRegion="polite" style={{ gap: t.gap.label }}>
                <Text testID="drill-answer" style={{ ...t.type.navSelected, color: ink("success") }}>
                  {(q().parts ? "" : "正确答案是" + responseLabel(q()) + "。") +
                    (state().work
                      ? "可继续试答。跳过后，已填内容保留在自由练习记录中。"
                      : state().choice === null
                        ? "可试答，也可直接继续。"
                        : "已选答案，检查后继续。")}
                </Text>
                <If when={addsExplanation(q())}>
                  <Text style={{ ...type().body, color: ink("body") }}>{q().explanation}</Text>
                </If>
              </View>
            </If>
          </View>
        </If>
        <If when={checked(state())}>
          <Feedback
            host={props.screen}
            change={props.screen.change}
            q={q()}
            draft={state()}
            review={props.screen.review}
            takeFocus={props.screen.takeFocus}
          />
        </If>
      </View>
    </Scroll>
  );
}

function partName(q: Question, i: number) {
  const part = q.parts![i];
  if ("display" in part && part.display)
    return "第 " + (i + 1) + " 项　" + part.display.title + "　" + part.label;
  return part.label;
}
function topic(book: Book, question: Question, answer?: Answer) {
  const wrong = answer?.results?.filter((p) => !p.correct && objective(p));
  const targets = wrong?.length ? wrong.map((v) => v.target) : question.targets;
  const names = book.concepts
    .filter((c) => targets.some((id) => id === c.id || c.objectives?.includes(id)))
    .map((c) => c.title);
  if (wrong?.length && question.parts) {
    const labels = wrong.map((p) => partName(question, p.part));
    if (question.targets.length > 1 || question.parts.length > 1) return labels.join("、");
  }
  return names.join("、") || book.lectures.find((l) => l.id === question.lecture)?.title || "原题";
}

function selfReported(a: Answer) {
  return !!a.results?.some((r) => !objective(r));
}
function outcome(q: Question, a: Answer) {
  if (!answered(a)) return a.skippedWork ? "未完成" : "未作答";
  if (a.results?.[0]?.source === "review") return "已对照";
  if (selfReported(a)) return selfDescription(q.parts?.[0], a.results![0].earned);
  if (a.results?.length === 1 && a.results[0].possible > 1)
    return a.results[0].earned + " / " + a.results[0].possible + " 对正确";
  if (a.results && a.results.length > 1)
    return a.results.filter((r) => r.correct).length + " / " + a.results.length + " 项正确";
  return a.correct ? "答对" : "答错";
}
// A short Recipe may omit its teaching label. Its input instructions are
// useful at the control, but never identify what to study next.
function reviewName(book: Book, q: Question, i: number) {
  const label = q.parts![i].label;
  return ["选择一项", "选择所有符合条件的选项", "填写答案", "填写数值", "回忆后核对"].includes(label)
    ? topic(book, q)
    : partName(q, i);
}
function reviewFocus(book: Book, q: Question, a: Answer) {
  const part = a.results?.find((r) => objective(r) && !r.correct) ?? a.results?.find((r) => !r.correct);
  if (part && q.parts) {
    const p = q.parts[part.part];
    const raw = a.work?.values[part.part];
    if (typeof raw === "string" && p.kind === "text") return textDifference(p, raw) ?? p.reason;
    if (typeof raw === "string" && p.kind === "number" && numericContext(p, raw))
      return numericContext(p, raw) + "。" + p.reason;
    return p.kind === "recall"
      ? "再试一次「" + reviewName(book, q, part.part) + "」。" + p.reason
      : "先看「" + reviewName(book, q, part.part) + "」。" + p.reason;
  }
  if (q.parts || a.choice === null) return q.explanation;
  return "你选了「" + responseLabel(q, a) + "」。" + q.feedback[a.choice];
}
function Unfinished(props: { q: Question; answer: Answer }) {
  const values = props.answer.skippedWork?.values;
  return (
    <View selectable style={{ gap: t.gap.inline }}>
      <Label>保留的试答，未计分</Label>
      {props.q.parts?.map((p, i) => {
        const value = values?.[i];
        if (value === null || value === undefined) return <Note>{p.label + "　未作答"}</Note>;
        const text =
          (p.kind === "recall" || p.kind === "rubric") && typeof value === "object" && "text" in value
            ? value.text
            : typeof value === "string"
              ? value
              : display(p, value);
        return (
          <View style={{ gap: t.gap.label }}>
            <Label>{p.label}</Label>
            <Text style={{ ...type().body, color: ink("body") }}>{text || "尚未填写"}</Text>
          </View>
        );
      })}
    </View>
  );
}
// A native Tab skips a completely clipped child. Restore the semantic
// order across long explanations while leaving nested controls to NSH.
function recapTrail(screen: Screen) {
  const refs = new Map<string, ViewRef>();
  const focused = signal("");
  function focus(key: string, active: boolean) {
    if (active || focused() === key) focused.set(active ? key : "");
  }
  function move(key: string) {
    const node = refs.get(key);
    if (!node) return;
    node.reveal({ vertical: "start", animated: false });
    requestAnimationFrame(() => {
      if (inputModality() !== "keyboard" || node !== refs.get(key)) return;
      node.focus();
      requestAnimationFrame(() => node.reveal({ vertical: "start", animated: false }));
    });
  }
  effect(() => {
    const from = focused();
    if (!from) return;
    const d = screen.draft;
    const order: string[] = [];
    for (const [i, q] of d.questions.entries()) {
      order.push("row-" + i);
      if (d.detail !== i) continue;
      const a = d.answers[i];
      if (answered(a))
        q.parts?.forEach((p, j) => {
          order.push("part-" + j);
          // Text originals, revisions and material inspection have their
          // own Tab stops. Never take Tab past one of those.
          if (
            !["select", "number", "adjust", "sequence", "self-assess", "reveal"].includes(p.kind) ||
            ("display" in p && p.display) ||
            (typeof a.work?.values[j] === "string" && (a.work!.values[j] as string).length > 120)
          )
            order.push("");
        });
      lessonLinks(screen.book, q, a).forEach((_, j) => order.push("link-" + j));
    }
    const index = order.indexOf(from);
    if (index < 0) return;
    const keys: Record<string, () => void> = {};
    if (order[index - 1]) keys["shift+tab"] = () => move(order[index - 1]);
    if (order[index + 1]) keys.tab = () => move(order[index + 1]);
    if (Object.keys(keys).length)
      return keymap.bind(keys, { when: "notEditing", repeat: true, forFocus: true });
  });
  return { refs, focus };
}

function AnswerReview(props: { screen: Screen; index: number; trail: ReturnType<typeof recapTrail> }) {
  const question = () => props.screen.draft.questions[props.index];
  const answer = () => props.screen.draft.answers[props.index];
  const enter = reduced()
    ? undefined
    : createMotion({
        enter: { keyframes: { opacity: [0, 1] }, duration: t.motion.fast, easing: "easeOut" },
      });
  return (
    <View
      testID={"drill-detail-" + props.index}
      style={{ gap: t.gap.inline, opacity: enter?.opacity }}
      ref={(node) => {
        if (inputModality() !== "keyboard") reveal(node);
      }}
    >
      <Text class="text-pretty" style={{ ...type().body, color: ink("title") }}>
        {question().prompt}
      </Text>
      <If
        when={question().parts && answered(answer())}
        else={
          <>
            <If
              when={!answered(answer()) && !!answer().skippedWork}
              else={
                <Text style={{ ...t.type.control, color: ink("body") }}>
                  {!answered(answer()) ? "只看了答案" : "你的答案　" + responseLabel(question(), answer())}
                </Text>
              }
            >
              <Unfinished q={question()} answer={answer()} />
            </If>
            <If when={!answer().correct}>
              <If
                when={question().parts?.length}
                else={
                  <Text style={{ ...t.type.control, color: ink("success") }}>
                    参考答案　{responseLabel(question())}
                  </Text>
                }
              >
                <Label>参考答案</Label>
                {question().parts?.map((part, i) => (
                  <View style={{ gap: t.gap.label }}>
                    <Text style={{ ...t.type.control, color: ink("title") }}>
                      {i +
                        1 +
                        "　" +
                        part.label +
                        (part.kind === "number" ? "（" + (part.base ?? 10) + " 进制）" : "")}
                    </Text>
                    <Body>{display(part)}</Body>
                  </View>
                ))}
              </If>
              <If when={answer().choice !== null && question().feedback}>
                <Note>{question().feedback![answer().choice!]}</Note>
              </If>
            </If>
          </>
        }
      >
        <ResponseEditor
          id={"recap-" + props.index}
          register={(i, n) => props.trail.refs.set("part-" + i, n)}
          partFocus={(i, active) => props.trail.focus("part-" + i, active)}
          question={question() as Composite}
          checked
          work={answer().work}
          silent
          change={() => {}}
        />
      </If>
      <If when={addsExplanation(question())}>
        <Text style={{ ...type().body, color: ink("body") }}>{question().explanation}</Text>
      </If>
      <If when={isRubric(question()) && answered(answer())}>
        <Revise id={"recap-revise-" + props.index} host={props.screen} answer={answer().id} />
      </If>
      <View class="flex-row flex-wrap" style={{ gap: t.gap.label }}>
        <ReviewLinks
          id={"drill-source-" + props.index}
          trail={props.trail}
          screen={props.screen}
          book={props.screen.book}
          question={question()}
          answer={answer()}
        />
      </View>
    </View>
  );
}

function Summary(props: { screen: Screen }) {
  const state = () => props.screen.draft;
  const count = () => state().questions.length;
  const missed = () => state().questions.filter((_, i) => mistaken(state().answers[i]));
  const skips = () => state().answers.filter((a) => !answered(a)).length;
  const correction = () => state().answers.findIndex(mistaken);
  const first = () =>
    missed()[0] ?? state().questions.find((_, i) => state().answers[i].hint || state().answers[i].peek);
  const expanded = () => state().detail ?? -1;

  const outstanding = () => {
    if (state().mode !== "daily" || state().plan.id !== "practice:mistakes") return 0;
    const pending = mistakePlan(props.screen.book, props.screen.evidence ?? []);
    return pending?.questions.filter((id) => state().questions.some((q) => q.id === id)).length ?? 0;
  };
  const pending = computed(() => {
    if (!props.screen.continueHelp || (!outstanding() && !props.screen.corrections)) return;
    const ids = new Set(mistakePlan(props.screen.book, props.screen.evidence ?? [])?.questions);
    return activeHelpSource(
      props.screen.book,
      props.screen.drafts,
      state().questions.filter((q) => ids.has(q.id)),
      state().id,
    );
  });
  const caution = () =>
    "还有 " +
    outstanding() +
    " 道待独立订正。" +
    (state().answers.some((a) => a.correct && (a.hint || a.seenAnswer))
      ? "用过提示或看过答案的题，需要再独立答对一次。"
      : "");
  const trail = recapTrail(props.screen);
  function expand(i: number) {
    const keyboard = inputModality() === "keyboard";
    const opening = expanded() !== i;
    props.screen.change({ ...state(), detail: opening ? i : undefined });
    if (keyboard)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const button = trail.refs.get("row-" + i);
          button?.reveal({ vertical: "start", animated: false });
          button?.focus();
        }),
      );
  }
  const conflict = (i: number) => i >= 0 && !!props.screen.disclosure?.(state().questions[i]);
  const originals = missed().length ? missed() : state().questions;
  const variants = transferItems(props.screen.book, originals, state().questions);
  const related = variants.some(
    (item) =>
      !item.instance &&
      !props.screen.book.plans.some(
        (p) => p.review?.variant === item.id && originals.some((q) => q.id === p.review?.missed),
      ) &&
      !item.targets.every((target) => props.screen.book.concepts.some((c) => c.objectives?.includes(target))),
  );
  const variantNote =
    [
      ...new Set(
        variants.map((q) =>
          q.parts?.length === 1 && q.parts[0].label
            ? reviewName(props.screen.book, q, 0)
            : topic(props.screen.book, q),
        ),
      ),
    ]
      .slice(0, 3)
      .join("、") + (variants.length > 3 ? "等" : "");
  const unfinished = () => state().answers.some((a) => !!a.skippedWork);
  const surveys = () => state().answers.filter(selfReported).length;
  function surveyScore() {
    const objective = count() - skips() - surveys();
    const right = state().answers.filter((a) => !selfReported(a) && a.correct).length;
    return (
      (objective ? "客观题答对 " + right + " / " + objective + " 题，另有 " : "") +
      [
        state().answers.filter((a) => a.results?.[0]?.source === "self").length,
        state().answers.filter((a) => a.results?.[0]?.source === "review").length,
      ]
        .map((n, i) => (n ? n + (i ? " 题完成对照" : " 题自评") : ""))
        .filter(Boolean)
        .join("，") +
      "。" +
      (skips() ? skips() + (unfinished() ? " 题未完成。" : " 题未作答。") : "")
    );
  }
  function retry(similar = false) {
    const items = similar ? variants : originals;
    const plan = {
      id: similar ? "retry:similar" : "retry:original",
      title: similar ? (related ? "相关练习" : "同类练习") : missed().length ? "重做错题" : "重做原题",
      questions: items.map((q) => q.id),
    };
    const next = makeDrill(props.screen.book, plan, "free");
    next.questions = items;
    props.screen.change(next);
  }
  return (
    <Scroll testID="drill-summary" class="flex-1" fadingEdgeLength={t.space[12]}>
      <View
        class="w-full self-center"
        style={{
          ...measure(),
          gap: t.gap.section,
          paddingTop: compact() || narrowHeight() ? t.gap.block : t.gap.assessment,
          paddingBottom: t.gap.block,
        }}
      >
        <View style={{ gap: t.gap.inline }}>
          <Heading title={state().exam ? "考试结果" : "练习小结"} label={state().plan.title} />
          <Text role="summary" testID="drill-score" style={{ ...type().body, color: ink("body") }}>
            {count() === 1 && conflict(0)
              ? "这道题正在作答，成绩与解析一同收起。"
              : surveys()
                ? surveyScore()
                : skips() === count()
                  ? unfinished()
                    ? count() + " 题查看答案后未完成。"
                    : "只看了 " + count() + " 题答案，未作答。"
                  : skips()
                    ? "共 " +
                      count() +
                      " 题，答对 " +
                      (count() - skips() - missed().length) +
                      " 题，" +
                      (missed().length ? "答错 " + missed().length + " 题，" : "") +
                      skips() +
                      (unfinished() ? " 题未完成。" : " 题只看了答案。")
                    : count() + " 题中答对 " + (count() - missed().length) + " 题。"}
          </Text>
          <Note>
            {props.screen.temporary
              ? "仅本次临时阅读有效，退出后不保留作答和掌握度。"
              : state().mode === "free"
                ? "本次为自由练习，不计入掌握度。"
                : surveys()
                  ? "自评和对照单独记录，不计入客观答对数。"
                  : "本次" + modeName(state()) + "已计入掌握度。"}
          </Note>
          <If when={outstanding() > 0}>
            <Note>{caution()}</Note>
          </If>
          <If when={correction() >= 0 && expanded() !== correction() && !conflict(correction())}>
            <Text style={{ ...type().body, color: ink("body") }}>
              {"第 " +
                (correction() + 1) +
                " 题　" +
                reviewFocus(props.screen.book, first()!, state().answers[correction()])}
            </Text>
          </If>
          <If when={expanded() < 0 && !conflict(correction()) ? first() : undefined}>
            {(question) => (
              <View
                class="flex-row flex-wrap"
                style={{ gap: t.gap.label, marginLeft: -t.component.control.padX }}
              >
                <ReviewLinks
                  id="drill-suggestion"
                  screen={props.screen}
                  book={props.screen.book}
                  question={question()}
                  answer={state().answers[correction()]}
                />
              </View>
            )}
          </If>
        </View>
        <If when={pending()}>
          {(source) => (
            <ResumeSource source={source()} resume={() => props.screen.continueHelp?.(source().id)} />
          )}
        </If>
        <If when={!!props.screen.corrections && !pending()}>
          <View style={{ gap: t.gap.label }} class="items-start">
            <Label>日常练习，计入掌握度</Label>
            <Action
              id="daily-correction"
              label={"独立订正 " + props.screen.corrections + " 道错题"}
              variant="primary"
              onPress={() => props.screen.correctMistakes?.()}
            />
          </View>
        </If>
        <View style={{ gap: t.gap.label }}>
          <Label>自由重练，不计入掌握度</Label>
          <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.intro }}>
            <Action
              id="drill-retry"
              variant={missed().length && !props.screen.corrections ? "primary" : "secondary"}
              icon="reset"
              label={missed().length ? "重做 " + missed().length + " 道错题" : "重做全部 " + count() + " 题"}
              onPress={() => retry()}
            />
            <If when={variants.length > 0}>
              <Action
                id="drill-transfer"
                label={(related ? "相关练习" : "换题再练") + "（" + variants.length + " 题）"}
                onPress={() => retry(true)}
                variant="secondary"
              />
            </If>
          </View>
          <If when={!!variants.length}>
            <Note>{(related ? "相关练习" : "换题再练") + "会练到" + variantNote + "。"}</Note>
          </If>
        </View>
        <View style={{ gap: t.gap.inline }}>
          {state().answers.map((answer, i) => (
            <View style={{ gap: t.gap.inline }}>
              <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
                <View class="flex-1" style={{ gap: t.gap.label }}>
                  <Text style={{ ...type().body, fontWeight: t.weight.medium, color: ink("title") }}>
                    {i + 1}　{topic(props.screen.book, state().questions[i], answer)}
                  </Text>
                  <Text style={{ numberOfLines: 2, ...t.type.nav, color: ink("secondary") }}>
                    {state().questions[i].prompt}
                  </Text>
                  <View class="flex-row items-center" style={{ gap: t.gap.label }}>
                    <If when={!conflict(i)}>
                      <If when={answered(answer) && !selfReported(answer)}>
                        <View style={{ width: t.component.icon.size, height: t.component.icon.size }}>
                          <Mark id={"result-" + i} correct={answer.correct} chosen={false} />
                        </View>
                      </If>
                      <Text
                        style={{
                          ...t.type.nav,
                          flexShrink: 1,
                          color: ink(
                            !answered(answer) || selfReported(answer)
                              ? "secondary"
                              : answer.correct
                                ? "success"
                                : "error",
                          ),
                        }}
                      >
                        {outcome(state().questions[i], answer)}
                        {(answer.peek || answer.seenAnswer) &&
                        !isRubric(state().questions[i]) &&
                        state().questions[i].parts?.[0]?.kind !== "reveal" &&
                        state().questions[i].parts?.[0]?.kind !== "self-assess"
                          ? "，看过答案"
                          : answer.hint
                            ? "，用过提示"
                            : ""}
                      </Text>
                    </If>
                  </View>
                </View>
                <Action
                  id={"drill-result-" + i}
                  buttonRef={(n) => {
                    trail.refs.set("row-" + i, n);
                  }}
                  onFocusIn={() => trail.focus("row-" + i, true)}
                  onFocusOut={() => trail.focus("row-" + i, false)}
                  label={expanded() === i ? "收起" : "题目与解析"}
                  hint={"第 " + (i + 1) + " 题"}
                  accessibilityLabel={
                    (expanded() === i ? "收起" : "查看") +
                    "第 " +
                    (i + 1) +
                    " 题，" +
                    (conflict(i)
                      ? "判定已收起"
                      : !answered(answer)
                        ? answer.skippedWork
                          ? "未完成"
                          : "只看答案"
                        : outcome(state().questions[i], answer)) +
                    "，题目与解析，" +
                    topic(props.screen.book, state().questions[i], answer)
                  }
                  expanded={expanded() === i}
                  onPress={() => expand(i)}
                />
              </View>
              <If when={expanded() !== i && conflict(i)}>
                <Note>这道题正在作答。展开解析后，当前作答会记为看过答案。</Note>
              </If>
              <If when={expanded() === i}>
                <AnswerReview screen={props.screen} index={i} trail={trail} />
              </If>
            </View>
          ))}
        </View>
      </View>
    </Scroll>
  );
}

function ExamReview(props: { screen: Screen; returnTo?: number; edit: (index: number) => void }) {
  const d = () => props.screen.draft;
  const missing = () => d().questions.length - completed(d());
  const confirm = () => d().exam?.stage === "confirm";
  const helped = () =>
    d().questions.flatMap((q, i) =>
      d().revealed?.includes(q.id) || d().hinted?.includes(q.id) ? [i + 1] : [],
    );
  function restoreRow(index: number, node: ViewRef) {
    if (index !== props.returnTo) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (d().exam?.stage === "review") node.reveal({ vertical: "start", animated: false });
      }),
    );
  }
  return (
    <Scroll class="flex-1" testID="exam-review">
      <View
        class="w-full self-center"
        style={{ ...measure(), paddingVertical: t.gap.block, gap: t.gap.block }}
      >
        <Heading label={d().plan.title} title={confirm() ? "确认交卷？" : "检查全卷"} />
        <If when={confirm() && d().questions.some((q) => props.screen.disclosure?.(q, d().id))}>
          <Note>另有未完成的作答包含相同题目。交卷将揭示判定，那些作答中的同题会标记为看过答案。</Note>
        </If>
        <If when={helped().length}>
          <Note>
            {"第 " + helped().join("、") + " 题在卷外查看过提示或答案。卷面照常评分，掌握度单独标注求助。"}
          </Note>
        </If>
        <If
          when={confirm()}
          else={
            <View style={{ gap: t.gap.block }}>
              <Note>
                {missing() ? "还有 " + missing() + " 题未答完。" : "已全部答完。交卷前可以返回修改。"}
              </Note>
              {d().questions.map((q, i) => (
                <View ref={(n) => restoreRow(i, n)} style={{ gap: t.gap.inline }}>
                  <Text style={{ ...type().body, color: ink("title") }}>
                    {i + 1}　{q.prompt}
                  </Text>
                  <If when={!!q.parts} else={<Note>{responseLabel(q, d().exam?.sheets[i])}</Note>}>
                    <View style={{ gap: t.gap.label }}>
                      {q.parts?.map((part, j) => {
                        const value = d().exam?.sheets[i]?.work?.values[j] ?? null;
                        const complete = validReply(part, value);
                        if (part.kind === "classify" || part.kind === "match" || part.kind === "place") {
                          const rows =
                            part.kind === "match"
                              ? part.left
                              : part.kind === "place"
                                ? part.slots
                                : part.items;
                          const choices =
                            part.kind === "match"
                              ? part.right
                              : part.kind === "place"
                                ? part.items
                                : part.categories;
                          const selected = Array.isArray(value) ? value : [];
                          return (
                            <View testID={"exam-check-" + i + "-" + j} style={{ gap: t.gap.inline }}>
                              <Note>
                                {(q.parts!.length > 1 ? "第 " + (j + 1) + " 项　" : "") +
                                  part.label +
                                  (complete ? "" : "　待完成")}
                              </Note>
                              {rows.map((name, n) => (
                                <View class="flex-row items-start" style={{ gap: t.gap.inline }}>
                                  <View class="flex-1">
                                    <Text style={{ ...t.type.nav, color: ink("secondary") }}>
                                      {n + 1 + "　" + name}
                                    </Text>
                                  </View>
                                  <View class="flex-1">
                                    <Text style={{ ...t.type.nav, color: ink("title") }}>
                                      {choices[selected[n]] ?? "未选"}
                                    </Text>
                                  </View>
                                </View>
                              ))}
                            </View>
                          );
                        }
                        return (
                          <Text
                            testID={"exam-check-" + i + "-" + j}
                            style={{ ...type().body, color: ink(complete ? "secondary" : "title") }}
                          >
                            {(q.parts!.length > 1 ? "第 " + (j + 1) + " 项　" : "") +
                              ("display" in part && part.display ? part.display.title + "　" : "") +
                              part.label +
                              "　" +
                              (complete ? display(part, value) : "待完成")}
                          </Text>
                        );
                      })}
                    </View>
                  </If>
                  <View class="self-start">
                    <Action
                      id={"exam-edit-" + i}
                      label={solved(d(), i) ? "修改作答" : "继续作答"}
                      icon="next"
                      onPress={() => props.edit(i)}
                    />
                  </View>
                </View>
              ))}
            </View>
          }
        >
          <Note>{d().questions.length} 题已答完。交卷后计入掌握度，答案将不能修改。</Note>
          <View class="self-start">
            <Action
              id="exam-back"
              label="再检查一下"
              icon="back"
              onPress={() => props.screen.change(selectExam(d(), d().index, "review"))}
            />
          </View>
        </If>
      </View>
    </Scroll>
  );
}

export function DrillScreen(props: Screen) {
  const safe = safeAreaInsets();
  const state = () => props.draft;
  const current = computed(() => state().questions[state().index]);
  const last = () => state().index === state().questions.length - 1;
  const maySkip = () =>
    state().mode === "free" &&
    state().peek &&
    !reviewLabel(current()?.parts?.[0]) &&
    state().choice === null &&
    !checked(state()) &&
    !state().summary;
  const canPass = () => maySkip() && !canSubmit(state());
  const preparing = () =>
    !state().summary &&
    !checked(state()) &&
    current()?.parts?.[0]?.kind === "recall" &&
    !(state().work?.values[0] as Reflection | null)?.revealed;
  const comparison = (): Reflection => ({
    text: "",
    criteria: [],
    ...(state().work?.values[0] as Reflection | null),
    revealed: true,
  });
  const canCompare = () => preparing() && validReply(current().parts![0], comparison(), false);
  const excess = computed(() => {
    const d = state();
    if (d.summary || d.exam || checked(d)) return 0;
    const kind = current().parts?.[0]?.kind;
    if (kind !== "rubric" && kind !== "recall") return 0;
    const text = (d.work?.values[0] as Reflection | undefined)?.text ?? "";
    return tooLong(text) ? Array.from(text).length - replyLimit : 0;
  });
  const stage = () => state().exam?.stage;
  const missing = () => state().questions.findIndex((_, i) => !solved(state(), i));
  const label = () =>
    stage() === "answer"
      ? last()
        ? "检查全卷"
        : "下一题"
      : stage() === "review"
        ? missing() < 0
          ? "准备交卷"
          : "前往未答题"
        : stage() === "confirm"
          ? "确认交卷"
          : canPass()
            ? state().work
              ? "跳过本题"
              : last()
                ? "看完了，查看小结"
                : "看完了，下一题"
            : !checked(state()) &&
                current().timing === "checkpoint" &&
                (state().work?.locks.length ?? 0) + 1 < current().parts!.length
              ? "检查这一步"
              : !checked(state())
                ? (reviewLabel(current().parts?.[0]) ?? (seen(state()) ? "提交并核对" : "检查答案"))
                : last()
                  ? "查看小结"
                  : "继续";
  const parts = new Map<number, ViewRef>();
  const inputs = new Map<string, ViewRef>();
  let commitNode: ViewRef | undefined;

  const missingPart = computed(() => {
    if (
      state().summary ||
      checked(state()) ||
      canPass() ||
      state().exam ||
      current().timing === "checkpoint" ||
      (current().parts?.length ?? 0) < 2
    )
      return -1;
    return current().parts!.findIndex((p, i) => !validReply(p, state().work?.values[i] ?? null));
  });
  const wrong = computed(() => {
    if (state().summary || !checked(state()) || (current().parts?.length ?? 0) < 2) return [];
    return (state().answers[state().index]?.results ?? [])
      .filter((v) => objective(v) && !v.correct)
      .map((v) => v.part);
  });
  const at = signal(0);
  function locate(i: number) {
    const node = parts.get(i);
    if (!checked(state()) && !state().summary) {
      const field = inputs.get(current().id + ":" + i);
      if (field) field.focus();
      else if (state().exam && inputModality() === "keyboard") node?.focus();
    }
    const kind = current().parts?.[i]?.kind;
    if (kind === "rubric" && checked(state()) && inputModality() === "keyboard") node?.focus();
    const byRow = kind === "rubric" || kind === "classify" || kind === "place" || kind === "match";
    node?.reveal({ vertical: byRow ? "start" : "center", animated: !reduced() });
  }
  let editedIndex: number | undefined;
  function editExam(index: number) {
    const draft = state();
    if (draft.exam?.stage !== "review" || !draft.questions[index]) return;
    const sheet = draft.exam.sheets[index];
    const first =
      draft.questions[index].parts?.findIndex((p, i) => !validReply(p, sheet.work?.values[i] ?? null)) ?? -1;
    editedIndex = index;
    parts.clear();
    props.change(selectExam(draft, index));
    if (first >= 0)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (state().id === draft.id && state().index === index && stage() === "answer") locate(first);
        }),
      );
  }
  let feedbackAt: number | undefined;
  let lastComparison: number | undefined;
  const composing = signal(false);
  const editingSequence = signal(false);
  function commit() {
    if (composing() || editingSequence()) return;
    const draft = state();
    // The same target goes from prepare to confirm to exit. A double
    // release must never confirm a hand-in or dismiss its result.
    if (
      draft.exam &&
      feedbackAt !== undefined &&
      Date.now() - feedbackAt < (draft.summary || stage() === "confirm" ? 3 : 1) * t.motion.normal
    )
      return;
    if (preparing()) {
      if (!canCompare()) return;
      lastComparison = Date.now();
      Keyboard.dismiss();
      props.change({ ...draft, work: respond(current() as Composite, draft.work, 0, comparison()) });
      return;
    }
    if (lastComparison !== undefined && Date.now() - lastComparison < t.motion.normal * 2) return;
    if (draft.summary) {
      props.finish();
    } else if (draft.exam) {
      feedbackAt = Date.now();
      if (stage() === "answer")
        props.change(last() ? selectExam(draft, draft.index, "review") : selectExam(draft, draft.index + 1));
      else if (stage() === "review") {
        if (missing() < 0) props.change(selectExam(draft, draft.index, "confirm"));
        else editExam(missing());
      } else if (stage() === "confirm") {
        const result = handIn(draft);
        if (result.events.length) {
          props.change(result.state, result.events);
          feedbackAt = Date.now();
        }
      }
    } else if (checked(draft)) {
      // Repeated Return and a second pointer release obey the same feedback boundary.
      if (
        feedbackAt !== undefined &&
        Date.now() - feedbackAt < (inputModality() === "pointer" ? 2 : 1) * t.motion.normal
      )
        return;
      props.change(advance(draft));
    } else if (canPass()) {
      props.change(viewed(draft));
    } else if (missingPart() >= 0) {
      locate(missingPart());
    } else if (canSubmit(draft)) {
      const result = submit(draft);
      feedbackAt = Date.now();
      props.change(result.state, result.event);
      at.set(0);
      const finalStep =
        current().timing === "checkpoint" && result.event ? (current().parts?.length ?? 0) - 1 : -1;
      if (wrong().length || finalStep >= 0 || isRubric(current()))
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (state().id === draft.id && state().index === draft.index && checked(state()))
              locate(finalStep >= 0 ? finalStep : (wrong()[0] ?? 0));
          }),
        );
    }
  }
  const commitFocused = signal(false);
  const focusedWithin = signal(false);
  // A single physical press must never operate the next state of this
  // button, even if the native host rebuilds shortcuts after grading.
  let held = "";
  effect(() => {
    if (commitFocused()) return;
    // Enter edits sequences and relationships. When a temporary edit
    // control goes away, auto-repeat must not become a default hand-in.
    if (
      !checked(state()) &&
      !state().summary &&
      (!state().exam || stage() === "answer") &&
      current().parts?.some((p) =>
        ["order", "assemble", "connect", "place", "match", "classify"].includes(p.kind),
      )
    )
      return;
    return keymap.bind("enter", commit, { when: "notEditing", overFocused: "pointer" });
  });
  return (
    <View
      testID="drill-screen"
      onFocusIn={() => focusedWithin.set(true)}
      onFocusOut={() => focusedWithin.set(false)}
      class="flex-1"
      style={{
        backgroundColor: ink("canvas"),
        paddingBottom: Math.max(safe().bottom, keyboardFrame().height),
        paddingTop: safe().top,
        paddingLeft: safe().left,
        paddingRight: safe().right,
      }}
    >
      <If when={!state().summary} else={<Each of={[state().id]}>{() => <Summary screen={props} />}</Each>}>
        <Progress draft={state()} pause={props.pause} />
        <If
          when={!state().exam || stage() === "answer"}
          else={<ExamReview screen={props} edit={editExam} returnTo={editedIndex} />}
        >
          <Each of={[current()]} key={(q) => state().id + ":" + q.id}>
            {(q) => (
              <QuestionPane
                editSequence={editingSequence.set}
                composition={(value) => composing.set(value)}
                screen={props}
                question={q()}
                register={(i, node) => parts.set(i, node)}
                input={(i, node) => {
                  inputs.set(q().id + ":" + i, node);
                }}
                feedback={() => {
                  feedbackAt = Date.now();
                }}
                focusCommit={() => commitNode?.focus()}
                hasFocus={focusedWithin}
              />
            )}
          </Each>
        </If>
      </If>
      <View
        testID="drill-actions"
        class="w-full self-center"
        style={{
          ...measure(),
          paddingVertical: narrowHeight() ? t.space[8] : compact() ? t.space[12] : t.space[24],
        }}
      >
        <If when={excess() > 0}>
          <View
            testID="draft-over-limit"
            accessibilityLiveRegion="polite"
            style={{ paddingBottom: t.gap.label }}
          >
            <Text style={{ ...t.type.control, color: ink("error") }}>
              {"超出 " + excess() + " 字，缩短后再提交"}
            </Text>
          </View>
        </If>
        <View class="flex-row items-center" style={{ gap: t.gap.inline, justifyContent: "flex-end" }}>
          <If when={maySkip() && !canPass()}>
            <Action
              id="drill-skip"
              label="跳过"
              accessibilityLabel="保留已填内容，跳过本题"
              onPress={() => props.change(viewed(state()))}
            />
          </If>
          <If when={wrong().length > 0}>
            <Action
              id="find-wrong"
              label={wrong().length > 1 ? "下一处错答" : "查看错答"}
              onPress={() => {
                const next = (at() + 1) % wrong().length;
                at.set(next);
                locate(wrong()[next]);
              }}
            />
          </If>
          <If when={stage() === "answer" && !last()}>
            <Action
              id="exam-all"
              label="全卷"
              onPress={() => props.change(selectExam(state(), state().index, "review"))}
            />
          </If>
          <View
            onFocusIn={() => commitFocused.set(true)}
            onFocusOut={() => {
              held = "";
              commitFocused.set(false);
            }}
            captureKeys={["enter", "space"]}
            onKeyDown={(e) => {
              if (!e.defaultPrevented || e.repeat || e.isComposing || held) return;
              if (e.key === "Enter" || e.key === " ") {
                held = e.key;
              }
            }}
            onKeyUp={(e) => {
              if (e.key !== held) return;
              held = "";
              if (!e.cancelled && !e.isComposing) commit();
            }}
            style={{
              flexGrow: compact() ? 1 : 0,
              flexShrink: 1,
              alignSelf: compact() ? "stretch" : "flex-end",
            }}
          >
            <If
              when={
                !state().summary &&
                !state().exam &&
                !checked(state()) &&
                !canPass() &&
                current().timing === "immediate"
              }
              else={
                <Action
                  id={state().summary ? "drill-finish" : "drill-commit"}
                  buttonRef={(node) => {
                    commitNode = node;
                  }}
                  variant={
                    missingPart() >= 0 || (state().summary && state().answers.some(mistaken))
                      ? "secondary"
                      : "primary"
                  }
                  label={
                    editingSequence()
                      ? "请先完成编辑"
                      : composing()
                        ? "请先确认输入"
                        : state().summary
                          ? props.returnLabel
                          : missingPart() >= 0
                            ? "补答第 " + (missingPart() + 1) + " 项"
                            : preparing()
                              ? "对照参考答案"
                              : label()
                  }
                  icon={
                    state().summary
                      ? "back"
                      : missingPart() >= 0
                        ? undefined
                        : checked(state()) || canPass()
                          ? "next"
                          : "check"
                  }
                  disabled={
                    editingSequence() ||
                    composing() ||
                    (!state().summary &&
                      !state().exam &&
                      !canPass() &&
                      !checked(state()) &&
                      missingPart() < 0 &&
                      !canCompare() &&
                      !canSubmit(state()))
                  }
                  onPress={commit}
                />
              }
            >
              <View class="items-center justify-center" style={{ minHeight: t.hit.touch }}>
                <Label>选中后立即核对</Label>
              </View>
            </If>
          </View>
        </View>
      </View>
    </View>
  );
}
