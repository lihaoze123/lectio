// A lesson from start to finish, on the settled design. One window, one flow:
// map, lesson, questions, result, map again.
import { Image, Text, View, cleanup, keymap, linkedSignal, safeArea, signal, windowSize } from "nsh";
import { Row } from "../ui/design/row";
import mark from "../ui/mark.svg";
import { low, Ground, ink, t, type } from "../ui/design/theme";
import { Room } from "../content/stage";
import type { Flow, Route } from "./course";
import { Dock, Rail, tabs, tide } from "./dock";
import { DrillPage, SetIntro } from "./drill";
import { LearnMap, onto } from "./map";
import { Arrive, Keys, beside, nav } from "./parts";
import { Papers } from "./paper";
import { PointPage } from "./point";
import { isPoint } from "./outline";
import { SettingsPage } from "./settings";
import { importer } from "./bring";
import { NoBooks, ShelfTab } from "./shelf";
import { ChapterPage, PracticeTab, SearchPage } from "./tabs";
import { Welcome } from "./welcome";
import { tr } from "../ui/words";

// It stays while a lesson or a question has the window to itself: to make it anew each time
// takes longer than a frame.
function Side(props: { flow: Flow; away: boolean }) {
  const { flow } = props;
  return (
    <Ground.Provider value="sidebar">
      <View
        testID="flow-rail"
        style={{ display: props.away ? "none" : "flex", flexDirection: "column", width: t.reader.side, backgroundColor: ink("sidebar"), paddingTop: safeArea().top, paddingHorizontal: t.space[12], gap: t.gap.intro }}
      >
        <View
          class="flex-row items-center"
          style={{ minHeight: t.component.toolbar.height, paddingHorizontal: t.space[12], gap: t.gap.inline }}
        >
          <Image
            src={mark}
            accessible={false}
            style={{ width: t.space[24], height: t.space[24], tintColor: ink("action") }}
          />
          <Text
            style={{
              ...t.type.compact.heading,
              fontWeight: t.weight.strong,
              fontFamily: t.font.latin,
              color: ink("title"),
            }}
          >
            Lectio
          </Text>
        </View>
        <View style={{ gap: t.gap.label }}>
          {tabs().map((tab) => (
            <Row
              id={"tab-" + tab.id}
              dense
              icon={tab.icon}
              title={tab.title}
              selected={flow.route().page === tab.id}
              onPress={() => flow.go(tab.id)}
            />
          ))}
        </View>
        <View class="flex-1" />
        <View style={{ paddingBottom: t.space[12] + safeArea().bottom }}>
          <Row
            id="settings"
            dense
            icon="gear"
            title={tr("flow.settings.title")}
            selected={flow.route().page === "settings"}
            onPress={() => flow.route.set({ page: "settings" })}
          />
        </View>
      </View>
    </Ground.Provider>
  );
}

// Files are held over the window.
function Landing(props: { open: boolean }) {
  return (
    <If when={props.open}>
      <View testID="landing" class="absolute inset-0 items-center justify-center" style={{ pointerEvents: "none", padding: t.space[24] }}>
        <View class="absolute inset-0" style={{ backgroundColor: ink("canvas"), opacity: 0.88 }} />
        <View class="absolute" style={{ top: t.space[12], bottom: t.space[12], left: t.space[12], right: t.space[12], borderRadius: t.radius.panel, borderCurve: "continuous", borderWidth: 2, borderColor: ink("action") }} />
        <Text style={{ ...type().heading, color: ink("title") }}>{tr("flow.bring.drop")}</Text>
      </View>
    </If>
  );
}

const keyOf = (at: Route) => (at.page === "point" ? "point-" + at.id : at.page === "drill" ? "drill-" + at.round : at.page);

