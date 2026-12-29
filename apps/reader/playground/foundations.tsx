import { Text, View, signal } from "nsh";
import { chosen, compact, depth, digit, ink, over, roomy, t, tint, tool, type } from "../src/ui/design/theme";
import { Heading, Note, Paragraph, Section } from "../src/ui/design/type";
import { Swatch, SymbolSample } from "../src/ui/design/samples";
import { Segmented } from "../src/ui/design/segmented";
import { SymbolIcon, type SymbolName } from "../src/ui/design/symbols";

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
  const weights = [t.weight.regular, t.weight.medium, t.weight.strong];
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
        <Segmented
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
              图注、标签　{t.type.caption.fontSize} / {t.type.caption.lineHeight}
            </Note>
            <Text style={{ ...t.type.caption, color: ink("secondary") }}>
              初始页框为空，首次装入计为缺页。
            </Text>
          </View>
        </View>
      </Section>
      <Section title="教具层级">
        <Note>学习者要读、要判断的文字不小于 16，宽窄窗口一样大。</Note>
        <View style={{ gap: t.gap.block }}>
          <View style={{ gap: t.gap.label }}>
            <Note>
              题目　{tool.prompt.fontSize} / {tool.prompt.lineHeight}
            </Note>
            <Text style={{ ...tool.prompt, color: ink("title") }}>要访问的页不在内存里，先做什么？</Text>
          </View>
          <View style={{ gap: t.gap.label }}>
            <Note>
              内容　{tool.content.fontSize} / {tool.content.lineHeight}
            </Note>
            <Text style={{ ...tool.content, color: ink("title") }}>挑一页换出，再从磁盘读入这一页。</Text>
          </View>
          <View style={{ gap: t.gap.label }}>
            <Note>
              数字　{digit().fontSize} / {digit().lineHeight}
            </Note>
            <Text style={{ ...digit(), fontFamily: t.font.latin, fontVariant: "tabular-nums", color: ink("title") }}>
              1 2 3 4 5
            </Text>
          </View>
        </View>
      </Section>
      <Section title="界面层级">
        <View style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.nav, color: ink("body") }}>说明与目录　14 / 20　400</Text>
          <Text style={{ ...t.type.control, color: ink("title") }}>按钮　14 / 20　500</Text>
          <Text style={{ ...chosen(), color: ink("title") }}>当前项　14 / 20　500，只换颜色和底</Text>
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
    title: "表面",
    note: "凹槽总比所在表面暗。方块比面板亮，能动的露出厚边。",
    roles: [
      ["canvas", "页面"],
      ["sidebar", "侧栏"],
      ["experiment", "面板"],
      ["well", "凹槽"],
      ["tile", "方块"],
      ["floating", "浮层"],
    ],
  },
  {
    title: "状态",
    note: "半透明，叠在任何表面上都朝同一方向变化。",
    roles: [
      ["hover", "悬停"],
      ["pressed", "按下"],
      ["disabled", "禁用文字"],
      ["scrim", "遮罩"],
    ],
  },
  {
    title: "文字与线条",
    note: "分隔线只作区分。控件边框更深，要能单独看清。",
    roles: [
      ["title", "标题"],
      ["body", "正文"],
      ["secondary", "辅助说明"],
      ["divider", "分隔线"],
      ["outline", "控件边框"],
    ],
  },
  {
    title: "含义",
    note: "蓝色表示操作和选中，绿色正确，红色表示错误和不能恢复的操作，黄色是学习者的标记。对错另有图标或文字。",
    roles: [
      ["action", "主操作"],
      ["onAction", "主操作文字"],
      ["selected", "选中"],
      ["onSelected", "选中文字"],
      ["focus", "焦点"],
      ["success", "正确"],
      ["correctSurface", "正确答案底色"],
      ["error", "错误"],
      ["marker", "学习者标记"],
      ["danger", "不能恢复的操作"],
    ],
  },
  {
    title: "按钮材质",
    note: "只用于主按钮。",
    roles: [
      ["actionGlint", "上沿高光"],
      ["actionTop", "悬停表面"],
      ["actionEdge", "下沿"],
      ["actionPressed", "按下表面"],
    ],
  },
] as const;

const surfaces = [
  ["页面", ["canvas"]],
  ["侧栏", ["sidebar"]],
  ["面板", ["experiment"]],
  ["页面上的凹槽", ["canvas", "well"]],
  ["面板里的凹槽", ["experiment", "well"]],
  ["方块", ["tile"]],
  ["浮层", ["floating"]],
] as const;
const states = [
  ["静止", []],
  ["悬停", ["hover"]],
  ["按下", ["pressed"]],
] as const;

