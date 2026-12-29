// The motion system: one section for each reason a motion exists, each to be tried and
// played again. These are the controls of the app itself, not pictures of them.
import { Text, View, createAnimatedValue, signal } from "nsh";
import { Action } from "../src/ui/design/button";
import { ChoiceList } from "../src/ui/design/choice";
import { depth, ink, t, tint, tool, scaled } from "../src/ui/design/theme";
import { race, springy } from "../src/ui/design/motion";
import { Segmented } from "../src/ui/design/segmented";
import { slidingThumb } from "../src/ui/design/thumb";
import { Heading, Paragraph, Section } from "../src/ui/design/type";
import { Touched } from "./compose/blocks";
import { felt } from "./compose/lesson";
import type { Look } from "./compose/link";
import { Tile, Tiles } from "./flow/blocks";
import { createFlow } from "./flow/course";
import { Spot, tabs } from "./flow/dock";
import { Node } from "./flow/map";
import { isPoint } from "./flow/outline";
import { Pace } from "./pace";
import { Beats, Comings, Loose, Praise, Stops } from "./motion";
import { Panel } from "./stage";

const nothing = () => {};

export function MotionSystem() {
  return (
    <>
      <Heading title="动效" label="交互组件" />
      <Pace trial says={springy() ? "新的动效正在试用，其他样例页也一起换了。" : "先按正常速度试手感，想看清先后再放慢。"} />
      <Section title="新旧并排">
        <Paragraph markdown="两条同时出发，上面是原来的，下面是新的。走到一半再按一次，看它怎么折回来。" />
        <Race />
      </Section>
      <Section title="三条规则">
        <Paragraph markdown="**一次操作只有一样东西在动**，其余只换颜色。" />
        <Paragraph markdown="**越常按的越安静**。底栏天天点，滑到位就停。答对了，才跳一下。" />
        <Paragraph markdown="**只演一次，随时能打断**。再打开时是静止的，连点从半路接着走。" />
      </Section>
      <Section title="回应">
        <Paragraph markdown="手指碰到的东西马上有反应。按住时沉下去，松开时弹回一两个像素。" />
        <Presses />
      </Section>
      <Section title="就位">
        <Paragraph markdown="界面自己的部件换个位置，减速停住，不回弹。" />
        <Places />
        <Stops />
      </Section>
      <Section title="落定">
        <Paragraph markdown="读者做的事有了结果，只有这一样轻弹一次。拖动后松手，它落进框里。" />
        <Loose />
        <Paragraph markdown="答对时，选中的那一个跳一下，手机轻震一次。答错时不动。" />
        <Option />
        <Cube />
      </Section>
      <Section title="完成">
        <Paragraph markdown="学完一步不常发生，可以多演一会儿，但要一样接着一样。节点鼓一下，蓝线长到下一个，下一个再应一声。" />
        <Way />
        <Paragraph markdown="做完一轮，知识点依次弹出来。" />
        <Results />
        <Paragraph markdown="一组全对时依次变绿。学完一节，对勾写得大一些。" />
        <Praise />
      </Section>
      <Section title="讲解">
        <Paragraph markdown="让人看清谁去了哪里。新来的先站在旁边，最早的让出位置，其余依次左移，新的落进空位。能停在半路，往回拖就倒着演。" />
        <Beats />
      </Section>
      <Section title="出入">
        <Paragraph markdown="菜单从按钮旁长出，离开时更快。展开内容时，下方文字直接让位。" />
        <Comings />
      </Section>
    </>
  );
}

const lanes = [
  { title: "滑块", size: "small", width: 48 },
  { title: "卡片", size: "medium", width: 48 },
  { title: "面板", size: "large", width: 96 },
  { title: "松手落下", size: "land", width: 48 },
] as const;