export function Learning(props: { flow: Flow }) {
  const { flow } = props;
  const { Over } = flow.host;
  const page = () => flow.route().page;
  const { bring, take, busy, Notice } = importer(flow, flow.switchTo);
  const { arrivals } = flow.host;
  if (arrivals) cleanup(arrivals.listen(take));
  const over = signal(false);
  const drop = (uris: string[]) => {
    over.set(false);
    const courses = uris.filter((uri) => uri.toLowerCase().endsWith(".lectio"));
    // Nothing of it is a course. One is enough to be told so.
    for (const uri of courses.length ? courses : uris.slice(0, 1)) take(arrivals!.at(uri));
  };
  const onward = () => (flow.wantsBook() ? bring() : flow.resume());
  const top = () => tabs().some((tab) => tab.id === page());
  const room = () => windowSize().width - beside() - safeArea().left - safeArea().right;
  // Every visit is a new page, even to the lesson that was just left.
  const visit = () => [flow.route()];
  tabs().forEach((tab, i) => keymap.bind("mod+" + (i + 1), () => flow.go(tab.id)));
  // The dock steps back while the map is scrolled on. Every page starts with all of it,
  // but in a window too low for both rows.
  const small = linkedSignal(() => !!page() && low());
  const scrolling = tide(small, (away) => small.set(away));
  return (
    <View
      testID="flow"
      class="flex-1 flex-row"
      onFileDragEnter={arrivals && (() => over.set(true))}
      onFileDragLeave={arrivals && (() => over.set(false))}
      onFileDrop={arrivals && ((e) => drop(e.uris))}
      style={{
        backgroundColor: ink("canvas"),
        paddingLeft: safeArea().left,
        paddingRight: safeArea().right,
      }}
    >
      <If when={nav() === "side"}>
        <Side flow={flow} away={!top() && page() !== "settings"} />
      </If>
      <If when={nav() === "rail" && (top() || page() === "settings")}>
        <Rail flow={flow} />
      </If>
      <If when={page() === "practice" || page() === "shelf"}>
        <Keys map={{ escape: () => flow.go("learn") }} />
      </If>
      {/* A lesson with a rail beside it keeps clear of the top by itself. */}
      <View class="flex-1" style={{ paddingTop: page() === "point" ? 0 : safeArea().top }}>
        <Room.Provider value={room}>
          <Papers flow={flow}>
          <Each of={visit()} key={keyOf}>
            {(at) => {
              const here = at();
              switch (here.page) {
                case "welcome":
                  return (
                    <Arrive>
                      <Welcome flow={flow} bring={bring} busy={busy()} />
                    </Arrive>
                  );
                case "learn":
                  return (
                    <Arrive>
                      <If when={flow.shelf().length > 0} else={<NoBooks flow={flow} title={tr("flow.tab.learn")} />}>
                        <LearnMap flow={flow} scroll={scrolling.move} onward={onward} busy={busy()} />
                      </If>
                    </Arrive>
                  );
                case "practice":
                  return (
                    <Arrive>
                      <If when={flow.shelf().length > 0} else={<NoBooks flow={flow} title={tr("flow.tab.practice")} />}>
                        <PracticeTab flow={flow} />
                      </If>
                    </Arrive>
                  );
                case "shelf":
                  return (
                    <Arrive>
                      <ShelfTab flow={flow} />
                    </Arrive>
                  );
                case "settings":
                  return (
                    <Arrive>
                      <If when={nav() !== "dock"} else={<ShelfTab flow={flow} />}>
                        <SettingsPage flow={flow} />
                      </If>
                    </Arrive>
                  );
                case "search":
                  return <SearchPage flow={flow} />;
                case "chapter":
                  return (
                    <Arrive>
                      <ChapterPage flow={flow} index={here.index} />
                    </Arrive>
                  );
                case "set":
                  return <SetIntro flow={flow} set={flow.book().sets.find((s) => s.id === here.id)!} />;
                case "drill":
                  return <DrillPage flow={flow} />;
                case "point": {
                  const point = flow.step(here.id)!;
                  return isPoint(point) ? <PointPage flow={flow} point={point} trail={here.trail} found={here.found} /> : <></>;
                }
              }
            }}
          </Each>
          </Papers>
        </Room.Provider>
        <If when={nav() !== "side" && (top() || page() === "settings")}>
          <Dock
            flow={flow}
            small={small()}
            expand={scrolling.show}
            onward={onward}
            next={page() === "learn" && flow.shelf().length > 0 ? onto(flow, busy()) : undefined}
          />
        </If>
      </View>
      <Notice />
      <Landing open={over()} />
      {Over ? <Over flow={flow} /> : <></>}
    </View>
  );
}
