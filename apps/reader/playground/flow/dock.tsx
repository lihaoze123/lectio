// The way around the app where there is no side bar: a dock that floats under the thumb,
// or a narrow rail on a tablet held wide. A lesson puts its own tools in the same place.
import { Text, View, createAnimatedValue, effect, platform, safeArea, signal, untracked, type JSX } from "nsh";
import { Button } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { glide, hop, press, pressing, rearrange } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { Ground, depth, ink, ring, t, tint } from "../../src/ui/design/theme";
import { slidingThumb } from "../../src/ui/design/thumb";
import type { Flow, Tab } from "./course";
import { dockHeight, lift, nav, railWidth, spot } from "./parts";

export const tabs = (): { id: Tab; title: string; icon: SymbolName }[] => [
  { id: "learn", title: "学习", icon: "path" },
  { id: "practice", title: "练习", icon: "quiz" },
  // Beside a side bar that has the settings it holds only books. Elsewhere it holds both.
  nav() === "side" ? { id: "shelf", title: "书架", icon: "shelf" } : { id: "shelf", title: "我的", icon: "person" },
];

// Down is away, back up is here again. A place jumped to is no scrolling.
export function tide(away: () => boolean, set: (away: boolean) => void) {
  let anchor = 0;
  let last = 0;
  const put = (next: boolean) => {
    if (next !== away()) set(next);
  };
  return {
    show: () => put(false),
    move(y: number, held = false) {
      const jumped = Math.abs(y - last) > t.window.short / 2;
      last = y;
      if (y <= 0 || held) {
        anchor = y;
        return put(false);
      }
      if (jumped || (away() ? y > anchor : y < anchor)) anchor = y;
      else if (Math.abs(y - anchor) > t.space[24]) {
        anchor = y;
        put(!away());
      }
    },
  };
}

// An icon and its word, one of a row or of a column.
export function Spot(props: {
  id: string;
  icon: SymbolName;
  title: string;
  label?: string;
  here?: boolean;
  popup?: boolean;
  bare?: boolean;
  onPress: () => void;
}) {
  const tap = pressing(() => t.optical.limit);
  const lit = () => !!props.here && !props.bare;
  // The icon of the place one goes to makes a small jump.
  const up = createAnimatedValue(0);
  let was = untracked(lit);
  effect(() => {
    const now = lit();
    untracked(() => {
      if (now && !was) hop(up, t.space[4]);
      was = now;
    });
  });
  return (
    <Button
      testID={props.id}
      selected={props.here}
      hasPopup={props.popup}
      accessibilityLabel={props.label ?? props.title}
      {...tap.on}
      onPress={props.onPress}
      class="items-center justify-center"
      style={{
        minHeight: spot(),
        minWidth: spot(),
        paddingHorizontal: t.space[4],
        gap: t.space[4],
        borderRadius: nav() === "rail" ? t.radius.control : t.radius.experiment,
        borderCurve: "continuous",
        backgroundColor: tap.down() && !lit() ? ink("pressed") : "transparent",
        transitionProperty: "background-color",
        transitionDuration: press(tap.down()),
      }}
      hoverStyle={{ backgroundColor: lit() ? "transparent" : ink("hover") }}
      activeStyle={{ backgroundColor: lit() ? "transparent" : ink("pressed") }}
      focusVisibleStyle={{ boxShadow: ring() }}
    >
      <View style={{ transform: [{ translateY: up }, { translateY: tap.sink }] }}>
        <SymbolIcon name={props.icon} active={props.here} />
      </View>
      <If when={!props.bare}>
        <Text style={{ ...t.type.caption, color: ink(props.here ? "onSelected" : "secondary"), numberOfLines: 1 }}>{props.title}</Text>
      </If>
    </Button>
  );
}

// The page shows through, out of focus. Android blurs from 12 on; without it the
// words of the page would lie among those of the dock.
const frosts = platform.os === "ios" || (platform.os === "android" && Number(platform.version) >= 31);
const card = () => ({
  padding: t.space[4],
  borderRadius: t.radius.dock,
  borderCurve: "continuous" as const,
  backgroundColor: frosts ? tint("frosted") : ink("floating"),
  backdropFilter: frosts ? "blur(" + t.pilot.frost.blur + "px)" : undefined,
  boxShadow: depth("float"),
});

// Everything that floats at the bottom. Unless it is frosted, the page thins out behind it.
function Afloat(props: { height: number; children: JSX.Element }) {
  // In the flow of what holds it: a finger only reaches what lies inside its parent.
  return (
    <View class="items-center" style={{ paddingHorizontal: t.space[16], paddingBottom: lift(), pointerEvents: "box-none" }}>
      <View
        accessible={false}
        class="absolute left-0 right-0 bottom-0"
        style={{
          height: lift() + props.height + t.space[24],
          pointerEvents: "none",
          backgroundImage: frosts ? undefined : "linear-gradient(180deg, " + ink("canvas") + "00, " + ink("canvas") + " 72%)",
        }}
      />
      {props.children}
    </View>
  );
}

