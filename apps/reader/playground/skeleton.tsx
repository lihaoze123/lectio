import { Text, View, signal, windowSize, type JSX } from "nsh";
import { Action } from "../src/ui/design/button";
import { Segmented } from "../src/ui/design/segmented";
import { SymbolIcon, type SymbolName } from "../src/ui/design/symbols";
import { Heading, Note, Section } from "../src/ui/design/type";
import { isSmall, ink, roomy, stageCorner, stageInset, stageOutset, t, tint } from "../src/ui/design/theme";
import { Stage } from "../src/content/stage";

const windows = [
  { name: "宽", width: 1120, inset: t.reader.wideInset, top: t.pilot.page.top.wide },
  { name: "中", width: 768, inset: t.grid.medium.margin, top: t.pilot.page.top.medium },
  { name: "窄", width: 390, inset: t.reader.compactInset, top: t.pilot.page.top.compact },
] as const;
const views: readonly (readonly [string, SymbolName])[] = [
  ["学习", "path"],
  ["练习", "quiz"],
  ["课程", "shelf"],
];
const tall = 720;

// Every length is the real one times a single scale, so the three windows keep
// their true proportions. Labels stay readable and give way to bars when tiny.
function Frame(props: { size: number; reading: boolean; open: boolean; room: number }) {
  const win = () => windows[props.size];
  const scale = () => props.room / windows[0].width;
  const px = (n: number) => Math.round(n * scale());
  const words = () => scale() > 0.45;
  const docked = () => props.size === 0 && props.open;
  const main = () => win().width - (docked() ? t.reader.side : 0);
  const column = () => Math.min(t.reader.measure, main() - 2 * win().inset);
  const outset = () => stageOutset(column(), main());
  const line = (width: number | `${number}%`, tone: "body" | "title" = "body") => (
    <View
      style={{
        width,
        height: tone === "title" ? 10 : 5,
        borderRadius: t.radius.small,
        backgroundColor: tint(tone === "title" ? "outline" : "divider"),
      }}
    />
  );
  const label = (text: string, on = false, bar = 0.6): JSX.Element => (
    <If when={words()} else={line(px(bar * 160))}>
      <Text style={{ ...t.type.caption, color: ink(on ? "title" : "secondary"), numberOfLines: 1 }}>{text}</Text>
    </If>
  );
  const row = (text: string, on: boolean, icon?: SymbolName) => (
    <View
      class="flex-row items-center"
      style={{
        minHeight: words() ? t.space[24] : t.space[8],
        gap: t.gap.inline,
        paddingLeft: t.space[8],
        paddingRight: t.space[4],
        borderRadius: t.radius.small,
        borderCurve: "continuous",
        backgroundColor: on ? tint("hover") : "transparent",
      }}
    >
      <If when={!!icon && words()}>
        <SymbolIcon name={icon ?? "book"} active={on} size={t.component.icon.inline} />
      </If>
      {label(text, on)}
    </View>
  );
  const rail = () => (
    <View
      class="h-full"
      style={{
        width: px(t.reader.side),
        backgroundColor: ink("sidebar"),
        paddingHorizontal: words() ? t.space[8] : t.space[4],
        gap: t.gap.label,
      }}
    >
      <View class="justify-center" style={{ height: px(t.component.toolbar.height), paddingLeft: t.space[8] }}>
        {label(props.reading ? "返回地图" : "Lectio", true)}
      </View>
      <If when={!props.reading}>{views.map(([name, icon], i) => row(name, i === 0, icon))}</If>
      <If when={props.reading}>
        <View style={{ marginTop: words() ? t.space[12] : t.space[8], gap: t.gap.label }}>
          {row("先进先出 FIFO", true)}
          {row("Belady 异常", false)}
          {row("最佳置换 OPT", false)}
        </View>
      </If>
    </View>
  );
  const lines = (last: `${number}%`) => (
    <View style={{ gap: px(14) }}>
      {line("100%")}
      {line("100%")}
      {line(last)}
    </View>
  );
  return (
    <View
      testID="skeleton-frame"
      class="flex-row self-center"
      style={{
        width: px(win().width),
        height: px(tall),
        overflow: "hidden",
        backgroundColor: ink("canvas"),
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: tint("divider"),
      }}
    >
      <If when={docked()}>{rail()}</If>
      <View class="flex-1">
        <View
          class="flex-row items-center"
          style={{
            height: px(t.component.toolbar.height),
            paddingHorizontal: px(win().inset),
            gap: t.gap.inline,
          }}
        >
          <If when={!docked() && props.reading}>
            <SymbolIcon
              name="back"
              size={words() ? t.component.icon.inline : t.space[8]}
            />
            {label("页面置换", true)}
          </If>
        </View>
        <View
          testID="skeleton-column"
          class="flex-1 self-center"
          style={{ width: px(column()), paddingTop: px(win().top), gap: px(t.gap.block) }}
        >
          <If when={words()} else={line("50%", "title")}>
            <Text style={{ ...t.type.control, color: ink("title") }}>
              {props.reading ? "先进先出 FIFO" : "3.4 页面置换"}
            </Text>
          </If>
          <If
            when={props.reading}
            else={
              <>
                {lines("60%")}
                {["地址翻译", "页面置换", "工作集"].map((name) => (
                  <View class="flex-row items-center justify-between" style={{ height: px(t.hit.touch) }}>
                    {label(name, true)}
                    <SymbolIcon name="right" size={words() ? t.component.icon.inline : t.space[8]} />
                  </View>
                ))}
              </>
            }
          >
            {lines("80%")}
            <View
              testID="skeleton-stage"
              style={{
                height: px(200),
                marginHorizontal: -px(outset()),
                backgroundColor: ink("experiment"),
                borderRadius: px(stageCorner(column() + 2 * outset())),
                borderCurve: "continuous",
              }}
            />
            {lines("40%")}
          </If>
        </View>
        <If when={props.size > 0 && !props.reading}>
          <View
            testID="skeleton-tabs"
            class="flex-row"
            style={{ height: px(80), borderTopWidth: 1, borderColor: tint("divider") }}
          >
            {views.map(([name, icon], i) => (
              <View class="flex-1 items-center justify-center" style={{ gap: t.optical.limit }}>
                <SymbolIcon name={icon} active={i === 0} size={words() ? t.component.icon.inline : t.space[8]} />
                <If when={words()}>{label(name, i === 0)}</If>
              </View>
            ))}
          </View>
        </If>
      </View>
      <If when={props.open && !docked()}>
        <View
          testID="skeleton-drawer"
          class="absolute inset-0"
          style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: tint("scrim") }}
        >
          <If when={props.size === 2} else={rail()}>
            <View
              class="absolute left-0 right-0 bottom-0"
              style={{
                padding: px(t.space[16]),
                gap: t.gap.label,
                backgroundColor: ink("floating"),
                borderTopLeftRadius: px(t.radius.panel),
                borderTopRightRadius: px(t.radius.panel),
              }}
            >
              {row("先进先出 FIFO", true)}
              {row("Belady 异常", false)}
              {row("最佳置换 OPT", false)}
            </View>
          </If>
        </View>
      </If>
    </View>
  );
}

