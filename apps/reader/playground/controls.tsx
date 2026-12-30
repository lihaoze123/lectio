// Every control there is, to be tried, and what each is for.
import { Text, View, signal, type JSX } from "nsh";
import { Action } from "../src/ui/design/button";
import { Empty } from "../src/ui/design/waiting";
import { waiting } from "../src/ui/design/motion";
import { Check } from "../src/ui/design/check";
import { Blank, Draft } from "../src/ui/design/field";
import { Ask, Bubble, Menu, Panel } from "../src/ui/design/floating";
import { Option, Options } from "../src/ui/design/option";
import { Range } from "../src/ui/design/range";
import { Row, Rows } from "../src/ui/design/row";
import { Scale } from "../src/ui/design/scale";
import { SearchBox } from "../src/ui/design/search";
import { Segmented } from "../src/ui/design/segmented";
import { IconTap, Tap } from "../src/ui/design/tap";
import { compact, ink, t, tint, tool } from "../src/ui/design/theme";
import { Heading, Note, Section } from "../src/ui/design/type";
import { Pace } from "./pace";
import { Panel as Board } from "../src/content/stage";

/** One control: what it is called, here and in the code, what it is for, and itself. */
function One(props: { title: string; name: string; says: string; children: JSX.Element }) {
  return (
    <View style={{ gap: t.gap.intro }}>
      <View style={{ gap: t.gap.label }}>
        <View class="flex-row items-baseline" style={{ gap: t.gap.inline }}>
          <Text style={{ ...tool.content, fontWeight: t.weight.medium, color: ink("title") }}>{props.title}</Text>
          <Text style={{ ...t.type.caption, fontFamily: t.font.code, color: ink("secondary") }}>{props.name}</Text>
        </View>
        <Note>{props.says}</Note>
      </View>
      {props.children}
    </View>
  );
}

// Further from the next one than anything within it.
const Apart = (props: { children: JSX.Element }) => <View style={{ gap: t.space[32] }}>{props.children}</View>;

// The four that open something look alike here: what opens is the point.
const Opener = (props: { id: string; label: string; onPress?: () => void }) => (
  <Tap id={props.id} popup label={props.label} rest={ink("experiment")} onPress={props.onPress} class="items-center justify-center self-start" style={{ minHeight: t.hit.touch, paddingHorizontal: t.space[16] }}>
    <Text style={{ ...t.type.control, color: ink("title") }}>{props.label}</Text>
  </Tap>
);

