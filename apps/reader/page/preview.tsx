// What is wrong with the lessons being written, below the page and never over it.
// Only the preview for authors shows this. An exported page has no `preview`.
import { Scroll, Text, View, host, signal, windowSize } from "nsh";
import { Button } from "nsh/base";
import { Action } from "../src/ui/design/button";
import { Disclosure } from "../src/ui/design/disclosure";
import { respond } from "../src/ui/design/motion";
import { compact, ink, ring, t, tint } from "../src/ui/design/theme";

type Fault = { file: string; path: string; line?: number; message: string; source?: string; of: string[] };
export type Draft = { version: number; open?: string; faults: Fault[]; notices: string[] };

function Row(props: { id: string; fault: Fault }) {
  const { fault } = props;
  return (
    <Button
      testID={props.id}
      accessibilityLabel={[fault.line && "第 " + fault.line + " 行", fault.message, "在编辑器里打开"].filter(Boolean).join("，")}
      onPress={() => void host.call("lesson.edit", { path: fault.path, line: fault.line ?? 1 })}
      class="flex-row items-start"
      style={{
        minHeight: compact() ? t.hit.touch : 0,
        gap: t.gap.inline,
        // The wash keeps off the words, and the words stay on the line of the head.
        marginHorizontal: -t.space[8],
        paddingHorizontal: t.space[8],
        paddingVertical: t.space[4],
        borderRadius: t.radius.small,
        borderCurve: "continuous",
        transitionProperty: "background-color",
        transitionDuration: respond(),
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <If when={fault.line}>
        <Text accessible={false} style={{ ...t.type.control, fontWeight: t.weight.regular, width: t.space[48] + t.space[24], color: ink("secondary"), fontVariant: "tabular-nums" }}>
          {"第 " + fault.line + " 行"}
        </Text>
      </If>
      <View class="flex-1">
        <Text accessible={false} style={{ ...t.type.control, fontWeight: t.weight.regular, color: ink("title") }}>
          {fault.message}
        </Text>
        <If when={fault.source}>
          <Text accessible={false} style={{ ...t.type.caption, fontFamily: t.font.code, color: ink("secondary"), numberOfLines: 1 }}>
            {fault.source}
          </Text>
        </If>
      </View>
    </Button>
  );
}

export function Faults(props: { draft: Draft; current?: string }) {
  const open = signal(false);
  // By file. The lesson one looks at comes first, the rest as they stand in the folder.
  const files = () => {
    const made = new Map<string, Fault[]>();
    for (const f of props.draft.faults) made.set(f.file, [...(made.get(f.file) ?? []), f]);
    const here = (all: Fault[]) => (all.some((f) => f.of.includes(props.current ?? "")) ? 0 : 1);
    return [...made].sort((a, b) => here(a[1]) - here(b[1]));
  };
  const notices = () => props.draft.notices;
  const inset = () => (compact() ? t.reader.compactInset : t.space[24]);
  return (
    <If when={props.draft.faults.length || notices().length}>
      <View testID="faults" style={{ borderTopWidth: 1, borderColor: tint("divider"), backgroundColor: ink("sidebar") }}>
        <Scroll style={{ maxHeight: windowSize().height / 3, flexGrow: 0 }} contentStyle={{ paddingHorizontal: inset(), paddingVertical: props.draft.faults.length ? t.space[12] : t.space[4], gap: t.gap.intro }}>
          <Each of={files()} key={([file]) => file}>
            {(it) => (
              <View style={{ gap: t.space[4] }}>
                <Text testID={"faults-" + it()[0]} accessibilityLiveRegion="polite" style={{ ...t.type.control, color: ink("error") }}>
                  {it()[0] + " 有 " + it()[1].length + " 处要改"}
                </Text>
                <Each of={it()[1]} key={(f) => JSON.stringify(f)}>
                  {(f, i) => <Row id={"fault-" + it()[0] + "-" + i()} fault={f()} />}
                </Each>
              </View>
            )}
          </Each>
          <If when={notices().length}>
            <View class="items-start" style={{ gap: t.space[4] }}>
              {/* The words stand on the line of the rest. */}
              <View style={{ marginLeft: compact() ? 0 : -t.space[12] }}>
              <Action id="notices" snug label={open() ? "收起提醒" : notices().length + " 条提醒"} expanded={open()} variant="quiet" onPress={() => open.set(!open())} />
              </View>
              <Disclosure open={open()}>
                <View style={{ gap: t.space[4] }}>
                  {notices().map((n) => (
                    <Text style={{ ...t.type.caption, color: ink("secondary") }}>{n}</Text>
                  ))}
                </View>
              </Disclosure>
            </View>
          </If>
        </Scroll>
      </View>
    </If>
  );
}