export function Dock(props: { flow: Flow; small: boolean; expand: () => void; next?: { label: string; quiet: boolean; off: boolean } }) {
  const { flow } = props;
  const small = signal(false);
  effect(() => {
    const to = props.small && !!props.next;
    untracked(() => {
      if (to === small()) return;
      rearrange();
      small.set(to);
    });
  });
  const here = () => tabs().find((tab) => tab.id === flow.route().page);
  const { Thumb, measure } = slidingThumb(() => tabs().findIndex((tab) => tab.id === flow.route().page));
  return (
    <View class="absolute left-0 right-0 bottom-0" style={{ pointerEvents: "box-none" }}>
    <Afloat height={covered(!!props.next && !small())}>
      <View
        testID="bottom-tabs"
        class="w-full"
        style={{
          maxWidth: t.window.short,
          flexDirection: small() ? "row-reverse" : "column",
          alignItems: small() ? "center" : "stretch",
          gap: t.space[8],
          pointerEvents: "box-none",
        }}
      >
        <If when={!!props.next}>
          <View style={{ ...(small() ? { flex: 1 } : {}), borderRadius: t.radius.experiment, borderCurve: "continuous", backgroundColor: ink("floating"), boxShadow: depth("float") }}>
            <Action
              id="continue"
              afloat
              variant={props.next?.quiet ? "secondary" : "primary"}
              truncate
              disabled={props.next?.off}
              label={props.next?.label ?? ""}
              onPress={flow.resume}
            />
          </View>
        </If>
        <View class="flex-row" style={{ ...card(), ...(small() ? { padding: 0, borderRadius: t.radius.experiment } : {}), gap: t.space[4] }}>
          <If
            when={small()}
            else={<>
              <Thumb lit corner={t.radius.experiment} />
              {tabs().map((tab, i) => (
              <View class="flex-1" onLayout={measure(i)}>
                <Spot id={"tab-" + tab.id} icon={tab.icon} title={tab.title} here={here()?.id === tab.id} onPress={() => flow.go(tab.id)} />
              </View>
              ))}
            </>}
          >
            <Spot id="tabs-open" icon={here()?.icon ?? "path"} title="展开导航" bare here onPress={props.expand} />
          </If>
        </View>
      </View>
    </Afloat>
    </View>
  );
}
// How much of the bottom of a page it lies over.
export const covered = (next = false) => (nav() === "dock" ? dockHeight() + (next ? spot() + t.space[8] : 0) : 0);

// In the middle, where the thumb rests when a tablet is held by its sides.
export function RailFrame(props: { top?: JSX.Element; bottom?: JSX.Element; children: JSX.Element }) {
  return (
    <Ground.Provider value="sidebar">
      <View
        testID="rail"
        style={{
          width: railWidth,
          backgroundColor: ink("sidebar"),
          paddingHorizontal: t.space[12],
          paddingTop: safeArea().top + t.space[8],
          paddingBottom: Math.max(t.space[8], safeArea().bottom),
        }}
      >
        <View class="absolute" style={{ top: safeArea().top + t.space[8], left: t.space[12], right: t.space[12] }}>{props.top}</View>
        <View class="flex-1 justify-center" style={{ gap: t.space[8], pointerEvents: "box-none" }}>{props.children}</View>
        <View class="absolute" style={{ bottom: Math.max(t.space[8], safeArea().bottom), left: t.space[12], right: t.space[12] }}>{props.bottom}</View>
      </View>
    </Ground.Provider>
  );
}
export function Rail(props: { flow: Flow }) {
  const { flow } = props;
  const { Thumb, measure } = slidingThumb(() => tabs().findIndex((tab) => tab.id === flow.route().page));
  return (
    <RailFrame>
      <Thumb lit />
      {tabs().map((tab, i) => (
        <View onLayout={measure(i)}>
          <Spot id={"tab-" + tab.id} icon={tab.icon} title={tab.title} here={flow.route().page === tab.id} onPress={() => flow.go(tab.id)} />
        </View>
      ))}
    </RailFrame>
  );
}

// A lesson's own: it goes while one reads on, and is back with the first move up.
export function Tools(props: { away: boolean; show: () => void; main: { label: string; last: boolean; onPress: () => void }; children: JSX.Element }) {
  const down = () => dockHeight() + lift() + t.space[24];
  const y = createAnimatedValue(0);
  effect(() => {
    const to = props.away ? down() : 0;
    untracked(() => glide(y, to));
  });
  return (
    <View testID={props.away ? "tools-away" : "tools-here"} class="absolute left-0 right-0 bottom-0" style={{ transform: [{ translateY: y }], pointerEvents: props.away ? "none" : "box-none" }} onFocusIn={props.show}>
      <Afloat height={dockHeight()}>
        <View testID="tools" class="flex-row items-center w-full" style={{ ...card(), maxWidth: t.window.short, gap: t.space[4] }}>
          {props.children}
          <View class="flex-1" style={{ marginLeft: t.space[4] }}>
            <Action id="proceed" afloat variant={props.main.last ? "primary" : "secondary"} swapLabel truncate label={props.main.label} onPress={props.main.onPress} />
          </View>
        </View>
      </Afloat>
    </View>
  );
}
