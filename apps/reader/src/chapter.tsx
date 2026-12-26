import { SelfTest } from "./self-test";
import { Image, Scroll, Text, View, mount, reduceMotion, signal, type ViewRef, type ScrollRef } from "nsh";
import { Window } from "nsh/desktop";
import { LabDialog, Prose } from "./ui/reading";
import { ReaderShell, readerSettings, type Section } from "./ui/shell";
import { compact, installTheme, layout, space, type as fonts } from "./ui/theme";
import { sample } from "./lab/sample.generated";
import { simulation, Simulation } from "./lab/fifo";
import { Figure } from "./lab/pages";
import hero from "./lab/memory-pages.svg";

type Block = (typeof sample.blocks)[number];

// Set each boundary once, on the following block. It also owns its scroll anchor.
function gapBefore(block: Block, previous?: Block) {
  if (!previous || block.kind === "cite") return space(2);
  if (block.kind === "assessment") return space(12);
  if (block.kind === "markdown" && block.value.startsWith("## ")) return space(8);
  if (block.kind !== "markdown" || previous.kind !== "markdown") return space(6);
  if (previous.value.startsWith("## ")) return space(3);
  return space(4);
}

function Chapter(preview: boolean) {
  const fifo = sample.blocks.find((b) => b.kind === "fifo");
  if (!fifo) throw Error("样稿缺失 FIFO 数据");
  const model = simulation(fifo);
  const expanded = signal(false);
  const active = signal<Section>("top");
  let scroll!: ScrollRef;
  const anchors = new Map<Section, number>();
  const settings = readerSettings();
  const width = signal(0);
  // The illustration stays clear of the first line even at the largest text setting.
  const heroWidth = () =>
    width() >= 752 ? (settings.scale() === 1 ? 148 : 176) : width() >= 680 ? 128 : width() >= 388 ? 80 : 0;
  let frames: ViewRef;
  let focusQuiz: (() => void) | undefined;
  const origins: number[] = [];
  let cursor: { index: number; distance: number } | undefined;
  let pinned = false;
  // Headings of this fixed lecture, in manuscript order.
  const sections: Section[] = ["four", "compare", "belady"];
  let nextSection = 0;
  const landmarks = sample.blocks.map((b): Section | undefined => {
    if (b.kind === "fifo") return "demo";
    if (b.kind === "assessment") return "quiz";
    if (b.kind === "markdown" && b.value.startsWith("## ")) return sections[nextSection++];
  });
  // On tall screens the final two destinations may share the same scroll
  // offset. Keep the explicit selection when the viewport cannot scroll further.
  let destination: Section = "top";
  // Moving native focus to an off-screen control can cancel scrollTo.
  // Hand off only after the intended anchor enters the reading viewport.
  let pendingFocus: (() => void) | undefined;
  let offset = 0;
  let limit = Infinity;
  function focusDestination() {
    const focus = pendingFocus;
    pendingFocus = undefined;
    focus?.();
  }
  function jump(name: Section) {
    const y = name === "top" ? 0 : anchors.get(name);
    if (y === undefined) return;
    pendingFocus = name === "quiz" ? focusQuiz : name === "demo" ? () => frames?.focus() : undefined;
    destination = name;
    active.set(name);
    const target = Math.max(0, y - space(6));
    // A sheet may have just restored keyboard focus into the lecture.
    // Native scrolling can change before its final offset reaches us.
    const settled = Math.abs(offset - Math.min(target, limit)) < 1;
    cursor = undefined;
    pinned = false;
    // A focus transfer and a running animated scroll can cancel each other
    // on GTK. Move to the destination first when a control takes focus.
    scroll.scrollTo({ y: target, animated: !pendingFocus && !settled && !reduceMotion() });
    if (settled) focusDestination();
  }
  function content(b: Block) {
    switch (b.kind) {
      case "markdown":
        return <Prose markdown={b.value} scale={settings.scale()} />;
      case "fifo":
        return (
          <Simulation
            full={false}
            register={(node) => {
              frames = node;
            }}
            model={model}
            toggle={() => expanded.set(true)}
          />
        );
      case "figure":
        return <Figure alt={b.alt} />;
      case "compare":
        return (
          <View class="gap-6" style={{ flexDirection: compact() ? "column" : "row" }}>
            {b.panes.map((p, i) => (
              <View
                testID={"pane-" + i}
                class="gap-2 pt-3 border-t border-border"
                style={{ flexGrow: 1, flexBasis: compact() ? "auto" : 0 }}
              >
                <Text class="font-semibold text-foreground">{p.title}</Text>
                <Text class="font-mono text-foreground" style={{ fontSize: fonts.label, lineHeight: 28 }}>
                  {p.code}
                </Text>
              </View>
            ))}
          </View>
        );
      case "cite":
        return <Text class="text-sm text-muted-foreground">{b.label}</Text>;
      case "assessment":
        if (!preview)
          return (
            <SelfTest
              register={(fn) => {
                focusQuiz = fn;
              }}
              scale={settings.scale()}
              item={b}
              review={() => jump("demo")}
            />
          );
        return (
          <View class="border-t border-border pt-6">
            <View class="flex-row justify-between items-center">
              <Text
                testID="quiz-title"
                class="text-foreground"
                style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: fonts.section() }}
              >
                课后自测
              </Text>
              <Text class="text-muted-foreground text-sm">仅预览，不记录作答</Text>
            </View>
            <Text
              class="text-foreground mt-6"
              style={{
                fontSize: fonts.body(settings.scale()),
                lineHeight: fonts.leading(settings.scale()),
              }}
            >
              {b.prompt}
            </Text>
            <View class="flex-row gap-6 mt-2">
              {b.options.map((option, i) => (
                <View class="flex-row items-center gap-2 min-w-16">
                  <Text class="text-foreground">{String.fromCharCode(65 + i)}</Text>
                  <Text class="text-foreground">{option.text}</Text>
                </View>
              ))}
            </View>
          </View>
        );
    }
  }
  return (
    <ReaderShell current={active()} go={jump} settings={settings}>
      <Scroll
        ref={scroll}
        testID="lecture"
        class="flex-1"
        onScroll={(e) => {
          offset = e.offset.y;
          limit = Math.max(0, e.contentSize.height - e.size.height);
          const y = e.offset.y + space(6) + space(8);
          const index = origins.findLastIndex((top) => top <= e.offset.y + space(6));
          cursor = index < 0 ? undefined : { index, distance: origins[index] - e.offset.y };
          pinned = e.offset.y + e.size.height >= e.contentSize.height - 2;
          const goal = (anchors.get(destination) ?? 0) - space(6);
          if (pendingFocus && Math.abs(offset - Math.min(goal, limit)) < 1) focusDestination();
          if (pinned) {
            const visible = (anchors.get(destination) ?? 0) >= e.offset.y - 1;
            active.set(visible ? destination : "quiz");
          } else {
            const current = landmarks.findLast(
              (id) => id !== undefined && y >= (anchors.get(id) ?? Infinity),
            );
            active.set(current ?? "top");
          }
        }}
      >
        <View
          selectable
          testID="column"
          class="w-full self-center"
          onLayout={(e) => {
            width.set(e.bounds.size.width);
            if (pinned) scroll.scrollTo({ y: e.bounds.size.height, animated: false });
          }}
          style={{
            maxWidth: layout.measure + 2 * layout.gutter(),
            paddingHorizontal: layout.gutter(),
            paddingTop: space(compact() ? 6 : 12),
            paddingBottom: space(12),
          }}
        >
          <If when={heroWidth() > 0}>
            <Image
              accessible={false}
              src={hero}
              style={{
                position: "absolute",
                right: layout.gutter(),
                top: space(compact() ? 4 : 8),
                width: heroWidth(),
                height: heroWidth() * 0.75,
                objectFit: "contain",
                pointerEvents: "none",
              }}
            />
          </If>
          <View testID="section-title" class="flex-row items-center gap-3">
            <Text class="text-primary font-semibold" style={{ fontSize: fonts.ui }}>
              第 3 节
            </Text>
            <View class="h-px w-6 bg-primary" />
            <Text class="text-primary font-medium" style={{ fontSize: fonts.ui }}>
              页面置换算法
            </Text>
          </View>
          {sample.blocks.map((b, i) => (
            <View
              testID={"block-" + b.line}
              style={{
                marginTop: gapBefore(b, sample.blocks[i - 1]),
                paddingRight:
                  heroWidth() && (i === 0 || (i === 1 && heroWidth() > 100)) ? heroWidth() + space(2) : 0,
              }}
              onLayout={(e) => {
                const id = landmarks[i];
                const y = e.bounds.origin.y;
                if (id) anchors.set(id, y);
                // On reflow keep the visible paragraph in place, not its old
                // absolute pixel offset. At the end, follow the result instead.
                if (!pinned && cursor?.index === i && origins[i] !== y) {
                  scroll.scrollTo({ y: Math.max(0, y - cursor.distance), animated: false });
                }
                origins[i] = y;
              }}
            >
              {content(b)}
            </View>
          ))}
        </View>
      </Scroll>
      <LabDialog open={expanded()} close={() => expanded.set(false)}>
        <Scroll class="flex-1" contentClass="grow justify-center px-4 py-6">
          <View class="w-full self-center" style={{ maxWidth: 820 }}>
            <Simulation full model={model} toggle={() => expanded.set(false)} />
          </View>
        </Scroll>
      </LabDialog>
    </ReaderShell>
  );
}
export function startReader(options: { preview: boolean }) {
  installTheme();
  mount(() => <Window id="main">{() => Chapter(options.preview)}</Window>);
}