export function Controls() {
  const [on, step, level, amount] = [signal(0), signal(0), signal(-1), signal(3)];
  const [agree, bubble, panel, ask] = [signal(false), signal(false), signal(false), signal(false)];
  const wait = waiting();
  const work = (ms: number) => () => {
    if (wait.on()) return;
    wait.start();
    setTimeout(() => wait.done(() => {}), ms);
  };
  const [page, words, query] = [signal(""), signal(""), signal("")];
  return (
    <View style={{ gap: t.pilot.gap.section }}>
      <Heading title="控件" label="交互组件" />
      <Pace says="页面和教具只用这里的控件，都可以试。" />
      <Section title="做一件事">
        <Apart>
        <One title="按钮" name="Action" says="有名字的按钮。每页只有一个蓝色的，指向最可能的下一步。">
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <Action id="control-primary" variant="primary" label="开始练习" onPress={() => {}} />
            <Action id="control-secondary" variant="secondary" label="再练一次" onPress={() => {}} />
            <Action id="control-quiet" size="large" label="稍后" onPress={() => {}} />
          </View>
        </One>
        <One title="在等的按钮" name="waiting" says="不到 0.3 秒就好的什么都不说。更久才改说“正在……”，宽度不变，这时再按没有用。">
          <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
            <Action id="control-slow" variant="secondary" label="导入，要 2 秒" doing="正在导入" busy={wait.told()} onPress={work(2000)} />
            <Action id="control-quick" variant="secondary" label="导入，要 0.2 秒" onPress={work(200)} />
          </View>
        </One>
        <One title="图标按钮" name="IconTap" says="只有图标，用在谁都认得的动作上。">
          <View class="flex-row" style={{ gap: t.gap.label }}>
            <IconTap id="control-search" name="search" label="查找" onPress={() => {}} />
            <IconTap id="control-more" name="more" label="更多操作" onPress={() => {}} />
          </View>
        </One>
        <One title="列表行" name="Row" says="列表里的一行，按下去打开它说的东西。">
          <Rows>
            <Row id="control-row" title="分页" right="学完了" trailing onPress={() => {}} />
            <Row id="control-row-2" title="请求分页" right="正在学" trailing onPress={() => {}} />
          </Rows>
        </One>
        <One title="能按的面" name="Tap" says="其他能按的东西。只能按的卡片有薄边，会动的方块有厚边。">
          <View class="flex-row flex-wrap" style={{ gap: t.gap.action }}>
            {([["不带边"], ["薄边", "card"], ["厚边", "block"]] as const).map(([name, raised]) => (
              <Tap
                id={"control-tap-" + (raised ?? "flat")}
                label={name}
                raised={raised}
                rest={raised ? tint("tile") : ink("experiment")}
                class="items-center justify-center"
                style={{ width: t.space[48] * 2, height: t.space[48] + t.space[8] }}
              >
                <Text style={{ ...tool.content, color: ink("title") }}>{name}</Text>
              </Tap>
            ))}
          </View>
        </One>
        </Apart>
      </Section>
      <Section title="选和填">
        <Apart>
        <One title="分段选择" name="Segmented" says="两到四个设置里选一个，马上生效。">
          <Segmented id="control-segmented" label="外观" labels={["跟随系统", "浅色", "深色"]} value={on()} choose={(i) => on.set(i)} />
        </One>
        <One title="搜索框" name="SearchBox" says="边输边找。">
          <View class="flex-row">
            <SearchBox id="control-find" label="查找" placeholder="查找知识点" value={query()} change={(v) => query.set(v)} ready={() => {}} submit={() => {}} />
          </View>
        </One>
        <One title="勾选框" name="Check" says="顺带再做一件事，不选也能继续。">
          <Check id="control-check" label="同时清除学习记录" on={agree()} change={(v) => agree.set(v)} />
        </One>
          <Board id="control-board">
            {(width) => (
              <View style={{ gap: t.space[32] }}>
                <One title="选项" name="Option" says="题目的选项。选完还要按检查，检查前随时能改。">
                  <Options label="先看哪里">
                    {["快表", "页表"].map((label, i) => (
                      <Option id={"control-option-" + i} label={label} on={step() === i} locked={false} onChange={() => step.set(i)} />
                    ))}
                  </Options>
                </One>
                <One title="分档" name="Scale" says="有高低顺序的几档，可以按，也可以拖。">
                  <Scale id="control-scale" label="把握" levels={["还讲不清", "要看图", "能举例"]} width={width} value={level} locked={() => false} />
                </One>
                <One title="滑块" name="Range" says={"调一个数，拖动时马上看到结果。现在是 " + amount() + "。"}>
                  <Range id="control-range" label="页框数" min={1} max={7} step={1} value={amount()} change={(v) => amount.set(v)} />
                </One>
                <One title="填空" name="Blank" says="句子里的空，写几个字。">
                  <Blank id="control-blank" label="页号" value={page()} change={(v) => page.set(v)} width={80} height={40} max={6} digits locked={false} submit={() => {}} />
                </One>
                <One title="写一段" name="Draft" says="写一两句自己的话。">
                  <Draft id="control-draft" label="你的解释" placeholder="想到什么先写什么" value={words()} height={104} locked={false} onChange={(v) => words.set(v)} />
                </One>
              </View>
            )}
          </Board>
        </Apart>
      </Section>
      <Section title="浮在页面上">
        <View class="flex-row flex-wrap" style={{ columnGap: t.space[48], rowGap: t.space[32] }}>
          <One title="气泡" name="Bubble" says="就地多说几句。">
            <Bubble
              open={bubble()}
              change={(v) => bubble.set(v)}
              width={t.reader.side}
              padding={t.space[16]}
              trigger={<Opener id="control-bubble" label="出处" />}
            >
              <Text style={{ ...t.type.nav, color: ink("body") }}>点别处就关上。</Text>
            </Bubble>
          </One>
          <One title="菜单" name="Menu" says="几个不常用的动作。">
            <Menu
              minWidth={t.space[48] * 3}
              groups={[[{ id: "control-export", title: "导出网页", run: () => {} }], [{ id: "control-remove", title: "移除这门课", run: () => ask.set(true) }]]}
              trigger={<Opener id="control-menu" label="更多" />}
            />
          </One>
          <One title="面板" name="Panel" says="一整块内容，如目录。">
            <Opener id="control-panel" label="目录" onPress={() => panel.set(true)} />
          </One>
          <One title="空状态" name="Empty" says="空位是该放在这里的东西的形状。中间一格放着能做的那件事，和下面的按钮一样。">
            <Empty of="book" icon="add" title="还没有课程" says="导入 .lectio 课程文件就可以开始学。" way={{ id: "control-empty", label: "导入课程", run: () => {} }} />
          </One>
          <One title="确认" name="Ask" says="不能恢复的事，先问一句。">
            <Opener id="control-ask" label="移除" onPress={() => ask.set(true)} />
          </One>
        </View>
      </Section>
      <Panel open={panel()} title="目录" low={compact()} close={() => panel.set(false)}>
        <View style={{ paddingHorizontal: t.space[24], paddingBottom: t.space[24] }}>
          <Rows>
            <Row id="control-panel-row" title="分页" onPress={() => panel.set(false)} />
          </Rows>
        </View>
      </Panel>
      <Ask
        open={ask()}
        question={{ title: "移除《操作系统》？", body: "学习记录会留着，以后重新导入可以继续学。", act: "移除", also: { title: "同时清除学习记录", warning: "进度和做题记录都会清空，不能恢复。" } }}
        close={() => ask.set(false)}
      />
    </View>
  );
}
