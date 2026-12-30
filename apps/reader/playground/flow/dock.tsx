// The way around the app where there is no side bar: a dock that floats under the thumb,
// or stands at the left edge of a tablet held wide. A lesson puts its own tools in the same place.
import { Text, View, createAnimatedValue, effect, platform, safeArea, signal, untracked, type JSX } from "nsh";
import { Action } from "../../src/ui/design/button";
import { glide, rearrange } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { depth, ink, t, tint } from "../../src/ui/design/theme";
import { Tap } from "../../src/ui/design/tap";
import { slidingThumb } from "../../src/ui/design/thumb";
import type { Flow, Tab } from "./course";
import { dockHeight, lift, nav, railWidth, spot } from "./parts";
import { tr } from "../../src/ui/words";

export const tabs = (): { id: Tab; title: string; icon: SymbolName }[] => [
  { id: "learn", title: tr("flow.tab.learn"), icon: "path" },
  { id: "practice", title: tr("flow.tab.practice"), icon: "quiz" },
  // Beside a side bar that has the settings it holds only books. Elsewhere it holds both.
  nav() === "side" ? { id: "shelf", title: tr("flow.tab.shelf"), icon: "shelf" } : { id: "shelf", title: tr("flow.tab.own"), icon: "person" },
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

const railed = () => nav() === "rail";
const railGround = t.space[32] + t.space[8];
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
  // The ground slides to where one goes. It is the one thing that moves.
  const lit = () => !!props.here && !props.bare;
  return (
    <Tap
      id={props.id}
      selected={props.here}
      popup={props.popup}
      label={props.label ?? props.title}
      wash={!lit()}
      onPress={props.onPress}
      corner={t.radius.experiment}
      class="items-center justify-center"
      style={{ minHeight: spot(), minWidth: spot(), paddingHorizontal: t.space[4], gap: t.space[4] }}
    >
      <SymbolIcon name={props.icon} active={props.here} />
      <If when={!props.bare}>
        <Text style={{ ...t.type.caption, color: ink(props.here ? "onSelected" : "secondary"), numberOfLines: 1 }}>{props.title}</Text>
      </If>
    </Tap>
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

export function Dock(props: { flow: Flow; small: boolean; expand: () => void; onward: () => void; next?: { label: string; quiet: boolean; off: boolean } }) {
  const { flow } = props;
  const small = signal(false);
  effect(() => {
    const to = props.small && !!props.next && !railed();
    untracked(() => {
      if (to === small()) return;
      rearrange();
      small.set(to);
    });
  });
  const here = () => tabs().find((tab) => tab.id === flow.route().page);
  const { Thumb, over, track, stop } = slidingThumb(() => tabs().findIndex((tab) => tab.id === flow.route().page), (i) => flow.go(tabs()[i].id), small);
  return (
    <View class="absolute left-0 right-0 bottom-0" style={{ pointerEvents: "box-none" }}>
    <Afloat height={covered(!!props.next && !small())}>
      <View
        testID={railed() ? "onward" : "bottom-tabs"}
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
              onPress={props.onward}
            />
          </View>
        </If>
        <If when={!railed()}>
        <View {...track} testID="dock" class="flex-row" style={{ ...card(), ...(small() ? { padding: 0, borderRadius: t.radius.experiment } : {}), gap: t.space[4] }}>
          <If
            when={small()}
            else={<>
              <Thumb lit corner={t.radius.experiment} />
              {tabs().map((tab, i) => (
              <View class="flex-1" {...stop(i)}>
                <Spot id={"tab-" + tab.id} icon={tab.icon} title={tab.title} here={over() === i} onPress={() => flow.go(tab.id)} />
              </View>
              ))}
            </>}
          >
            <Spot id="tabs-open" icon={here()?.icon ?? "path"} title={tr("flow.tab.expand")} bare here onPress={props.expand} />
          </If>
        </View>
        </If>
      </View>
    </Afloat>
    </View>
  );
}
// How much of the bottom of a page it lies over.
export const covered = (next = false) => {
  const main = next ? spot() : 0;
  return nav() === "dock" ? dockHeight() + (main && main + t.space[8]) : nav() === "rail" ? main : 0;
};

// On a tablet held wide the same three stand at the left edge, in the middle, where the thumb
// rests. Nothing passes under them, so they lie on the page itself, without a card around them.
// Only the icon has a ground, and the word stands under it.
export function Rail(props: { flow: Flow }) {
  const { flow } = props;
  const { Thumb, over, track, stop } = slidingThumb(() => tabs().findIndex((tab) => tab.id === flow.route().page), (i) => flow.go(tabs()[i].id));
  const here = (i: number) => over() === i;
  return (
    <View
      testID="rail"
      class="items-center justify-center"
      style={{ width: railWidth, paddingTop: safeArea().top, paddingBottom: safeArea().bottom }}
    >
      <View {...track} testID="rail-tabs" style={{ gap: t.space[16] }}>
        <Thumb lit corner={t.radius.panel} height={railGround} />
        {tabs().map((tab, i) => (
          <View {...stop(i)}>
            <Tap id={"tab-" + tab.id} selected={here(i)} label={tab.title} inner class="items-center" onPress={() => flow.go(tab.id)} style={{ gap: t.space[4] }}>
              {(touch) => (
                <>
                  <View
                    class="items-center justify-center"
                    style={{
                      width: "100%",
                      minWidth: t.space[16] * 4,
                      height: railGround,
                      borderRadius: t.radius.panel,
                      borderCurve: "continuous",
                      backgroundColor: here(i) ? "transparent" : touch.down() ? tint("pressed") : touch.hovered() ? tint("hover") : "transparent",
                      boxShadow: touch.edge() ?? "none",
                    }}
                  >
                    <SymbolIcon name={tab.icon} active={here(i)} size={t.space[24]} />
                  </View>
                  <Text style={{ ...t.type.caption, color: ink(here(i) ? "onSelected" : "secondary"), numberOfLines: 1 }}>{tab.title}</Text>
                </>
              )}
            </Tap>
          </View>
        ))}
      </View>
    </View>
  );
}

// A lesson's own: it goes while one reads on, and is back with the first move up.
export function Tools(props: { away: boolean; show: () => void; main: { label: string; last: boolean; onPress: () => void }; children: JSX.Element }) {
  const down = () => dockHeight() + lift() + t.space[24];
  const y = createAnimatedValue(0);
  effect(() => {
    const to = props.away ? down() : 0;
    untracked(() => void glide(y, to, "large"));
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
