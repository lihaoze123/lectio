import { computed, inputModality, signal, View, type ViewRef } from "nsh";
import { Action } from "../ui/design/button";
import { Label, Line } from "../ui/design/library";
import { Body, Note } from "../ui/design/type";
import { reduced, t } from "../ui/design/theme";
import type { Book } from "./content";
import type { Drill, Evidence } from "./drill-state";
import type { Reflection } from "./behavior";
import { dailyRubric, pendingRevision, rubricOrigin, rubricTime } from "./rubric";
import { Reviewed } from "./response";

export type RevisionHost = {
  book: Book;
  drafts: Drill[];
  revise: (book: Book, answer: string) => void;
};

function brief(text: string) {
  const words = Array.from(text.trim().replace(/\s+/g, " "));
  if (!words.length) return "未填写修订稿";
  return words.slice(0, 36).join("") + (words.length > 36 ? "…" : "");
}

export function Revise(props: { id: string; host: RevisionHost; answer: string }) {
  const pending = () => pendingRevision(props.host.drafts, props.answer);
  return (
    <View class="self-start">
      <Action
        id={props.id}
        variant="secondary"
        label={pending() ? "继续修订草稿" : "基于此稿修订"}
        hint={pending() ? "打开这份记录已有的修订草稿" : "复制原稿和勾选，保存时另存一份"}
        onPress={() => props.host.revise(props.host.book, props.answer)}
      />
    </View>
  );
}

// History is read directly from this edition's journal in append order.
// Keep only one page of rows and one full, potentially long, response mounted.
export function RubricHistory(props: { host: RevisionHost; evidence: Evidence[] }) {
  const pageSize = 6;
  const rows = computed(() => {
    const counts = new Map<string, number>();
    return props.evidence
      .filter((e) => dailyRubric(props.host.book, e))
      .map((event) => {
        const q = event.question;
        const number = (counts.get(q.id) ?? 0) + 1;
        counts.set(q.id, number);
        const part = q.parts![0];
        return {
          event,
          part,
          number,
          title: part.label + "　第 " + number + " 稿",
          parent: rubricOrigin(event.plan),
        };
      })
      .reverse();
  });
  const offset = signal(-1);
  const selected = signal("");
  const open = () => offset() >= 0;
  let trigger: ViewRef | undefined;
  function page(start: number) {
    selected.set("");
    offset.set(start);
    if (start >= 0)
      requestAnimationFrame(() => {
        if (inputModality() === "keyboard") trigger?.focus();
        trigger?.reveal({ vertical: "start", animated: !reduced() });
      });
  }
  return (
    <If when={rows().length > 0}>
      <View style={{ gap: t.gap.inline }}>
        <Action
          id="rubric-history"
          label={open() ? "收起日常核对记录" : "日常核对记录（" + rows().length + "）"}
          expanded={open()}
          buttonRef={(node) => {
            trigger = node;
          }}
          onPress={() => page(open() ? -1 : 0)}
        />
        <If when={open()}>
          <Note>只记录自己的核对情况，不作客观评分。修订后另存，原稿保留。</Note>
          <Each of={rows().slice(offset(), offset() + pageSize)} key={(r) => r.event.id}>
            {(row) => {
              const event = () => row().event;
              const active = () => selected() === event().id;
              const hint = () => {
                const work = event().work!.values[0] as Reflection;
                const caption = work.revealed ? "都未做到" : "已勾 " + work.criteria.length + " 项";
                return (
                  rubricTime(event().at) +
                  "　" +
                  caption +
                  (event().hint ? "，用过提示" : "") +
                  "　" +
                  brief(work.text)
                );
              };
              let line: ViewRef | undefined;
              return (
                <View style={{ gap: t.gap.inline }}>
                  <Line
                    id={"rubric-row-" + event().id}
                    title={row().title}
                    hint={hint()}
                    condensed
                    selected={active()}
                    right={active() ? "收起" : "查看"}
                    buttonRef={(node) => {
                      line = node;
                    }}
                    onPress={() => {
                      selected.set(active() ? "" : event().id);
                      requestAnimationFrame(() =>
                        line?.reveal({ vertical: active() ? "start" : "nearest", animated: !reduced() }),
                      );
                    }}
                  />
                  <If when={active()}>
                    <View style={{ gap: t.gap.intro }}>
                      <If when={row().parent}>
                        <Label>
                          {"在第 " +
                            rows().find((entry) => entry.event.id === row().parent)?.number +
                            " 稿的基础上修订"}
                        </Label>
                      </If>
                      <Body>{event().question.prompt}</Body>
                      <Reviewed part={row().part} value={event().work!.values[0]} />
                      <If when={row().part.reason !== event().question.explanation}>
                        <Body>{row().part.reason}</Body>
                      </If>
                      <Body>{event().question.explanation}</Body>
                      <Revise id="rubric-history-revise" host={props.host} answer={event().id} />
                    </View>
                  </If>
                </View>
              );
            }}
          </Each>
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <If when={offset() > 0}>
              <Action id="rubric-newer" label="较新的记录" onPress={() => page(offset() - pageSize)} />
            </If>
            <If when={offset() + pageSize < rows().length}>
              <Action id="rubric-older" label="更早的记录" onPress={() => page(offset() + pageSize)} />
            </If>
          </View>
        </If>
      </View>
    </If>
  );
}
