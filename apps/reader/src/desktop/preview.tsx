import {
  Scroll,
  keymap,
  type ScrollRef,
  type ViewRef,
  Text,
  View,
  batch,
  cleanup,
  colorScheme,
  effect,
  fontScale,
  setColorScheme,
  signal,
  untracked,
  windowSize,
} from "nsh";
import { currentWindow } from "nsh/desktop";
import { Preview, type PreviewIssue, type PreviewOptions, type PreviewUpdate } from "reader-native";
import { TrialInput } from "../learning/preview-input";
import { Library } from "../learning/shell";
import type { State } from "../learning/state";
import { Action } from "../ui/design/button";
import { Lead } from "../ui/design/library";
import { ink, ring, t } from "../ui/design/theme";
import { draft, type Draft } from "./preview-state";

const devices = [
  { name: "desktop", label: "桌面", width: 1120, height: 850 },
  { name: "phone", label: "竖屏", width: 390, height: 844 },
  { name: "landscape", label: "横屏", width: 844, height: 390 },
];

function viewport(device: (typeof devices)[number]) {
  return { width: device.width, height: device.height + t.component.toolbar.height };
}

export function initialSize(options: PreviewOptions) {
  return viewport(devices.find((d) => d.name === options.device) ?? devices[0]);
}

function location(issue: PreviewIssue) {
  const line = issue.line ? ":" + issue.line : "";
  const column = issue.column ? ":" + issue.column : "";
  return issue.file + line + column + "　" + issue.code;
}

function Diagnostics(props: {
  issues: PreviewIssue[];
  count: number;
  failed: boolean;
  first: boolean;
  focusOnOpen: boolean;
  close: () => void;
}) {
  let scroller: ScrollRef, panel: ViewRef;
  let height = 0,
    y = 0;
  const focused = signal(false);
  function shift(step: number) {
    if (step === Infinity) scroller.scrollToEnd({ animated: false });
    else scroller.scrollTo({ y: Math.max(0, y + step), animated: false });
  }
  effect(() => {
    if (!focused()) return;
    const line = () => Math.ceil(t.type.regular.body.lineHeight * fontScale());
    const page = () => Math.max(line(), height - line());
    return keymap.bind(
      {
        pageup: () => shift(-page()),
        pagedown: () => shift(page()),
        up: () => shift(-line()),
        down: () => shift(line()),
        home: () => shift(-Infinity),
        end: () => shift(Infinity),
        ...(props.first ? {} : { escape: props.close }),
      },
      { when: "notEditing", overFocused: true, repeat: true },
    );
  });
  if (props.focusOnOpen) requestAnimationFrame(() => panel?.focus());
  return (
    <View
      testID="preview-issue-list"
      ref={(v) => {
        panel = v;
      }}
      focusable
      accessibilityLabel="诊断列表。上下键逐行查看，翻页键滚动，Tab 返回试读"
      onFocusIn={() => focused.set(true)}
      onFocusOut={() => focused.set(false)}
      focusVisibleStyle={{ boxShadow: ring() }}
      style={{
        maxHeight: props.first ? undefined : Math.floor(windowSize().height / 3),
        flexShrink: 1,
        backgroundColor: ink("experiment"),
      }}
    >
      <Scroll
        testID="preview-diagnostics"
        ref={(v) => {
          scroller = v;
        }}
        onLayout={(e) => {
          height = e.bounds.size.height;
        }}
        onScroll={(e) => {
          y = e.offset.y;
        }}
        style={{
          maxHeight: props.first ? undefined : Math.floor(windowSize().height / 3),
          flexShrink: 1,
          backgroundColor: ink("experiment"),
        }}
        contentStyle={{ padding: t.space[16], gap: t.gap.intro }}
      >
        <If when={props.failed}>
          <Text accessibilityLiveRegion="polite" style={{ ...t.type.control, color: ink("error") }}>
            {props.first
              ? "尚未通过检查。修正并保存后会自动试读。"
              : "更新失败，仍显示上次通过的版本。修正并保存后会自动重试。"}
          </Text>
        </If>
        <Each of={props.issues}>
          {(issue) => (
            <View selectable style={{ gap: t.gap.label }}>
              <Text style={{ ...t.type.control, color: ink("title") }}>{location(issue())}</Text>
              <Text style={{ ...t.type.nav, color: ink("body") }}>{issue().message}</Text>
              <If when={issue().path}>
                <Text style={{ ...t.type.caption, color: ink("secondary") }}>{issue().path}</Text>
              </If>
            </View>
          )}
        </Each>
        <If when={props.count > props.issues.length}>
          <Text style={{ ...t.type.nav, color: ink("secondary") }}>全部提示见终端。</Text>
        </If>
      </Scroll>
    </View>
  );
}

