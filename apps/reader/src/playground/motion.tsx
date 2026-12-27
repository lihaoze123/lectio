import { Text, View, signal, type JSX } from "nsh";
import { Menu, MenuItem } from "nsh/base";
import { sample } from "../lab/sample.generated";
import { Action, StepActions } from "../ui/design/button";
import { FinishMark } from "../ui/design/choice";
import { Disclosure } from "../ui/design/disclosure";
import { PageQueue, fifoModel } from "../ui/design/fifo";
import { menuMotion, menuSurface, respond, wave } from "../ui/design/motion";
import { Modes } from "../ui/design/samples";
import { Note, Paragraph, Section } from "../ui/design/type";
import { depth, hit, ink, over, ring, stageCorner, stageInset, t, tint, tool } from "../ui/design/theme";
import { Stage } from "./stage";
import { Piece, inside, scaled, type Box } from "./primitives/kit";

// One small thing to try for each reason a motion exists.
export function MotionKinds() {
  return (
    <>
      <Section title="就位">
        <Paragraph markdown="滑块有自己的轨道，减速停住，不会冲过头。" />
        <Stops />
      </Section>
      <Section title="落定">
        <Paragraph markdown="拖动纸片后松手，它带一点回弹落下。点选移动时不回弹。" />
        <Loose />
      </Section>
      <Section title="讲解">
        <Paragraph markdown="换页分三拍。最老的页先离开，其余页补位，新页排到队尾。连续快按时会自动加快。" />
        <Beats />
        <Paragraph markdown="一组全对时依次变绿。学完一节时，对勾写得大一些。" />
        <Praise />
      </Section>
      <Section title="出入">
        <Paragraph markdown="菜单从按钮旁长出，离开时更快。展开内容时，下方文字直接让位，不跟着滑动。" />
        <Comings />
      </Section>
    </>
  );
}

function Panel(props: { id: string; children: (width: () => number) => JSX.Element }) {
  const width = signal(0);
  const inset = () => stageInset(width());
  return (
    <Stage>
      <View
        testID={props.id}
        selectable={false}
        onLayout={(e) => width.set(e.bounds.size.width)}
        style={{
          backgroundColor: ink("experiment"),
          borderRadius: stageCorner(width()),
          borderCurve: "continuous",
          gap: t.gap.action,
          padding: inset(),
        }}
      >
        <If when={width() > 0}>{props.children(() => Math.max(0, width() - 2 * inset()))}</If>
      </View>
    </Stage>
  );
}

function Stops() {
  const at = signal(0);
  return (
    <Panel id="kind-place">
      {() => (
        <Modes
          id="stop"
          label="停在哪一页"
          labels={["页 1", "页 2", "页 3", "页 4"]}
          value={at()}
          choose={(i) => at.set(i)}
        />
      )}
    </Panel>
  );
}

function Loose() {
  const side = signal(0);
  const held = signal(false);
  return (
    <Panel id="kind-settle">
      {(width) => {
        const gap = t.space[12];
        const half = () => (width() - gap) / 2;
        const height = scaled(80);
        const well = (i: number): Box => ({ x: i * (half() + gap), y: 0, w: half(), h: height });
        const box = (): Box => {
          const w = Math.min(half() - 2 * gap, scaled(120));
          const h = scaled(t.hit.touch);
          const b = well(side());
          return { x: b.x + (b.w - w) / 2, y: (b.h - h) / 2, w, h };
        };
        return (
          <View style={{ height }}>
            {[0, 1].map((i) => (
              <View
                accessible={false}
                class="absolute"
                style={{
                  left: well(i).x,
                  top: 0,
                  width: well(i).w,
                  height,
                  borderRadius: t.radius.panel,
                  borderCurve: "continuous",
                  backgroundColor: tint("well"),
                }}
              />
            ))}
            <Piece
              id="loose"
              label="第 5 页"
              place={side() ? "在右边，按下移到左边" : "在左边，按下移到右边"}
              centered
              box={box}
              width={width}
              held={held}
              locked={() => false}
              onPress={() => side.set(1 - side())}
              onDrag={() => {}}
              onDrop={(x, y, finished) => {
                if (!finished) return;
                const to = [0, 1].findIndex((i) => inside(well(i), x, y));
                if (to >= 0) side.set(to);
              }}
            />
          </View>
        );
      }}
    </Panel>
  );
}

function Beats() {
  // Three frames are full after step 3, so every fault from here replaces a page.
  const model = fifoModel(sample.blocks.find((b) => b.kind === "fifo")!, 3);
  const { step, seek, trace } = model;
  const last = trace.sequence.length;
  const result = () => {
    const page = trace.sequence[step() - 1];
    const now = trace.three[step()];
    if (now.outcome === "hit") return "第 " + page + " 页命中，队列不变。";
    const out = trace.three[step() - 1].queue.find((n) => !now.queue.includes(n));
    return (out === undefined ? "" : "第 " + out + " 页离开，") + "第 " + page + " 页进来。";
  };
  return (
    <Panel id="kind-teach">
      {(width) => (
        <>
          <PageQueue model={model} count={3} paired={false} available={width()} />
          <Text
            testID="beats-result"
            accessibilityLiveRegion="polite"
            style={{ ...t.type.nav, textAlign: "center", color: ink("body"), fontVariant: "tabular-nums" }}
          >
            {result()}
          </Text>
          <View class="items-center">
            <StepActions
              id="beats"
              first={step() === 3}
              last={step() === last}
              previous={() => seek(Math.max(3, step() - 1), true)}
              next={() => seek(Math.min(last, step() + 1), true)}
            />
          </View>
        </>
      )}
    </Panel>
  );
}

