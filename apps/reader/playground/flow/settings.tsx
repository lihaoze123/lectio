// What belongs to the whole app: how it looks and moves.
import { Scroll, Text, View, setColorScheme, setFontScale, signal } from "nsh";
import { Row, Rows } from "../../src/ui/design/row";
import { Segmented } from "../../src/ui/design/segmented";
import { ink, quietMotion, t, tool, type } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import { Caption, Column, Title, tail, top } from "./parts";

function Choices(props: { id: string; label: string; items: string[]; index: number; select: (i: number) => void }) {
  return (
    <View class="flex-row items-center justify-between flex-wrap" style={{ gap: t.gap.inline }}>
      <Text style={{ ...tool.content, color: ink("title") }}>{props.label}</Text>
      <Segmented id={props.id} label={props.label} labels={props.items} value={props.index} choose={props.select} />
    </View>
  );
}

// The choices outlive a visit to this page.
const picked = signal<"light" | "dark" | "system">("system");
const schemes = ["system", "light", "dark"] as const;
const size = signal(0);
const sizes = ["system", 1.15, 1.35] as const;

const kinds = ["fine", "slow", "bad"] as const;
// How the text looks. In a lesson the page behind it is its own sample.
export function Looks() {
  return (
    <>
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
    </>
  );
}
export function Settings(props: { flow: Flow; exit?: () => void; sample?: boolean }) {
  const { flow } = props;
  return (
    <>
      <Looks />
      <If when={props.sample}>
        <View
          style={{
            // The words it shows the size of.
            marginTop: t.gap.paragraph - t.space[32],
            padding: t.space[16],
            borderRadius: t.radius.panel,
            borderCurve: "continuous",
            backgroundColor: ink("experiment"),
          }}
        >
          <Text style={{ ...type().body, color: ink("body") }}>
            页面大小为 4 KiB 时，地址的低 12 位是页内偏移。FIFO 换出最早装入的页，LRU 换出最久没用的页。
          </Text>
        </View>
      </If>
      <Choices
        id="motion"
        label="动态效果"
        items={["跟随系统", "减少"]}
        index={quietMotion() ? 1 : 0}
        select={(i) => quietMotion.set(i === 1)}
      />
      <View style={{ gap: t.gap.label }}>
        <Caption>样张专用</Caption>
        <Choices
          id="files"
          label="导入和导出"
          items={["正常", "很慢", "出错"]}
          index={kinds.indexOf(flow.files())}
          select={(i) => flow.files.set(kinds[i])}
        />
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
    </>
  );
}

// The side bar leads here. Without one, the same choices stand under the books.
export function SettingsPage(props: { flow: Flow; exit?: () => void }) {
  return (
    <Scroll class="flex-1" testID="settings-page">
      <Column top={top()} bottom={tail()}>
        <View style={{ gap: t.space[32] }}>
          <Title>设置</Title>
          <Settings {...props} sample />
        </View>
      </Column>
    </Scroll>
  );
}