/** The same way at the same time, once as it was and once as it could be. */
function Race() {
  const kind = signal(0);
  const there = signal(false);
  const [was, now] = [createAnimatedValue(0), createAnimatedValue(0)];
  const lane = () => lanes[kind()];
  const thing = () => t.space[48] * (lane().width / 48);
  const reset = (i: number) => {
    kind.set(i);
    there.set(false);
    was.set(0);
    now.set(0);
  };
  return (
    <Panel id="race">
      {(width) => {
        const go = () => {
          there.set(!there());
          race(was, now, there() ? width() - thing() : 0, width() - thing(), lane().size);
        };
        return (
          <>
            <Segmented id="race-kind" label="比哪一种" labels={lanes.map((l) => l.title)} value={kind()} choose={reset} />
            {([["原来的", was], ["新的", now]] as const).map(([name, x]) => (
              <View style={{ gap: t.gap.label }}>
                <Text style={{ ...t.type.caption, color: ink("secondary") }}>{name}</Text>
                <View style={{ height: t.space[48], borderRadius: t.radius.control, borderCurve: "continuous", backgroundColor: tint("well") }}>
                  <View
                    style={{
                      width: thing(),
                      height: t.space[48],
                      borderRadius: t.radius.control,
                      borderCurve: "continuous",
                      backgroundColor: tint("tile"),
                      boxShadow: depth("rest"),
                      transform: [{ translateX: x }],
                    }}
                  />
                </View>
              </View>
            ))}
            <View class="flex-row">
              <Action id="race-go" size="large" variant="secondary" icon="play" label={there() ? "回去" : "出发"} onPress={go} />
            </View>
          </>
        );
      }}
    </Panel>
  );
}

function Presses() {
  const flow = createFlow();
  const point = flow.steps().filter(isPoint).find((p) => flow.isDone(p))!;
  return (
    <Panel id="lively-press">
      {() => (
        <>
          <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
            <Action id="lively-primary" variant="primary" label="开始复习" onPress={nothing} />
            <Action id="lively-secondary" size="large" variant="secondary" label="先学不会的" onPress={nothing} />
            <Action id="lively-quiet" size="large" icon="reset" label="再试一次" onPress={nothing} />
          </View>
          <Tile flow={flow} point={point} onPress={nothing} />
        </>
      )}
    </Panel>
  );
}

function Places() {
  const at = signal(0);
  const { Thumb, measure } = slidingThumb(at);
  return (
    <Panel id="lively-tabs">
      {() => (
        <View
          class="flex-row w-full self-center"
          style={{
            maxWidth: t.container.sequence,
            padding: t.space[4],
            gap: t.space[4],
            borderRadius: t.radius.dock,
            borderCurve: "continuous",
            backgroundColor: ink("floating"),
            boxShadow: depth("float"),
          }}
        >
          <Thumb lit corner={t.radius.experiment} />
          {tabs().map((tab, i) => (
            <View class="flex-1" onLayout={measure(i)}>
              <Spot id={"lively-tab-" + tab.id} icon={tab.icon} title={tab.title} here={at() === i} onPress={() => at.set(i)} />
            </View>
          ))}
        </View>
      )}
    </Panel>
  );
}

// A piece of the map with a course of its own. Finishing a step brings the reader
// back to it, so it is drawn anew, as it is in the app.
function Way() {
  const flow = signal(createFlow());
  const visit = signal(0);
  const steps = () => {
    const all = flow().steps();
    const from = all.findIndex((s) => s.id === "why");
    return all.slice(from, from + 4);
  };
  const over = () => steps().slice(0, 3).every((s) => flow().isDone(s));
  const go = () => {
    if (over()) flow.set(createFlow());
    else flow().finish(steps().find((s) => !flow().isDone(s))!.id);
    visit.update((n) => n + 1);
    // Whoever draws the map has seen it by then. It is told once.
    requestAnimationFrame(() => flow().fresh.set(undefined));
  };
  // On the page itself, as the map is: its gray nodes would drown in a gray panel.
  return (
    <View testID="lively-way" style={{ gap: t.gap.action }}>
      {/* The nodes only show the way here. What they open belongs to the map. */}
      <View accessible={false} class="w-full self-center" style={{ maxWidth: t.window.short, pointerEvents: "none" }}>
        <Each of={[visit()]} key={(n) => n}>
          {() => (
            <View>
              {steps().map((step, i) => (
                <Node flow={flow()} step={step} index={i} before={steps()[i - 1]} current={flow().next()?.id === step.id} open={nothing} />
              ))}
            </View>
          )}
        </Each>
      </View>
      <View class="items-center">
        <Action id="lively-finish" variant={over() ? "secondary" : "primary"} size="large" swapLabel icon={over() ? "reset" : "check"} label={over() ? "从头再来" : "学完这一个"} onPress={go} />
      </View>
    </View>
  );
}

