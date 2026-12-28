// A lesson from start to finish, on the settled design. One window, one flow:
// map, lesson, questions, result, map again. Nothing here is saved.
import { Image, Text, View, keymap, safeArea, windowSize } from "nsh";
import { Button } from "nsh/base";
import mark from "../../src/ui/mark.svg";
import { respond } from "../../src/ui/design/motion";
import { SymbolIcon, type SymbolName } from "../../src/ui/design/symbols";
import { Ground, ink, ring, t } from "../../src/ui/design/theme";
import { Room } from "../stage";
import { createFlow, type Flow, type Tab } from "./course";
import { DrillPage, SetIntro } from "./drill";
import { LearnMap } from "./map";
import { Arrive, Row, wide } from "./parts";
import { Papers } from "./paper";
import { PointPage } from "./point";
import { isPoint } from "./outline";
import { SettingsPage } from "./settings";
import { NoBooks, ShelfTab } from "./shelf";
import { ChapterPage, PracticeTab, SearchPage } from "./tabs";

const tabs: { id: Tab; title: string; icon: SymbolName }[] = [
  { id: "learn", title: "学习", icon: "path" },
  { id: "practice", title: "练习", icon: "quiz" },
  { id: "shelf", title: "书架", icon: "shelf" },
];

function BottomTabs(props: { flow: Flow }) {
  const { flow } = props;
  return (
    <View
      testID="bottom-tabs"
      class="flex-row"
      style={{ backgroundColor: ink("sidebar"), paddingVertical: t.space[4], paddingHorizontal: t.space[8] }}
    >
      {tabs.map((tab) => {
        const here = () => flow.route().page === tab.id;
        return (
          <Button
            testID={"tab-" + tab.id}
            selected={here()}
            accessibilityLabel={tab.title}
            onPress={() => flow.go(tab.id)}
            class="flex-1 items-center justify-center"
            style={{
              minHeight: t.hit.touch,
              gap: t.space[4],
              borderRadius: t.radius.control,
              borderCurve: "continuous",
              transitionProperty: "background-color",
              transitionDuration: respond(),
            }}
            hoverStyle={{ backgroundColor: ink("hover") }}
            activeStyle={{ backgroundColor: ink("pressed") }}
            focusVisibleStyle={{ boxShadow: ring() }}
          >
            <SymbolIcon name={tab.icon} active={here()} />
            <Text style={{ ...t.type.caption, color: ink(here() ? "onSelected" : "secondary") }}>{tab.title}</Text>
          </Button>
        );
      })}
    </View>
  );
}

function Side(props: { flow: Flow }) {
  const { flow } = props;
  return (
    <Ground.Provider value="sidebar">
      <View
        testID="flow-rail"
        style={{ width: t.reader.side, backgroundColor: ink("sidebar"), paddingHorizontal: t.space[12], gap: t.gap.intro }}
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
          {tabs.map((tab) => (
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
        <View style={{ paddingBottom: t.space[12] }}>
          <Row
            id="settings"
            dense
            icon="settings"
            title="设置"
            selected={flow.route().page === "settings"}
            onPress={() => flow.route.set({ page: "settings" })}
          />
        </View>
      </View>
    </Ground.Provider>
  );
}

export function LearningFlow(props: { exit?: () => void }) {
  const flow = createFlow();
  const page = () => flow.route().page;
  const top = () => tabs.some((tab) => tab.id === page());
  const room = () => windowSize().width - (wide() ? t.reader.side : 0);
  // Every visit is a new page, even to the lesson that was just left.
  const visit = () => [flow.route()];
  tabs.forEach((tab, i) => keymap.bind("mod+" + (i + 1), () => flow.go(tab.id)));
  const key = () => {
    const at = flow.route();
    return at.page === "point" ? "point-" + at.id : at.page === "drill" ? "drill-" + at.round : at.page;
  };
  return (
    <View
      testID="flow"
      class="flex-1 flex-row"
      style={{
        backgroundColor: ink("canvas"),
        paddingTop: safeArea().top,
        paddingBottom: safeArea().bottom,
        paddingLeft: safeArea().left,
        paddingRight: safeArea().right,
      }}
    >
      <If when={wide() && (top() || page() === "settings")}>
        <Side flow={flow} />
      </If>
      <View class="flex-1">
        <Room.Provider value={room}>
          <Papers flow={flow}>
          <Each of={visit()} key={key}>
            {(at) => {
              const here = at();
              switch (here.page) {
                case "learn":
                  return (
                    <Arrive>
                      <If when={flow.shelf().length > 0} else={<NoBooks flow={flow} />}>
                        <LearnMap flow={flow} />
                      </If>
                    </Arrive>
                  );
                case "practice":
                  return (
                    <Arrive>
                      <If when={flow.shelf().length > 0} else={<NoBooks flow={flow} />}>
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
                      <SettingsPage flow={flow} exit={props.exit} />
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
                  return isPoint(point) ? <PointPage flow={flow} point={point} trail={here.trail} /> : <></>;
                }
              }
            }}
          </Each>
          </Papers>
        </Room.Provider>
        <If when={!wide() && top()}>
          <BottomTabs flow={flow} />
        </If>
      </View>
    </View>
  );
}