export function Skeleton() {
  const now = () => (isSmall() ? 2 : roomy() ? 0 : 1);
  const size = signal<number>(now());
  const page = signal(1);
  const open = signal(size() === 0);
  const width = signal(0);
  // Without a docked rail the three entries already sit at the bottom.
  const none = () => size() > 0 && page() === 0;
  const restore = () => open.set(size() === 0);
  const about = () =>
    size() === 0
      ? open()
        ? "侧栏固定，正文在余下的区域居中，宽 688。"
        : "收起侧栏后，正文在整个窗口居中。"
      : none()
        ? "三个入口放在底部。"
        : size() === 1
          ? "进入知识点后底部导航隐藏，目录按需从左侧滑出。"
          : "进入知识点后底部导航隐藏，目录从底部拉起。";
  return (
    <View style={{ gap: t.pilot.gap.section }}>
      <Heading title="页面骨架" label="交互组件" />
      <Section title="三种窗口">
        <Note>
          按同一比例缩小的示意图。当前窗口宽 {Math.round(windowSize().width)}，按“{windows[now()].name}”排版。
        </Note>
        <View class="flex-row flex-wrap" style={{ gap: t.gap.intro }}>
          <Segmented
            id="skeleton-page"
            label="页面"
            labels={["学习", "知识点"]}
            value={page()}
            choose={(i) => {
              page.set(i);
              restore();
            }}
          />
          <Segmented
            id="skeleton-size"
            label="窗口"
            labels={windows.map((w) => w.name)}
            value={size()}
            choose={(i) => {
              size.set(i);
              restore();
            }}
          />
          <Action
            id="skeleton-toggle"
            icon={open() ? "panel" : "panelOpen"}
            label={open() ? "收起目录" : "打开目录"}
            disabled={none()}
            onPress={() => open.set(!open())}
          />
        </View>
        <Stage>
          <View
            testID="skeleton-stage-area"
            accessibilityElementsHidden
            onLayout={(e) => width.set(e.bounds.size.width)}
            style={{
              pointerEvents: "none",
              padding: stageInset(width()),
              backgroundColor: ink("experiment"),
              borderRadius: stageCorner(width()),
              borderCurve: "continuous",
            }}
          >
            <If when={width() > 0}>
              <Frame
                size={size()}
                reading={page() === 1}
                open={open()}
                room={width() - 2 * stageInset(width())}
              />
            </If>
          </View>
        </Stage>
        <Text testID="skeleton-about" style={{ ...t.type.control, color: ink("body") }}>
          {about()}
        </Text>
      </Section>
    </View>
  );
}
