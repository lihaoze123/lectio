// What stands where something is still coming, or where there is nothing.
import { Text, View, createAnimatedValue, type JSX } from "nsh";
import { Action } from "./button";
import { alight, waiting } from "./motion";
import { SymbolIcon, type SymbolName } from "./symbols";
import { Tap } from "./tap";
import { ink, solid, t, tint, tool, type } from "./theme";
import { tr } from "../words";

/** In the place of what is coming. Says nothing at first. */
export function Coming(props: { id?: string; label?: string }) {
  const { told, start } = waiting();
  start();
  return (
    <View testID={props.id} accessibilityLiveRegion="polite">
      <If when={told()}>
        <Text style={{ ...tool.content, color: ink("secondary") }}>{props.label ?? tr("design.opening")}</Text>
      </If>
    </View>
  );
}

type Way = { id: string; label: string; doing?: string; busy?: boolean; run: () => void };
/** What belongs here, by its outline: a book, or one of many small things. */
const outlines = {
  book: () => ({ width: t.space[24] * 3, height: t.space[32] * 3 + t.pilot.block.edge }),
  tile: () => ({ width: t.space[48], height: t.space[48] + t.pilot.block.edge }),
};

/**
 * Nothing here yet. The places for it stand open, and in the middle one lies what to do
 * about it: why it is empty, in one sentence, then the one way on. Without a `way` it is
 * right beside this already, such as the search box, and the middle one only says what of.
 */
export function Empty(props: { id?: string; of: keyof typeof outlines; icon: SymbolName; title: string; says?: string; way?: Way }) {
  const box = outlines[props.of];
  const corner = t.radius.panel;
  const beside = props.of === "book" ? [0.6] : [0.35, 0.7];
  const drop = createAnimatedValue(0);
  const seen = createAnimatedValue(1);
  // It is put down once, when the page opens.
  if (props.way) alight(drop, seen, t.space[24]);
  const well = (opacity: number, inside?: JSX.Element) => (
    <View class="items-center justify-center" style={{ ...box(), opacity, borderRadius: corner, borderCurve: "continuous", backgroundColor: tint("well"), boxShadow: "inset 0 " + t.optical.limit + "px 0 " + tint("well") }}>
      {inside}
    </View>
  );
  return (
    <View
      testID={props.id}
      accessibilityLiveRegion="polite"
      class="items-center w-full"
      style={{
        paddingHorizontal: t.space[24],
        paddingVertical: t.space[48],
        gap: t.space[24],
        borderRadius: t.pilot.stage.corner,
        borderCurve: "continuous",
        backgroundColor: ink("experiment"),
      }}
    >
      {/* The one that counts stands over the words. To both sides they fade out. */}
      <View class="flex-row" accessibilityElementsHidden style={{ gap: t.space[8] }}>
        {beside.map((far) => well(far))}
        {well(1, props.way ? (
          <View style={{ opacity: seen, transform: [{ translateY: drop }] }}>
            <Tap
              id={props.way.id + "-place"}
              label={props.way.label}
              focusable={false}
              disabled={props.way.busy}
              raised="block"
              rest={solid("plain").face}
              corner={corner}
              onPress={() => props.way!.run()}
              class="items-center justify-center"
              style={{ ...box(), paddingBottom: t.pilot.block.edge }}
            >
              <SymbolIcon name={props.icon} active size={t.space[24]} />
            </Tap>
          </View>
        ) : (
          <SymbolIcon name={props.icon} size={t.space[24]} />
        ))}
        {[...beside].reverse().map((far) => well(far))}
      </View>
      <View class="items-center" style={{ gap: t.space[8], maxWidth: t.space[48] * 8 }}>
        <Text role="header" style={{ ...type().heading, textAlign: "center", color: ink("title") }}>{props.title}</Text>
        <If when={!!props.says}>
          <Text style={{ ...tool.content, textAlign: "center", color: ink("body") }}>{props.says}</Text>
        </If>
      </View>
      <If when={!!props.way}>
        <Action
          id={props.way!.id}
          variant="primary"
          label={props.way!.label}
          doing={props.way!.doing}
          busy={props.way!.busy}
          onPress={() => props.way!.run()}
        />
      </If>
    </View>
  );
}
