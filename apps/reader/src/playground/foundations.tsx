import { Text, View, signal, windowSize } from "nsh";
import { compact, ink, t, type } from "../ui/design/theme";
import { Heading, Note, Paragraph, Section } from "../ui/design/type";
import { Modes, Swatch, SymbolSample } from "../ui/design/samples";
import { SymbolIcon } from "../ui/design/symbols";

export function Foundations(props: { page: string }) {
  return (
    <View style={{ gap: t.gap.section }}>
      <If when={props.page === "type"}>
        <Typography />
      </If>
      <If when={props.page === "colors"}>
        <Colors />
      </If>
      <If when={props.page === "space"}>
        <Geometry />
      </If>
      <If when={props.page === "icons"}>
        <Icons />
      </If>
    </View>
  );
}

function Typography() {
  const weights = [t.weight.regular, t.weight.medium, t.weight.strong, t.weight.bold];
  const weight = signal(0);
  return (
    <>
      <Heading title="字体排版" label="基础样式" />
      <Section title="思源黑体与 Geist">
        <Text
          testID="type-example"
          style={{ ...type().body, fontWeight: weights[weight()], color: ink("body") }}
        >
          页表项记录页框号。页面大小为 4 KiB 时，地址的低 12 位表示页内偏移。
        </Text>
        <Modes
          id="weight"
          label="预览字重"
          labels={weights.map(String)}
          value={weight()}
          choose={(i) => weight.set(i)}
        />
      </Section>
      <Section title="讲义层级">
        <View style={{ gap: t.gap.block }}>
          <View style={{ gap: t.gap.label }}>
            <Note>
              章标题　{type().title.fontSize} / {type().title.lineHeight}
            </Note>
            <Text style={{ ...type().title, color: ink("title") }}>虚拟内存</Text>
          </View>
          <View style={{ gap: t.gap.label }}>
            <Note>
              小节　{type().heading.fontSize} / {type().heading.lineHeight}
            </Note>
            <Text style={{ ...type().heading, color: ink("title") }}>为什么会发生 Belady 异常？</Text>
          </View>
          <View style={{ gap: t.gap.label }}>
            <Note>
              正文　{type().body.fontSize} / {type().body.lineHeight}
            </Note>
            <Paragraph markdown="增加页框会改变后续的置换顺序。多给一个页框，并不保证能留下原来所有的页面。" />
          </View>
          <View style={{ gap: t.gap.label }}>
            <Note>
              图注　{t.type.caption.fontSize} / {t.type.caption.lineHeight}
            </Note>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>
              初始页框为空，首次装入计为缺页。
            </Text>
          </View>
        </View>
      </Section>
      <Section title="等宽序列">
        <Note>
          Geist Mono　{t.type.code.fontSize} / {t.type.code.lineHeight}
        </Note>
        <Text style={{ ...t.type.code, color: ink("body") }}>
          {"FIFO   [ 1  2  3  4 ]\nLRU    [ 2  3  4  1 ]"}
        </Text>
      </Section>
    </>
  );
}

const palettes = [
  {
    title: "阅读表面",
    roles: [
      ["canvas", "纸面"],
      ["sidebar", "侧栏"],
      ["experiment", "教具"],
      ["floating", "浮层"],
    ],
  },
  {
    title: "文字",
    roles: [
      ["title", "标题"],
      ["body", "正文"],
      ["secondary", "辅助说明"],
    ],
  },
  {
    title: "操作",
    roles: [
      ["action", "主操作"],
      ["onAction", "主操作文字"],
      ["selected", "选中"],
      ["onSelected", "选中文字"],
      ["hover", "悬停"],
      ["pressed", "按下"],
      ["focus", "焦点"],
      ["outline", "轮廓"],
    ],
  },
  {
    title: "反馈",
    roles: [
      ["success", "正确"],
      ["correctSurface", "正确答案底色"],
      ["error", "错误"],
    ],
  },
  {
    title: "按钮材质",
    roles: [
      ["actionGlint", "上沿高光"],
      ["actionTop", "悬停表面"],
      ["actionEdge", "下沿"],
      ["actionPressed", "按下表面"],
    ],
  },
] as const;
function Colors() {
  const width = signal(0);
  return (
    <>
      <Heading title="色彩" label="基础样式" />
      <Note>点按颜色复制色值。切换外观，查看同一用途在另一种主题下的颜色。</Note>
      <View onLayout={(e) => width.set(e.bounds.size.width)} style={{ gap: t.gap.section }}>
        {palettes.map((group) => (
          <Section title={group.title}>
            <View class="flex-row flex-wrap" style={{ rowGap: t.gap.label, columnGap: t.gap.block }}>
              {group.roles.map(([name, label]) => (
                <View
                  style={{ width: width() >= t.container.compare ? (width() - t.gap.block) / 2 : "100%" }}
                >
                  <Swatch name={name} label={label} />
                </View>
              ))}
            </View>
          </Section>
        ))}
      </View>
    </>
  );
}

