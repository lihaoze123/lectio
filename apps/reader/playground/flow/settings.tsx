// What belongs to the whole app, on a page of its own. The side bar leads here
// from every page. Where there is none, the shelf does.
import { Scroll, Text, View, setColorScheme, setFontScale, signal } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { slidingThumb } from "../../src/ui/design/thumb";
import { hit, ink, quietMotion, ring, t, tint, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import { Bar, Caption, Column, Flush, Keys, Row, Rows, Title, top, wide } from "./parts";

function Choices(props: { id: string; label: string; items: string[]; index: number; select: (i: number) => void }) {
  const { Thumb, measure } = slidingThumb(() => props.index);
  return (
    <View class="flex-row items-center justify-between flex-wrap" style={{ gap: t.gap.inline }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
      <RadioGroup
        axis="horizontal"
        accessibilityLabel={props.label}
        class="flex-row"
        style={{ backgroundColor: tint("well"), borderRadius: t.radius.control, borderCurve: "continuous" }}
      >
        <Thumb inset={t.optical.limit} />
        {props.items.map((label, i) => (
          <Radio
            testID={props.id + "-" + i}
            onLayout={measure(i)}
            checked={i === props.index}
            accessibilityLabel={label}
            onChange={(e) => {
              if (e.checked) props.select(i);
            }}
            class="items-center justify-center"
            style={{
              minHeight: hit(t.component.button.height),
              paddingHorizontal: t.space[12],
              borderRadius: t.radius.control,
              borderCurve: "continuous",
            }}
            hoverStyle={{ backgroundColor: i === props.index ? "transparent" : ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring(undefined, true) }}
          >
            <Text style={{ ...t.type.control, color: ink(i === props.index ? "title" : "secondary") }}>{label}</Text>
          </Radio>
        ))}
      </RadioGroup>
    </View>
  );
}

// The choices outlive a visit to this page.
const picked = signal<"light" | "dark" | "system">("system");
const schemes = ["system", "light", "dark"] as const;
const size = signal(0);
const sizes = ["system", 1.15, 1.35] as const;

export function SettingsPage(props: { flow: Flow; exit?: () => void }) {
  const { flow } = props;
  const back = () => flow.go("shelf");
  return (
    <View class="flex-1" testID="settings-page">
      <If when={!wide()}>
        <Keys map={{ escape: back }} />
        <Column>
          <Flush>
            <Bar left={<Action id="settings-back" shell icon="back" iconOnly label="返回书架" onPress={back} />} />
          </Flush>
        </Column>
      </If>
      <Scroll class="flex-1">
        <Column top={top()} bottom={t.pilot.page.end}>
          <View style={{ gap: t.space[32] }}>
            <Title>设置</Title>
            <Choices
              id="scheme"
              label="外观"
              items={["跟随系统", "浅色", "深色"]}
              index={schemes.indexOf(picked())}
              select={(i) => {
                picked.set(schemes[i]);
                setColorScheme(schemes[i]);
              }}
            />
            <View style={{ gap: t.gap.paragraph }}>
              <Choices
                id="size"
                label="文字大小"
                items={["标准", "较大", "特大"]}
                index={size()}
                select={(i) => {
                  size.set(i);
                  setFontScale(sizes[i]);
                }}
              />
              <View
                style={{
                  padding: t.space[16],
                  gap: t.space[4],
                  borderRadius: t.radius.panel,
                  borderCurve: "continuous",
                  backgroundColor: ink("experiment"),
                }}
              >
                <Caption>讲义里的正文</Caption>
                <Text style={{ ...type().body, color: ink("body") }}>
                  页面大小为 4 KiB 时，地址的低 12 位是页内偏移。FIFO 换出最早装入的页，LRU 换出最久没用的页。
                </Text>
              </View>
            </View>
            <Choices
              id="motion"
              label="动态效果"
              items={["跟随系统", "减少"]}
              index={quietMotion() ? 1 : 0}
              select={(i) => quietMotion.set(i === 1)}
            />
            <View style={{ gap: t.gap.label }}>
              <Caption>样张专用</Caption>
              <Rows>
                <Row
                  id="wait"
                  title="往后拨 3 天，看看哪些该复习"
                  onPress={() => {
                    flow.wait(3);
                    flow.go("practice");
                  }}
                />
                <If when={!!props.exit}>
                  <Row id="flow-exit" title="退出，回到 Playground" onPress={() => props.exit?.()} />
                </If>
              </Rows>
            </View>
          </View>
        </Column>
      </Scroll>
    </View>
  );
}
