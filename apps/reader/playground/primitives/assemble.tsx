import { Text, View, signal } from "nsh";
import { wave } from "../../src/ui/design/motion";
import { compact, ink, t, tint, tool, scaled } from "../../src/ui/design/theme";
import { Bench, useTask } from "./kit";
import { Piece, type Box } from "../../src/ui/design/piece";
import { tr } from "../../src/ui/words";

const words = ["页内偏移", "×", "页框号", "+", "虚拟页号", "页大小"];
const answer = [2, 1, 5, 3, 0];
const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join();
// Multiplication commutes, so both products are the same formula.
const accepted = [answer, [5, 1, 2, 3, 0], [0, 3, 2, 1, 5], [0, 3, 5, 1, 2]];

// Words go up to the line in the order they are pressed, or wherever they are dropped.
export function WordBoard(props: {
  id: string;
  lead: string;
  words: readonly string[];
  width: () => number;
  line: () => number[];
  set: (line: number[]) => void;
  locked: () => boolean;
  passed: () => boolean;
}) {
  const { words, width, line, set } = props;
  let before: number[] = [];
  const gap = t.space[8];
  const pad = () => (compact() ? t.space[8] : t.space[12]);
  const height = () => scaled(t.hit.touch) + t.pilot.block.edge;
  // Every glyph here is about one em wide at most, so the text never clips.
  const size = (id: number) => scaled(words[id].length * tool.content.fontSize) + t.space[32];
  function flow(ids: readonly number[], top: number, room: number, left: number) {
    const boxes = new Map<number, Box>();
    let x = 0;
    let row = 0;
    for (const id of ids) {
      const w = size(id);
      if (x > 0 && x + w > room) {
        x = 0;
        row++;
      }
      boxes.set(id, { x: left + x, y: top + row * (height() + gap), w, h: height() });
      x += w + gap;
    }
    return { boxes, rows: row + 1 };
  }
  const all = words.map((_, i) => i);
  const room = () => width() - 2 * pad();
  // Room for every word, so the tray never jumps while the line grows.
  const lineRows = () => flow(all, 0, room(), 0).rows;
  const caption = () => scaled(t.type.control.lineHeight) + t.space[8];
  const panel = () => caption() + lineRows() * (height() + gap) - gap + 2 * pad();
  const answerBoxes = () => flow(line(), pad() + caption(), room(), pad()).boxes;
  const trayTop = () => panel() + t.space[16];
  const tray = () => flow(all, trayTop(), width(), 0);
  const box = (id: number) => answerBoxes().get(id) ?? tray().boxes.get(id)!;
  function hover(id: number, x: number, y: number) {
    const rest = line().filter((n) => n !== id);
    if (y > panel() + t.space[8]) {
      if (rest.length !== line().length) set(rest);
      return;
    }
    const boxes = flow(rest, pad() + caption(), room(), pad()).boxes;
    const at = rest.findIndex((n) => {
      const b = boxes.get(n)!;
      return y < b.y + b.h + gap / 2 && (x < b.x + b.w / 2 || y < b.y - gap / 2);
    });
    rest.splice(at < 0 ? rest.length : at, 0, id);
    if (!same(rest, line())) set(rest);
  }
  return (
    <View style={{ height: trayTop() + tray().rows * (height() + gap) - gap }}>
      <View
        testID={props.id + "-line"}
        accessible
        accessibilityLabel={tr("lesson.board.line", { words: line().map((id) => words[id]).join(" ") || tr("lesson.board.empty") })}
        class="absolute"
        style={{
          left: 0,
          top: 0,
          width: width(),
          height: panel(),
          borderRadius: t.radius.panel,
          borderCurve: "continuous",
          backgroundColor: tint("well"),
          padding: pad(),
        }}
      >
        <Text style={{ ...t.type.control, color: ink("secondary") }}>{props.lead}</Text>
      </View>
      {words.map((_, id) => (
        <View
          accessible={false}
          class="absolute"
          style={{
            left: tray().boxes.get(id)!.x,
            top: tray().boxes.get(id)!.y,
            width: size(id),
            height: height(),
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor: tint("well"),
          }}
        />
      ))}
      {words.map((word, id) => (
        <Piece
          id={props.id + "-word-" + id}
          label={word}
          place={line().includes(id) ? tr("lesson.board.nth", { n: line().indexOf(id) + 1 }) : tr("lesson.board.unused")}
          box={() => box(id)}
          width={width}
          held={() => false}
          locked={props.locked}
          centered
          glyph={word.length === 1}
          verdict={() => (props.passed() && line().includes(id) ? "right" : undefined)}
          cheer={props.passed}
          turn={() => (props.passed() ? wave(line().indexOf(id), line().length) : 0)}
          onPress={() =>
            set(line().includes(id) ? line().filter((n) => n !== id) : [...line(), id])
          }
          onLift={() => {
            before = line();
          }}
          onDrag={(x, y) => hover(id, x, y)}
          onDrop={(_, __, finished) => {
            if (!finished) set(before);
          }}
        />
      ))}
    </View>
  );
}

export function Assemble() {
  const { checked } = useTask();
  const line = signal<number[]>([]);
  const passed = () => accepted.some((a) => same(a, line()));

  const status = () => {
    if (checked()) return passed() ? "全对。偏移在翻译前后不变。" : "再想想：偏移之前，要先找到页框的起点。";
    if (!line().length) return "点词块放上去，或直接拖";
    return "点一下放回，拖动可以换位";
  };
  return (
    <Bench
      id="assemble"
      title="拼装"
      task="已经查到页框号，拼出物理地址的算式。有一块用不上。"
      status={status()}
      ready={line().length > 0}
      checked={checked()}
      passed={passed()}
      dirty={line().length > 0}
      onClear={() => line.set([])}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {(width) => (
        <WordBoard
          id="assemble"
          lead="物理地址 ="
          words={words}
          width={width}
          line={line}
          set={(next) => line.set(next)}
          locked={checked}
          passed={() => checked() && passed()}
        />
      )}
    </Bench>
  );
}