function GridSample() {
  const grid = () =>
    compact() ? t.grid.compact : windowSize().width < t.window.expanded ? t.grid.medium : t.grid.expanded;
  const columns = Array.from({ length: t.grid.expanded.columns }, (_, i) => i);
  return (
    <Section title="响应式栅格">
      <View
        testID="grid-sample"
        class="flex-row"
        style={{ gap: grid().gutter, paddingHorizontal: grid().margin }}
      >
        {columns.map((index) => (
          <If when={index < grid().columns}>
            <View
              class="flex-1"
              style={{
                height: t.space[48],
                borderRadius: t.radius.small,
                borderCurve: "continuous",
                backgroundColor: ink("selected"),
              }}
            />
          </If>
        ))}
      </View>
      <Text testID="grid-count" style={{ ...t.type.nav, color: ink("secondary") }}>
        {grid().columns} 列　边距 {grid().margin} px　栏沟 {grid().gutter} px
      </Text>
    </Section>
  );
}

function Geometry() {
  const insets = [t.space[4], t.space[8], t.space[12], t.space[16]];
  const picked = signal(1);
  const inset = () => insets[picked()];
  const radius = () => Math.max(0, t.radius.experiment - inset());
  const roles = [
    ["图标与文字", t.gap.inline],
    ["段落之间", t.gap.paragraph],
    ["独立教具", t.gap.block],
    ["小节之前", t.gap.section],
    ["正式测评之前", t.gap.assessment],
  ] as const;
  return (
    <>
      <Heading title="间距与圆角" label="基础样式" />
      <Section title="同心圆角">
        <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.block }}>
          <View
            class="items-center justify-center"
            style={{
              width: 128,
              height: 128,
              backgroundColor: ink("selected"),
              borderRadius: t.radius.experiment,
              borderCurve: "continuous",
              padding: inset(),
            }}
          >
            <View
              testID="inner-radius"
              class="w-full flex-1 items-center justify-center"
              style={{ backgroundColor: ink("action"), borderRadius: radius(), borderCurve: "continuous" }}
            >
              <Text style={{ ...t.type.figure, color: ink("onAction") }}>{radius()} px</Text>
            </View>
          </View>
          <View style={{ gap: t.gap.inline }}>
            <Note>
              外圆角 {t.radius.experiment} px　内缩 {inset()} px
            </Note>
            <Modes
              id="inset"
              label="内缩距离"
              labels={insets.map(String)}
              value={picked()}
              choose={(i) => picked.set(i)}
            />
          </View>
        </View>
      </Section>
      <Section title="间距刻度">
        <View class="flex-row flex-wrap" style={{ gap: t.gap.action }}>
          {Object.values(t.space)
            .filter((n) => n > 0)
            .map((n) => (
              <View class="items-center" style={{ gap: t.gap.inline, width: Math.max(t.space[24], n) }}>
                <View class="justify-end" style={{ height: t.space[48] }}>
                  <View
                    style={{
                      width: t.space[16],
                      height: n,
                      borderRadius: t.radius.small,
                      borderCurve: "continuous",
                      backgroundColor: ink("action"),
                    }}
                  />
                </View>
                <Note>{n}</Note>
              </View>
            ))}
        </View>
      </Section>
      <GridSample />
      <Section title="分组节奏">
        {roles.map(([name, value]) => (
          <View class="flex-row items-center" style={{ gap: t.gap.action }}>
            <Text style={{ ...t.type.nav, width: 112, color: ink("body") }}>{name}</Text>
            <View class="flex-row items-center" style={{ gap: value }}>
              {[0, 1].map(() => (
                <View
                  style={{
                    width: t.space[24],
                    height: t.space[16],
                    borderRadius: t.radius.small,
                    borderCurve: "continuous",
                    backgroundColor: ink("outline"),
                  }}
                />
              ))}
            </View>
            <Note>{value} px</Note>
          </View>
        ))}
      </Section>
    </>
  );
}

const symbols = [
  ["book", "讲义"],
  ["type", "字体"],
  ["palette", "色彩"],
  ["shape", "圆角"],
  ["tiles", "图标"],
  ["cursor", "点击"],
  ["quiz", "练习"],
  ["panel", "侧栏"],
  ["expand", "展开"],
  ["collapse", "收起"],
  ["phone", "手机"],
  ["monitor", "桌面"],
  ["sun", "浅色"],
  ["moon", "深色"],
  ["back", "上一步"],
  ["next", "下一步"],
  ["reset", "重置"],
  ["swap", "切换"],
  ["check", "确认"],
  ["close", "关闭"],
  ["stack", "图层"],
  ["motion", "动效"],
] as const;
function Icons() {
  const selected = signal(0);
  const size = signal(1);
  const scale = () => (size() ? t.component.icon.size : t.component.icon.inline);
  const current = () => symbols[selected()];
  return (
    <>
      <Heading title="图标" label="基础样式" />
      <View class="flex-row items-center flex-wrap" style={{ gap: t.gap.block }}>
        <View
          class="items-center justify-center"
          style={{
            width: 96,
            height: 96,
            backgroundColor: ink("experiment"),
            borderRadius: t.radius.experiment,
            borderCurve: "continuous",
          }}
        >
          <SymbolIcon name={current()[0]} active size={scale() * 3} />
        </View>
        <View style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.navSelected, color: ink("title") }}>
            {current()[1]}　{current()[0]}
          </Text>
          <Modes
            id="size"
            label="图标尺寸"
            labels={["16 px", "20 px"]}
            value={size()}
            choose={(i) => size.set(i)}
          />
        </View>
      </View>
      <View class="flex-row flex-wrap" style={{ gap: t.gap.label }}>
        {symbols.map(([name, label], i) => (
          <SymbolSample
            name={name}
            label={label}
            selected={selected() === i}
            size={scale()}
            onPress={() => selected.set(i)}
          />
        ))}
      </View>
    </>
  );
}