const waysOut = ["最早装入的那一页", "最久没用的那一页", "页号最小的那一页"];

function Option() {
  const value = signal<number | null>(null);
  const checked = signal(false);
  felt({ checked, passed: () => value() === 0 });
  const again = () => {
    checked.set(false);
    value.set(null);
  };
  return (
    <Panel id="lively-option">
      {() => (
        <>
          <Text style={{ ...tool.prompt, color: ink("title") }}>FIFO 先换出哪一页？</Text>
          <ChoiceList
            id="lively-choice"
            prompt="FIFO 先换出哪一页？"
            options={waysOut}
            value={value()}
            correctIndex={checked() ? 0 : undefined}
            onSelect={(i) => value.set(i)}
          />
          <View class="flex-row justify-end">
            <Action
              id="lively-check"
              variant={checked() ? "secondary" : "primary"}
              size="large"
              swapLabel
              icon={checked() ? "reset" : "check"}
              label={checked() ? "再试一次" : "检查答案"}
              disabled={value() === null}
              onPress={() => (checked() ? again() : checked.set(true))}
            />
          </View>
        </>
      )}
    </Panel>
  );
}

const pages = ["3", "1", "2"];

function Cube() {
  const picked = signal<string | undefined>(undefined);
  const checked = signal(false);
  felt({ checked, passed: () => picked() === pages[0] });
  const look = (id: string): Look => (picked() !== id ? "plain" : !checked() ? "picked" : id === pages[0] ? "right" : "wrong");
  return (
    <Panel id="lively-cube">
      {() => (
        <>
          <Text style={{ ...tool.prompt, color: ink("title") }}>三页从左到右依次装入，FIFO 先换出哪个？</Text>
          <View class="flex-row justify-center" style={{ gap: t.space[8], paddingTop: t.pilot.block.hop }}>
            {pages.map((page) => (
              <Touched
                id="lively-block"
                item={{ id: page, text: page, name: "第 " + page + " 页" }}
                link={{ look, press: (id) => picked.set(id), locked: checked }}
                size={scaled(t.space[48])}
                hue="plain"
              />
            ))}
          </View>
          <View class="flex-row justify-end">
            <Action
              id="lively-cube-check"
              variant={checked() ? "secondary" : "primary"}
              size="large"
              swapLabel
              icon={checked() ? "reset" : "check"}
              label={checked() ? "再试一次" : "检查答案"}
              disabled={picked() === undefined}
              onPress={() => {
                if (checked()) picked.set(undefined);
                checked.set(!checked());
              }}
            />
          </View>
        </>
      )}
    </Panel>
  );
}

function Results() {
  const flow = createFlow();
  const all = flow.steps().filter(isPoint).filter((p) => flow.isDone(p)).slice(-6);
  const round = signal(0);
  return (
    <Panel id="lively-results">
      {() => (
        <>
          <Each of={[round()]} key={(n) => n}>
            {(n) => (
              <Tiles>
                {all.map((point, i) => (
                  <Tile flow={flow} point={point} turn={{ index: i, count: all.length, still: n() === 0 }} onPress={nothing} />
                ))}
              </Tiles>
            )}
          </Each>
          <View class="flex-row">
            <Action id="lively-again" size="large" variant="secondary" icon="play" label="播放" onPress={() => round.update((n) => n + 1)} />
          </View>
        </>
      )}
    </Panel>
  );
}
