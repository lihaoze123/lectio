import { Image, View, fontScale, keymap, platform, signal, type ViewRef } from "nsh";
import { sample } from "../lab/sample.generated";
import { FifoDemo, fifoModel } from "../ui/design/fifo";
import { Heading, Paragraph, Section } from "../ui/design/type";
import { compact, reduced, t } from "../ui/design/theme";
import memory from "./memory.svg";
import { Walkthrough, QueueSnapshot } from "./queues";
import { Checkpoint } from "./practice";
import { Stage } from "./stage";

// Let an open table of contents handle Escape before the inline comparison.
function ComparisonKeys(props: { close: () => void }) {
  keymap.bind("escape", props.close, { when: "notEditing" });
  return <></>;
}

export function Lesson(props: { menuOpen: boolean }) {
  const model = fifoModel(sample.blocks.find((b) => b.kind === "fifo")!);
  const width = signal(0);
  let experiment: ViewRef | undefined;
  const revisit = (link: string) => {
    model.go(link);
    experiment?.reveal({ vertical: "nearest", animated: !reduced() });
  };
  const artHeight = t.type.control.lineHeight + t.gap.inline + t.type.regular.title.lineHeight;
  return (
    <View onLayout={(e) => width.set(e.bounds.size.width)}>
      <View style={{ gap: t.gap.paragraph }}>
        <View class="flex-row items-center justify-between">
          <View class="flex-1">
            <Heading label="页面置换" id="lecture-title" title={["页框越多，", "缺页越少吗？"]} />
          </View>
          <If when={!compact() && width() / fontScale() >= t.container.compare}>
            <Image
              testID="lecture-art"
              src={memory}
              accessible={false}
              style={{ aspectRatio: 208 / 130, height: artHeight, objectFit: "contain" }}
            />
          </If>
        </View>
        <Paragraph
          prose
          id="lecture-intro"
          markdown="先进先出（FIFO）只看**装入顺序**。读到已有的页就命中，队列不动。缺页时若没有空位，最早装入的页先让位。"
        />
        <Paragraph
          prose
          id="lecture-guide"
          follow={revisit}
          markdown="先读第 1 到第 4 页，再读第 1、2 页。到[第 6 步](#six)，多一个页框能少几次缺页？"
        />
      </View>
      <If when={platform.desktop && !props.menuOpen && model.comparing()}>
        <ComparisonKeys close={() => model.comparing.set(false)} />
      </If>
      <View
        ref={(node) => {
          experiment = node;
        }}
        style={{ marginTop: t.pilot.gap.tool }}
      >
        <Stage>
          <FifoDemo model={model} />
        </Stage>
      </View>
      <View style={{ marginTop: t.pilot.gap.tool, gap: t.gap.paragraph }}>
        <Paragraph
          id="lecture-three"
          prose
          follow={revisit}
          markdown="只有[三个页框](#three)时，第 4 页挤走了第 1 页。第 5 步重读第 1 页时缺页，调回它又挤走了第 2 页。第 6 步再读第 2 页，又缺页了。"
        />
        <Paragraph
          id="lecture-four"
          prose
          follow={revisit}
          markdown="换成[四个页框](#four)，第 5、6 步都命中，省下两次缺页。可第 1 页也因此一直留在**队首**。"
        />
      </View>
      <View style={{ marginTop: t.pilot.gap.section }}>
        <Section title={["省下的两次缺页", "去哪了？"]}>
          <Walkthrough seek={model.seek} />
          <Paragraph
            id="lecture-reversal"
            prose
            markdown="四个页框这边，先后换出的恰好是马上要读的第 1 页和第 2 页。到第 9 步，两边都已缺页 7 次。"
          />
        </Section>
      </View>
      <View style={{ marginTop: t.pilot.gap.section }}>
        <Section title="最后一步会怎样？" id="lecture-exercise">
          <Paragraph
            id="lecture-total"
            prose
            markdown="第 10、11 步接着读第 3、4 页，两边又各缺页两次，累计都是 9 次。"
          />
          <QueueSnapshot step={11} />
          <Checkpoint onReplay={() => model.go("#end")} />
        </Section>
      </View>
    </View>
  );
}
