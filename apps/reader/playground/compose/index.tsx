import { Text, View, signal } from "nsh";
import { Segmented } from "../../src/ui/design/segmented";
import { Heading, Paragraph } from "../../src/ui/design/type";
import { ink, t } from "../../src/ui/design/theme";
import { Code } from "../../src/content/code";
import { lessons } from "./lessons.generated";
import { LessonView } from "../../src/compose/lesson";
import { native } from "../../src/compose/native";
import { runLessonsIn } from "../../src/compose/sandbox";

runLessonsIn(native);

export const contents = [
  { name: "代码", id: "load" },
  { name: "表格", id: "cost" },
  { name: "访问序列", id: "visits" },
];
export const uses = [
  { name: "标记", use: "mark" },
  { name: "点选", use: "pick" },
  { name: "填空", use: "fill" },
  { name: "揭示", use: "reveal" },
];

// Every file the author wrote, under what it became.
function Written(props: { id: string; lesson: string }) {
  return (
    <View style={{ gap: t.gap.paragraph }}>
      {lessons[props.lesson].files.map((file, i) => (
        <Code
          id={props.id + (i ? "-" + i : "")}
          title={i ? "作者自己写的教具（" + file.name + "）" : "上面这一段的讲义原文（" + file.name + "）"}
          lines={file.source.split("\n").map((text, n) => ({ id: String(n + 1), text }))}
        />
      ))}
    </View>
  );
}

export function Ready() {
  const content = signal(0);
  const use = signal(0);
  const lesson = () => contents[content()].id + "-" + uses[use()].use;
  const Row = (props: { name: string; id: string; labels: string[]; value: number; choose: (i: number) => void }) => (
    <View class="flex-row flex-wrap items-center" style={{ gap: t.gap.action }}>
      <Text style={{ ...t.type.control, color: ink("secondary") }}>{props.name}</Text>
      <Segmented id={props.id} label={props.name} labels={props.labels} value={props.value} choose={props.choose} />
    </View>
  );
  return (
    <View testID="ready" style={{ gap: t.gap.block }}>
      <View style={{ gap: t.gap.paragraph }}>
        <Heading title="直接用" />
        <Paragraph prose markdown="选一份内容，再选要做什么。三份内容和四种做法可以随意搭，换哪一边都不用改另一边。" />
        <Row name="内容" id="ready-content" labels={contents.map((c) => c.name)} value={content()} choose={(i) => content.set(i)} />
        <Row name="做法" id="ready-use" labels={uses.map((u) => u.name)} value={use()} choose={(i) => use.set(i)} />
      </View>
      <Each of={[lesson()]} key={(name) => name}>
        {(name) => (
          <View style={{ gap: t.gap.block }}>
            <LessonView id="ready-scene" lesson={lessons[name()]} />
            <Written id="ready-written" lesson={name()} />
          </View>
        )}
      </Each>
    </View>
  );
}

function Page(props: { id: string; lessons: readonly string[] }) {
  return (
    <View testID={props.id} style={{ gap: t.gap.section }}>
      {props.lessons.map((name, i) => (
        <View style={{ gap: t.gap.paragraph }}>
          <LessonView id={props.id + "-scene" + (i ? "-" + i : "")} lesson={lessons[name]} />
          <View style={{ paddingVertical: t.space[8] }}>
            <Written id={props.id + "-written" + (i ? "-" + i : "")} lesson={name} />
          </View>
        </View>
      ))}
    </View>
  );
}
// A whole section, the way a reader meets it.
export const Paging = () => <LessonView id="paging" lesson={lessons.paging} />;
export const Demand = () => <LessonView id="demand" lesson={lessons.demand} />;
export const Allotment = () => <LessonView id="allotment" lesson={lessons.allotment} />;
export const Whole = () => <LessonView id="whole" lesson={lessons.replacement} />;
export const Linked = () => <Page id="linked" lessons={["lookup"]} />;
export const Drawn = () => <Page id="drawn" lessons={["route"]} />;
export const Moving = () => <Page id="moving" lessons={["tree"]} />;
export const Charted = () => <Page id="charted" lessons={["chart"]} />;
export const Pictured = () => <Page id="pictured" lessons={["photo"]} />;
export const Moves = () => <Page id="moves" lessons={["moves"]} />;
export const Own = () => <Page id="own" lessons={["clock", "split"]} />;
