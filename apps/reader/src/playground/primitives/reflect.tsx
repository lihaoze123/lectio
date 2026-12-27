import { Text, View, colorScheme, signal } from "nsh";
import { Input } from "nsh/base";
import { place } from "../../ui/design/motion";
import { ink, t, tint } from "../../ui/design/theme";
import { Tile } from "./choose";
import { Bench, scaled, useTask } from "./kit";

function Caption(props: { children: string }) {
  return <Text style={{ ...t.type.caption, color: ink("secondary") }}>{props.children}</Text>;
}

// The learner writes on the same white paper the pieces are cut from.
function Draft(props: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  height: number;
  locked: boolean;
  onChange: (text: string) => void;
}) {
  const focused = signal(false);
  return (
    <Input
      testID={props.id}
      accessibilityLabel={props.label}
      multiline
      maxLength={400}
      value={props.value}
      placeholder={props.placeholder}
      readonly={props.locked}
      onChange={(e) => props.onChange(e.value)}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      style={{
        ...t.type.compact.body,
        height: scaled(props.height),
        paddingHorizontal: t.space[12],
        paddingVertical: t.space[12],
        color: ink("title"),
        backgroundColor: tint("tile"),
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        boxShadow:
          t.pilot.shadow[colorScheme()].rest +
          (focused() && !props.locked ? ", inset 0 0 0 " + t.component.focus.width + "px " + ink("action") : ""),
      }}
    />
  );
}

const reference =
  "FIFO 只看谁先进来，不管哪一页马上还要用。多一个页框，换出的先后就变了，有些快要用到的页反而先被换走，所以缺页可能更多。";

export function Recall() {
  const { checked } = useTask();
  const text = signal("");
  const height = 184;
  const sheet = signal(scaled(height));
  return (
    <Bench
      id="recall"
      title="回忆"
      task="不看讲义，用一两句话解释：FIFO 多了一个页框，缺页为什么可能更多？"
      status={checked() ? "对照一处：你有没有写到换出的先后变了？" : "先写下来，再打开参考写法"}
      ready={text().trim() !== ""}
      checked={checked()}
      labels={["打开对照", "合上再写"]}
      dirty={text() !== ""}
      onClear={() => text.set("")}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {(width) => {
        const wide = () => width() >= 520;
        const column = () => (wide() ? (width() - t.space[12]) / 2 : width());
        return (
          <View style={{ flexDirection: wide() ? "row" : "column", gap: t.space[12] }}>
            <View style={{ width: column(), gap: t.space[4] }}>
              <Caption>你的解释</Caption>
              <Draft
                id="recall-text"
                label="你的解释"
                value={text()}
                placeholder="想到什么先写什么"
                height={wide() ? height : 120}
                locked={checked()}
                onChange={(v) => text.set(v)}
              />
            </View>
            <View style={{ width: column(), gap: t.space[4] }}>
              <Caption>参考写法</Caption>
              <View
                testID="recall-reference"
                onLayout={(e) => sheet.set(e.bounds.size.height)}
                accessible
                accessibilityLabel={checked() ? "参考写法，" + reference : "参考写法，写好后才能打开"}
                accessibilityLiveRegion="polite"
                style={{
                  minHeight: scaled(height),
                  padding: t.space[12],
                  overflow: "hidden",
                  borderRadius: t.radius.control,
                  borderCurve: "continuous",
                  backgroundColor: tint("tile"),
                  boxShadow: t.pilot.shadow[colorScheme()].rest,
                }}
              >
                <Text accessible={false} style={{ ...t.type.compact.body, color: ink("title") }}>
                  {reference}
                </Text>
                {/* The same cover sheet as in Reveal. It slides off once there is something to compare. */}
                <View
                  accessible={false}
                  class="absolute items-center justify-center"
                  style={{
                    left: 0,
                    right: 0,
                    top: 0,
                    bottom: 0,
                    backgroundColor: tint("well"),
                    transform: [{ translateY: checked() ? sheet() : 0 }],
                    transitionProperty: "transform",
                    transitionDuration: place(),
                    transitionTimingFunction: "ease-out",
                  }}
                >
                  <Text style={{ ...t.type.nav, color: ink("body") }}>写好再看</Text>
                </View>
              </View>
            </View>
          </View>
        );
      }}
    </Bench>
  );
}

const draft = "这一页不在内存里，程序就出错停下了。";
const criteria = ["写明页表项的存在位是 0", "写出由内核读入这一页", "写出原来的指令会重新执行"];

export function Rubric() {
  const { checked } = useTask();
  const text = signal(draft);
  const met = signal<number[]>([]);
  // "None yet" is an answer. An empty list alone could mean the learner has not looked.
  const none = signal(false);
  const missing = () => criteria.length - met().length;
  return (
    <Bench
      id="rubric"
      title="评价要点"
      task="有人这样解释缺页。改写它，再勾出改稿已经做到的。"
      status={
        checked()
          ? missing()
            ? "还差 " + missing() + " 条，可以接着改。"
            : "三条都写到了，再通读一遍。"
          : none()
            ? "先记下，改完再勾"
            : met().length
              ? "做到 " + met().length + " 条，共 " + criteria.length + " 条"
              : "改完一处，就对照着勾一条"
      }
      ready={none() || met().length > 0}
      checked={checked()}
      labels={["核对完了", "接着改"]}
      dirty={text() !== draft || none() || met().length > 0}
      onClear={() => {
        text.set(draft);
        met.set([]);
        none.set(false);
      }}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {() => (
        <View style={{ gap: t.space[16] }}>
          <Draft
            id="rubric-text"
            label="改稿"
            value={text()}
            height={104}
            locked={checked()}
            onChange={(v) => text.set(v)}
          />
          <View style={{ gap: t.space[8] }}>
            {criteria.map((label, i) => (
              <Tile
                id={"rubric-" + i}
                label={label}
                many
                on={met().includes(i)}
                locked={checked()}
                note={checked() && !met().includes(i) ? "还差" : ""}
                onChange={(yes) => {
                  none.set(false);
                  met.set(yes ? [...met().filter((n) => n !== i), i] : met().filter((n) => n !== i));
                }}
              />
            ))}
            <Tile
              id="rubric-none"
              label="都还没做到"
              many
              plain
              on={none()}
              locked={checked()}
              onChange={(yes) => {
                none.set(yes);
                if (yes) met.set([]);
              }}
            />
          </View>
        </View>
      )}
    </Bench>
  );
}