// The preview shell owns the transport and window only. Reading, author
// interactions, settings and practice all run in the regular Library.
export function AuthorPreview(props: { options: PreviewOptions }) {
  const win = currentWindow();
  let theme: State["appearance"] =
    props.options.theme === "dark" || props.options.theme === "light" ? props.options.theme : "system";
  const volume = signal<Draft | null>(null);
  const issues = signal<PreviewIssue[]>([]);
  const count = signal(0);
  const failed = signal(false);
  const expanded = signal(false);
  const updateNote = signal("");
  let clearNote: ReturnType<typeof setTimeout> | undefined;
  cleanup(() => {
    if (clearNote !== undefined) clearTimeout(clearNote);
  });
  let details: ViewRef | undefined;
  let focusDetails = false;
  const interrupted = signal(false);
  const small = () => windowSize().width / fontScale() < t.window.medium;
  const nextDevice = () =>
    windowSize().width < t.window.medium
      ? devices[2]
      : windowSize().height < t.window.short
        ? devices[0]
        : devices[1];
  let requested = initialSize(props.options);
  function resize() {
    const target = viewport(nextDevice());
    if (win.state()?.mode !== "normal") win.setMode("normal");
    // GTK ignores setting an unchanged default size after a manual resize.
    // Reset the default to a neighbour in that case, then apply the actual
    // preset in a separate event after GTK processes the first layout.
    if (requested.width === target.width) {
      win.setBounds({ size: { ...target, width: target.width - t.space[4] }, animated: false });
      setTimeout(() => {
        if (requested === target) win.setBounds({ size: target, animated: false });
      }, 96);
    } else win.setBounds({ size: target, animated: false });
    requested = target;
  }
  function switchTheme() {
    theme = colorScheme() === "dark" ? "light" : "dark";
    if (volume()) volume()!.storage.setAppearance?.(theme);
    else setColorScheme(theme);
  }

  function dismiss() {
    if (!expanded()) return false;
    expanded.set(false);
    requestAnimationFrame(() => details?.focus());
    return true;
  }
  function accept(change: PreviewUpdate) {
    const previous = volume();
    const current =
      change.package && change.digest && previous?.digest !== change.digest
        ? draft(JSON.parse(change.package), change.digest, theme, previous ?? undefined)
        : previous;
    batch(() => {
      if (current !== previous) {
        if (clearNote !== undefined) clearTimeout(clearNote);
        updateNote.set(current?.restarted ?? "");
        if (current?.restarted) clearNote = setTimeout(() => updateNote.set(""), 6400);
      }
      const remainOpen = expanded() && !failed() && change.count > 0;
      focusDetails = !current;
      volume.set(current);
      count.set(change.count);
      if (JSON.stringify(issues()) !== JSON.stringify(change.diagnostics)) issues.set(change.diagnostics);
      failed.set(!change.package);
      expanded.set(!change.package || remainOpen);
    });
  }

  effect(() => {
    untracked(() => setColorScheme(theme));
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function listen(first: boolean) {
      try {
        const change = await Preview.receive(first);
        if (!active) return;
        if (change) accept(change);
        timer = setTimeout(() => void listen(false), 50);
      } catch {
        if (active) interrupted.set(true);
      }
    }
    void listen(true);
    cleanup(() => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
    });
  });

  return (
    <View class="flex-1" testID="author-preview" style={{ backgroundColor: ink("canvas") }}>
      <View
        class="flex-row items-center"
        style={{
          minHeight: t.component.toolbar.height,
          paddingHorizontal: small() ? t.space[8] : t.space[16],
          gap: small() ? t.space[4] : t.gap.inline,
          backgroundColor: ink("experiment"),
        }}
      >
        <Text class="flex-1" style={{ ...t.type.control, color: ink("onSelected") }}>
          {updateNote() || (small() ? "预览不存档" : "作者预览　试读和作答不写入个人记录")}
        </Text>
        <If when={count() && !!volume()}>
          <Action
            id="preview-issues"
            buttonRef={(n) => {
              details = n;
            }}
            shell
            expanded={expanded()}
            label={expanded() ? "收起" : failed() ? "有错误" : small() ? "提示" : count() + " 条提示"}
            onPress={() => {
              focusDetails = true;
              expanded.update((visible) => !visible);
            }}
          />
        </If>
        <Action
          id="preview-theme"
          shell
          label={colorScheme() === "dark" ? "浅色" : "深色"}
          hint={colorScheme() === "dark" ? "切换到浅色" : "切换到深色"}
          onPress={switchTheme}
        />
        <Action
          id="preview-device"
          shell
          label={nextDevice().label}
          hint={"切换到" + nextDevice().label + "窗口"}
          onPress={resize}
        />
      </View>
      <If when={interrupted()}>
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...t.type.control, color: ink("error"), padding: t.space[16] }}
        >
          预览连接已中断。请关闭此窗口，重新运行 lectio dev。
        </Text>
      </If>
      <If when={expanded()}>
        <Diagnostics
          issues={issues()}
          count={count()}
          failed={failed()}
          first={!volume()}
          focusOnOpen={focusDetails}
          close={dismiss}
        />
      </If>
      <If when={!volume() && !failed() && !interrupted()}>
        <View class="flex-1 items-center justify-center">
          <Lead>正在检查讲义</Lead>
        </View>
      </If>
      <If when={!!volume()}>
        <View
          class="flex-1"
          onFocusIn={() => {
            // Give the reader its full height back as focus moves into it.
            if (volume() && expanded() && windowSize().height / fontScale() < t.window.short)
              expanded.set(false);
          }}
        >
          <Each of={volume() ? [volume()!] : []} key={(item) => item.digest}>
            {(item) => (
              <TrialInput.Provider value={item().storage.desktop?.previewInput}>
                <Library books={[item().book]} storage={item().storage} dismissPreview={dismiss} />
              </TrialInput.Provider>
            )}
          </Each>
        </View>
      </If>
    </View>
  );
}
