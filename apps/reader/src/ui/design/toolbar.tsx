import { View, Text, setColorScheme, signal, effect, inputModality, type ViewRef } from "nsh";
import { Radio, RadioGroup, Tooltip } from "nsh/base";
import { respond, tipMotion } from "./motion";
import { ink, isSmall, narrowPreview, pilot, ring, shellHit, t, tint } from "./theme";
import { slidingThumb } from "./thumb";
import { Menu } from "./floating";
import { SymbolIcon } from "./symbols";
import { Tap } from "./tap";

const themes = [
  { id: "light", label: "浅色", icon: "sun" },
  { id: "dark", label: "深色", icon: "moon" },
  { id: "system", label: "跟随系统", icon: "automatic" },
] as const;
type Mode = (typeof themes)[number];
const control = () => ({
  minWidth: shellHit(t.component.button.height),
  minHeight: shellHit(t.component.button.height),
  borderCurve: "continuous" as const,
  borderRadius: t.radius.control,
  transitionProperty: "background-color" as const,
  transitionDuration: respond(),
});

function WidthPreview(props: { buttonRef: (node: ViewRef) => void }) {
  const title = () => (narrowPreview() ? "退出预览" : "窄屏预览");
  return (
    <Tap
      id="width-toggle"
      nodeRef={props.buttonRef}
      label={title()}
      selected={narrowPreview()}
      rest={narrowPreview() ? tint("hover") : undefined}
      class="flex-row items-center justify-center"
      onPress={() => narrowPreview.set(!narrowPreview())}
      style={{ minHeight: shellHit(t.component.button.height), gap: t.gap.inline, paddingHorizontal: t.space[12] }}
    >
      <SymbolIcon name="phone" active={narrowPreview()} size={t.component.icon.inline} />
      <Text style={{ ...t.type.control, color: ink(narrowPreview() ? (pilot() ? "title" : "onSelected") : "body") }}>
        {title()}
      </Text>
    </Tap>
  );
}

export function PreviewTools() {
  const mode = signal<Mode>(themes[2]);
  const radios: Partial<Record<Mode["id"], ViewRef>> = {};
  let preview: ViewRef | undefined;
  let trigger: ViewRef | undefined;
  let returnFocus = false;
  // GTK can leave the last keyboard control focused after a pointer press in the specimen.
  effect(() => {
    if (inputModality() !== "pointer") return;
    preview?.blur();
    trigger?.blur();
    for (const radio of Object.values(radios)) radio?.blur();
  });
  const current = (item: Mode) => mode().id === item.id;
  const { Thumb, measure } = slidingThumb(() => themes.findIndex(current));
  function select(item: Mode) {
    mode.set(item);
    setColorScheme(item.id);
  }
  return (
    <If
      when={isSmall()}
      else={
        <View class="flex-row items-center" style={{ gap: t.gap.intro }}>
          <WidthPreview
            buttonRef={(node) => {
              preview = node;
            }}
          />
          <RadioGroup
            testID="appearance-group"
            axis="horizontal"
            accessibilityLabel="外观"
            class="flex-row items-center"
            style={{
              backgroundColor: pilot() ? tint("well") : ink("experiment"),
              borderRadius: t.radius.panel,
              borderCurve: "continuous",
              padding: t.space[4],
            }}
          >
            <If when={pilot()}>
              <Thumb />
            </If>
            {themes.map((item, i) => (
              <Radio
                onLayout={measure(i)}
                testID={"theme-" + item.id}
                ref={(node) => {
                  radios[item.id] = node;
                }}
                accessibilityLabel={item.label}
                checked={current(item)}
                onChange={(e) => {
                  if (e.checked) select(item);
                }}
                tooltip={
                  item.id === "system" ? undefined : (
                    <Tooltip class="bg-foreground px-3 py-2 rounded-lg" {...tipMotion()}>
                      <Text style={{ ...t.type.caption, color: ink("canvas") }}>{item.label}</Text>
                    </Tooltip>
                  )
                }
                class="flex-row items-center justify-center"
                style={{
                  ...control(),
                  paddingHorizontal: item.id === "system" ? t.space[8] : 0,
                  backgroundColor: current(item) && !pilot() ? ink("selected") : "transparent",
                }}
                hoverStyle={{
                  backgroundColor:
                    pilot() && current(item) ? "transparent" : ink(current(item) ? "selected" : "hover"),
                }}
                activeStyle={{ backgroundColor: ink("pressed") }}
                focusVisibleStyle={{ boxShadow: ring() }}
              >
                <If when={item.id === "system"} else={<SymbolIcon name={item.icon} active={current(item)} />}>
                  <Text
                    style={{
                      ...t.type.control,
                      color: ink(current(item) ? (pilot() ? "title" : "onSelected") : "secondary"),
                    }}
                  >
                    {item.label}
                  </Text>
                </If>
              </Radio>
            ))}
          </RadioGroup>
        </View>
      }
    >
      <Menu
        align="end"
        onOpenChange={({ open, reason }) => {
          // Tab moves on. Only Escape and keyboard selection return to the trigger.
          returnFocus = !open && (reason === "cancel" || reason === "select");
        }}
        onClose={() => {
          if (returnFocus && isSmall() && inputModality() === "keyboard") trigger?.focus();
        }}
        groups={[themes.map((item) => ({ id: "theme-" + item.id, title: item.label, icon: item.icon, on: current(item), run: () => select(item) }))]}
        trigger={
          <Tap
            id="appearance"
            popup
            nodeRef={(node) => {
              trigger = node;
            }}
            label={"外观，" + mode().label}
            class="flex-row items-center justify-center"
            style={{ minWidth: shellHit(t.component.button.height), minHeight: shellHit(t.component.button.height), gap: t.gap.inline, paddingHorizontal: t.space[8] }}
          >
            <SymbolIcon name={mode().icon} />
            <Text style={{ ...t.type.control, color: ink("body") }}>外观</Text>
          </Tap>
        }
      />
    </If>
  );
}