// Every surface under every state, each cell carrying the faintest text allowed on it.
function Layers() {
  return (
    <View testID="color-layers" style={{ gap: t.gap.label }}>
      {surfaces.map(([label, [base, ...rest]]) => (
        <View class="flex-row items-center" style={{ gap: t.gap.inline }}>
          <Text style={{ ...t.type.caption, width: 88, color: ink("secondary") }}>{label}</Text>
          <View
            class="flex-1 flex-row"
            style={{
              overflow: "hidden",
              borderRadius: t.radius.control,
              borderCurve: "continuous",
              boxShadow: "inset 0 0 0 " + t.optical.step + "px " + tint("divider"),
            }}
          >
            {states.map(([state, layers]) => (
              <View
                class="flex-1 items-center justify-center"
                style={{ minHeight: t.component.primary.height, backgroundColor: over(base, ...rest, ...layers) }}
              >
                <Text style={{ ...t.type.caption, color: ink("secondary") }}>{state}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Colors() {
  const width = signal(0);
  return (
    <>
      <Heading title="色彩" label="基础样式" />
      <Note>点按颜色复制色值。切换外观，查看同一用途在另一种主题下的颜色。</Note>
      <View onLayout={(e) => width.set(e.bounds.size.width)} style={{ gap: t.gap.section }}>
        {palettes.map((group) => (
          <Section title={group.title}>
            <Note>{group.note}</Note>
            <If when={group.title === "状态"}>
              <Layers />
            </If>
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
    compact() ? t.grid.compact : roomy() ? t.grid.expanded : t.grid.medium;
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
  const radius = () => Math.max(0, t.pilot.stage.corner - inset());
  const roles = [
    ["图标与文字", t.gap.inline],
    ["段落之间", t.gap.paragraph],
    ["教具上下", t.pilot.gap.tool],
    ["小节之前", t.pilot.gap.section],
    ["教具内边距", t.pilot.stage.inset],
    ["教具内边距，窄屏", t.pilot.stage.compactInset],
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
              borderRadius: t.pilot.stage.corner,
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
              外圆角 {t.pilot.stage.corner} px　内缩 {inset()} px
            </Note>
            <Segmented
              id="inset"
              label="内缩距离"
              labels={insets.map(String)}
              value={picked()}
              choose={(i) => picked.set(i)}
            />
          </View>
        </View>
      </Section>
      <Section title="圆角">
        <View class="flex-row flex-wrap" style={{ gap: t.gap.block }}>
          {(
            [
              [t.pilot.stage.corner, "教具"],
              [t.radius.panel, "收纳框、菜单"],
              [t.radius.control, "按钮、方块"],
              [t.radius.small, "小件"],
            ] as const
          ).map(([corner, name]) => (
            <View class="items-center" style={{ gap: t.gap.inline }}>
              <View
                style={{
                  width: 80,
                  height: 64,
                  backgroundColor: tint("well"),
                  borderRadius: corner,
                  borderCurve: "continuous",
                }}
              />
              <Note>
                {corner}　{name}
              </Note>
            </View>
          ))}
        </View>
      </Section>
      <Section title="阴影">
        <View
          class="flex-row flex-wrap"
          style={{
            gap: t.gap.block,
            padding: t.pilot.stage.inset,
            backgroundColor: ink("experiment"),
            borderRadius: t.pilot.stage.corner,
            borderCurve: "continuous",
          }}
        >
          {(
            [
              [undefined, "固定不动"],
              ["rest", "静置"],
              ["lift", "拿起"],
              ["float", "浮层"],
            ] as const
          ).map(([level, name]) => (
            <View class="items-center" style={{ gap: t.gap.action }}>
              <View
                style={{
                  width: 80,
                  height: 64,
                  backgroundColor: level ? tint("tile") : tint("well"),
                  borderRadius: t.radius.control,
                  borderCurve: "continuous",
                  boxShadow: level ? depth(level) : undefined,
                }}
              />
              <Note>{name}</Note>
            </View>
          ))}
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

// Every icon there is. One that is added and not named here fails the type check.
const named: Record<SymbolName, string> = {
  path: "学习、连线",
  play: "播放",
  pause: "暂停",
  quiz: "练习",
  person: "我的",
  shelf: "书架",
  gear: "设置",
  settings: "调节",
  search: "查找",
  book: "讲义",
  library: "教材库",
  add: "添加",
  plus: "放大",
  minus: "缩小",
  more: "更多",
  back: "上一步",
  next: "下一步",
  reset: "重置",
  swap: "切换",
  check: "确认",
  close: "关闭",
  caution: "注意",
  menu: "目录",
  right: "进入",
  down: "展开下级",
  expand: "展开",
  collapse: "收起",
  panel: "侧栏",
  panelOpen: "打开侧栏",
  sun: "浅色",
  moon: "深色",
  automatic: "跟随系统",
  phone: "手机",
  monitor: "桌面",
  type: "字体",
  palette: "色彩",
  shape: "圆角",
  tiles: "图标",
  cursor: "点击",
  motion: "动效",
  demo: "演示",
  stack: "图层、放置",
  sort: "分类",
  match: "配对",
  assemble: "拼装",
  marker: "标记",
  blank: "填空",
  judge: "判断",
  single: "单选",
  multiple: "多选",
  recall: "回忆",
  reveal: "揭示",
  rate: "自评",
  rubric: "评价要点",
};
const symbols = Object.entries(named) as [SymbolName, string][];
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
            borderRadius: t.radius.panel,
            borderCurve: "continuous",
          }}
        >
          <SymbolIcon name={current()[0]} active size={scale() * 3} />
        </View>
        <View style={{ gap: t.gap.inline }}>
          <Text style={{ ...chosen(), color: ink("title") }}>
            {current()[1]}　{current()[0]}
          </Text>
          <Segmented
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
