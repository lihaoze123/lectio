// What belongs to the whole app. At the foot of the side bar where there is one,
// so every page has it. On a phone it opens from the shelf.
import { Text, View, setColorScheme, signal } from "nsh";
import { Popover, Radio, RadioGroup } from "nsh/base";
import { menuMotion, menuSurface } from "../../src/ui/design/motion";
import { slidingThumb } from "../../src/ui/design/thumb";
import { Ground, depth, hit, ink, quietMotion, ring, t, tint, tool } from "../../src/ui/design/theme";
import type { Flow } from "./course";
import { Caption, Glyph, Panel, Row, Rows } from "./parts";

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

// The choice outlives a visit to this page.
const picked = signal<"light" | "dark" | "system">("system");
const schemes = ["light", "dark", "system"] as const;

function Settings(props: { flow: Flow; top?: number; exit?: () => void }) {
  const { flow } = props;
  return (
    <View style={{ padding: t.space[24], paddingTop: props.top ?? t.space[24], gap: t.space[32] }}>
      <View style={{ gap: t.gap.paragraph }}>
        <Choices
          id="scheme"
          label="外观"
          items={["浅色", "深色", "跟随系统"]}
          index={schemes.indexOf(picked())}
          select={(i) => {
            picked.set(schemes[i]);
            setColorScheme(schemes[i]);
          }}
        />
        <Choices
          id="motion"
          label="动态效果"
          items={["正常", "减少"]}
          index={quietMotion() ? 1 : 0}
          select={(i) => quietMotion.set(i === 1)}
        />
      </View>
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
  );
}

type Props = { flow: Flow; exit?: () => void };
export function SettingsRow(props: Props) {
  const open = signal(false);
  return (
    <Popover
      class="w-full"
      open={open()}
      onOpenChange={(e) => open.set(e.open)}
      placement="top"
      align="start"
      offset={t.space[4]}
      margin={t.space[12]}
      popupStyle={{
        width: t.space[24] * 15,
        borderRadius: t.radius.panel,
        borderCurve: "continuous",
        backgroundColor: ink("floating"),
        boxShadow: depth("float"),
        ...menuSurface("bottom left"),
      }}
      {...menuMotion()}
      trigger={<Row id="settings" dense popup icon="settings" title="设置" selected={open()} onPress={() => {}} />}
    >
      <Ground.Provider value="floating">
        <Settings flow={props.flow} exit={props.exit} />
      </Ground.Provider>
    </Popover>
  );
}
export function SettingsGlyph(props: Props) {
  const open = signal(false);
  return (
    <View>
      <Glyph id="settings" name="settings" label="设置" onPress={() => open.set(true)} />
      <Panel open={open()} title="设置" close={() => open.set(false)}>
        <Settings flow={props.flow} top={t.space[8]} exit={props.exit} />
      </Panel>
    </View>
  );
}
