// One line of a list: what it is, what there is to know about it, and where it leads.
import { Text, View, type JSX, type ViewRef } from "nsh";
import { SymbolIcon, type SymbolName } from "./symbols";
import { Tap } from "./tap";
import { compact, hit, ink, t, tint, tool } from "./theme";

// Whatever can light up keeps 8 from the edge of the window and from what it lies in.
export const pad = () => (compact() ? t.space[8] : t.space[12]);

export function Row(props: {
  id: string;
  title: string;
  hint?: string;
  // What just came of pressing it. It stands where the hint was.
  news?: string;
  right?: string;
  icon?: SymbolName;
  selected?: boolean;
  trailing?: boolean;
  // Drawn under the title, and what a reader who cannot see it hears instead.
  below?: JSX.Element;
  spoken?: string;
  // Set on a row that opens what lies under it.
  expanded?: boolean;
  dense?: boolean;
  tone?: "error";
  buttonRef?: (node: ViewRef) => void;
  onPress: () => void;
}) {
  return (
    <Tap
      nodeRef={props.buttonRef}
      id={props.id}
      selected={props.selected}
      expanded={props.expanded}
      label={[props.title, props.news ?? props.hint, props.spoken, props.right].filter(Boolean).join("，")}
      onPress={props.onPress}
      rest={props.selected ? tint("hover") : undefined}
      class="flex-row items-center"
      style={{
        minHeight: hit(props.dense ? t.component.nav.height : t.hit.touch),
        paddingHorizontal: pad(),
        paddingVertical: props.dense ? t.space[4] : t.space[12],
        gap: t.gap.intro,
      }}
    >
      <If when={!!props.icon}>
        <SymbolIcon name={props.icon!} active={props.selected} />
      </If>
      <View class="flex-1" style={{ gap: t.gap.label }}>
        <View class="flex-row items-center" style={{ gap: t.gap.intro }}>
          <Text
            style={{
              ...(props.dense ? (compact() ? t.type.control : t.type.nav) : tool.content),
              fontWeight: t.weight.regular,
              color: ink(props.tone ?? (props.selected || !props.dense ? "title" : "body")),
              flex: 1,
            }}
          >
            {props.title}
          </Text>
          {/* What is drawn below keeps its width, whatever is said beside the title. */}
          <If when={!!props.below && !!props.right}>
            <Text style={{ ...t.type.nav, color: ink("secondary") }}>{props.right}</Text>
          </If>
        </View>
        <If when={!!(props.news ?? props.hint)}>
          <Text style={{ ...t.type.nav, color: ink(props.news ? "onSelected" : "secondary") }}>{props.news ?? props.hint}</Text>
        </If>
        {props.below}
      </View>
      <If when={!!props.right && !props.below}>
        <Text style={{ ...t.type.nav, color: ink("secondary"), fontVariant: "tabular-nums" }}>{props.right}</Text>
      </If>
      <If when={props.trailing}>
        <SymbolIcon name="right" size={t.component.icon.inline} />
      </If>
      <If when={props.expanded !== undefined}>
        <SymbolIcon name={props.expanded ? "down" : "right"} size={t.component.icon.inline} />
      </If>
    </Tap>
  );
}

// Text in a row starts on the same line as the text above it. A slit keeps two washes apart,
// too narrow to loosen the list.
export function Rows(props: { children: JSX.Element }) {
  return <View style={{ marginHorizontal: -pad(), gap: t.space[4] }}>{props.children}</View>;
}