const order = ["查页表", "找页框", "读磁盘", "改页表"];

function Praise() {
  const checked = signal(false);
  const finished = signal(false);
  return (
    <Panel id="kind-praise">
      {(width) => {
        const columns = () => (width() < t.container.sequence / 2 + 80 ? 2 : 4);
        const height = scaled(t.hit.touch);
        const gap = t.space[8];
        const w = () => (width() - gap * (columns() - 1)) / columns();
        return (
          <>
            <View style={{ height: (4 / columns()) * (height + gap) - gap }}>
              {order.map((label, i) => (
                <Piece
                  id={"praise-" + i}
                  label={label}
                  place={"第 " + (i + 1) + " 步"}
                  box={() => ({
                    x: (i % columns()) * (w() + gap),
                    y: Math.floor(i / columns()) * (height + gap),
                    w: w(),
                    h: height,
                  })}
                  width={width}
                  held={() => false}
                  locked={() => true}
                  verdict={() => (checked() ? "right" : undefined)}
                  turn={() => wave(i, order.length)}
                  onPress={() => {}}
                  onDrag={() => {}}
                  onDrop={() => {}}
                />
              ))}
            </View>
            <View class="flex-row items-center" style={{ minHeight: t.space[32], gap: t.gap.inline }}>
              <If when={finished()} else={<Note>完成标记会写在这里。</Note>}>
                <FinishMark />
                <Text testID="praise-done" style={{ ...t.type.control, color: ink("title") }}>
                  学完了缺页处理的四步
                </Text>
              </If>
            </View>
            <View class="flex-row flex-wrap" style={{ gap: t.gap.inline }}>
              <Action
                id="praise-check"
                size="large"
                swapLabel
                icon={checked() ? "reset" : "check"}
                label={checked() ? "清除" : "一组全对"}
                onPress={() => checked.set(!checked())}
              />
              <Action
                id="praise-finish"
                size="large"
                swapLabel
                icon={finished() ? "reset" : "check"}
                label={finished() ? "清除标记" : "学完一节"}
                onPress={() => finished.set(!finished())}
              />
            </View>
          </>
        );
      }}
    </Panel>
  );
}

function Comings() {
  const open = signal(false);
  const picked = signal("第 7 步");
  return (
    <Panel id="kind-enter">
      {() => (
        <>
          <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.inline }}>
            <Menu
              align="start"
              offset={t.space[4]}
              margin={t.space[12]}
              popupStyle={{
                borderRadius: t.radius.panel,
                borderCurve: "continuous",
                padding: t.space[4],
                backgroundColor: ink("floating"),
                boxShadow: depth("float"),
                ...menuSurface("top left"),
              }}
              {...menuMotion()}
              trigger={
                <View
                  testID="kind-menu"
                  role="button"
                  accessibilityLabel={"选择步骤，" + picked()}
                  class="items-center justify-center"
                  style={{
                    minHeight: hit(t.component.primary.height),
                    paddingHorizontal: t.space[12],
                    borderRadius: t.radius.control,
                    borderCurve: "continuous",
                    backgroundColor: tint("well"),
                    transitionProperty: "background-color",
                    transitionDuration: respond(),
                  }}
                  hoverStyle={{ backgroundColor: over("experiment", "well", "hover") }}
                  activeStyle={{ backgroundColor: over("experiment", "well", "pressed") }}
                  focusVisibleStyle={{ boxShadow: ring() }}
                >
                  <Text style={{ ...t.type.control, color: ink("title") }}>菜单，{picked()}</Text>
                </View>
              }
            >
              {["第 7 步", "第 8 步", "第 9 步"].map((label) => (
                <MenuItem
                  testID={"kind-item-" + label}
                  accessibilityLabel={label}
                  onSelect={() => picked.set(label)}
                  class="flex-row items-center"
                  style={{
                    minHeight: hit(t.component.button.height),
                    paddingHorizontal: t.space[12],
                    borderRadius: t.radius.control,
                    borderCurve: "continuous",
                  }}
                  focusStyle={{ backgroundColor: ink("hover") }}
                  activeStyle={{ backgroundColor: ink("pressed") }}
                >
                  <Text style={{ ...t.type.control, color: ink("body") }}>{label}</Text>
                </MenuItem>
              ))}
            </Menu>
            <Action
              id="kind-expand"
              size="large"
              label={open() ? "收起说明" : "展开说明"}
              expanded={open()}
              swapLabel
              onPress={() => open.set(!open())}
            />
          </View>
          <View>
            <Disclosure open={open()} id="kind-detail">
              <View style={{ paddingBottom: t.gap.inline }}>
                <Text style={{ ...tool.content, color: ink("body") }}>
                  第 7 步访问第 5 页，三个页框里没有它，所以换出最早进来的一页。
                </Text>
              </View>
            </Disclosure>
            <Text testID="kind-below" style={{ ...t.type.nav, color: ink("secondary") }}>
              这一行会直接让到下方。
            </Text>
          </View>
        </>
      )}
    </Panel>
  );
}
