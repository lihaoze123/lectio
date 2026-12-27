import { View, Text, colorScheme, setColorScheme, signal, effect, inputModality, type ViewRef } from "nsh";
import { Button, Radio, RadioGroup, Tooltip, Menu, MenuItem } from "nsh/base";
import { menuMotion, menuSurface, respond, tipMotion } from "./motion";
import { depth, ink, isSmall, narrowPreview, pilot, ring, shellHit, t, tint } from "./theme";
import { slidingThumb } from "./thumb";
import { SymbolIcon } from "./symbols";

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
    <Button
      testID="width-toggle"
      ref={props.buttonRef}
      accessibilityLabel={title()}
      selected={narrowPreview()}
      class="flex-row items-center justify-center"
      onPress={() => narrowPreview.set(!narrowPreview())}
      style={{
        ...control(),
        gap: t.gap.inline,
        paddingHorizontal: t.space[12],
        backgroundColor: narrowPreview() ? (pilot() ? tint("hover") : ink("selected")) : "transparent",
      }}
      hoverStyle={{ backgroundColor: ink("hover") }}
      activeStyle={{ backgroundColor: ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <SymbolIcon name="phone" active={narrowPreview()} size={t.component.icon.inline} />
      <Text style={{ ...t.type.control, color: ink(narrowPreview() ? (pilot() ? "title" : "onSelected") : "body") }}>
        {title()}
      </Text>
    </Button>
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
        onOpenChange={({ open, reason }) => {
          // Tab moves on. Only Escape and keyboard selection return to the trigger.
          returnFocus = !open && (reason === "cancel" || reason === "select");
        }}
        onClose={() => {
          if (returnFocus && isSmall() && inputModality() === "keyboard") trigger?.focus();
        }}
        align="end"
        margin={t.space[12]}
        offset={t.space[4]}
        popupStyle={{
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          padding: t.space[4],
          backgroundColor: ink("floating"),
          boxShadow: pilot() ? depth("float") : t.shadow[colorScheme()].menu,
          ...menuSurface("top right"),
        }}
        {...menuMotion()}
        trigger={
          <View
            testID="appearance"
            ref={(node) => {
              trigger = node;
            }}
            role="button"
            accessibilityLabel={"外观，" + mode().label}
            class="flex-row items-center justify-center"
            style={{ ...control(), gap: t.gap.inline, paddingHorizontal: t.space[8] }}
            hoverStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <SymbolIcon name={mode().icon} />
            <Text style={{ ...t.type.control, color: ink("body") }}>外观</Text>
          </View>
        }
      >
        {themes.map((item) => (
          <MenuItem
            testID={"theme-" + item.id}
            role="menuitemradio"
            checked={current(item)}
            accessibilityLabel={item.label}
            onSelect={() => select(item)}
            class="flex-row items-center"
            style={{ ...control(), paddingHorizontal: t.space[12], gap: t.gap.intro }}
            focusStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
          >
            <SymbolIcon name={item.icon} active={current(item)} />
            <Text
              style={{ ...t.type.control, flexGrow: 1, color: ink(current(item) ? (pilot() ? "title" : "onSelected") : "body") }}
            >
              {item.label}
            </Text>
            <View class="items-center justify-center" style={{ width: t.component.icon.size }}>
              <If when={current(item)}>
                <SymbolIcon name="check" active size={t.component.icon.inline} />
              </If>
            </View>
          </MenuItem>
        ))}
      </Menu>
    </If>
  );
}
