// Everything that answers with a little bounce, in one place, each to be tried and
// played again. These are the controls of the app itself, not pictures of them.
import { Text, View, signal } from "nsh";
import { Action } from "../src/ui/design/button";
import { ChoiceList } from "../src/ui/design/choice";
import { depth, ink, t, tool } from "../src/ui/design/theme";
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
import { Panel } from "./motion";
import { scaled } from "./primitives/kit";

const nothing = () => {};

export function Lively() {
  return (
    <>
      <Heading title="灵动的动效" label="交互组件" />
      <Pace says="先按正常速度试手感，想看清先后再放慢。" />
      <Section title="按下和松开">
        <Paragraph markdown="按住不放，它沉下去。松开时轻轻弹回来。能按的才有厚度。" />
        <Presses />
      </Section>
      <Section title="换一页">
        <Paragraph markdown="浅蓝底滑到新的一项，图标轻跳一下。来回快点几次，它会从半路转向。" />
        <Places />
      </Section>
      <Section title="学完一节">
        <Paragraph markdown="学完的节点先鼓一下，蓝线长到下一个，下一个再应一声。" />
        <Way />
      </Section>
      <Section title="答对了">
        <Paragraph markdown="选中的那项轻跳一下，手机还会轻震一次。答错时不动。" />
        <Option />
        <Paragraph markdown="方块跳得高一些。" />
        <Cube />
      </Section>
      <Section title="练习结果">
        <Paragraph markdown="做完一轮，这一轮的知识点依次弹出来。" />
        <Results />
      </Section>
    </>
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
