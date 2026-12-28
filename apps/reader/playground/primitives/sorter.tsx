import { Text, View, signal, type Signal, type ViewRef } from "nsh";
import { Button } from "nsh/base";
import { respond, wave } from "../../src/ui/design/motion";
import { ink, over as tone, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Bench, Piece, inside, pigments, scaled, tall, useTask, type Box, type Verdict } from "./kit";

type Item = { label: string; answer: number | null; pigment?: number };
type Spec = {
  id: string;
  title: string;
  task: string;
  items: readonly Item[];
  bins: readonly string[];
  // One piece per bin turns sorting into placing.
  single?: boolean;
  done: string;
};

// Classify and Place are the same gesture. Only how much a bin holds differs.
export function SortBoard(props: {
  id: string;
  items: readonly { label: string; pigment?: number }[];
  bins: readonly string[];
  // One piece per bin turns sorting into placing.
  single?: boolean;
  width: () => number;
  places: () => readonly (number | null)[];
  set: (places: readonly (number | null)[]) => void;
  held: Signal<number | null>;
  locked: () => boolean;
  verdict: (id: number) => Verdict;
  passed: () => boolean;
}) {
  const { width, places, held } = props;
  const spec = props;
  const labels = spec.items.map((item) => item.label);
  // A number is a card. Words need a slip as wide as they are.
  const words = labels.some((label) => label.length > 2);
  const wanted = () => (words ? Math.max(...labels.map((label) => label.length)) * scaled(tool.content.fontSize) + t.space[24] : t.fifo.width);
  // Bins keep arrival order, so a piece lands under the ones already there.
  const arrival = signal<readonly number[]>(places().flatMap((p, id) => (p === null ? [] : [id])));
  const over = signal<number | null>(null);
  const nodes: ViewRef[] = [];
  const members = (bin: number) => arrival().filter((id) => places()[id] === bin);
  // Box by box, then down each one.
  const reading = () => spec.bins.flatMap((_, i) => members(i));

  function put(id: number, bin: number | null) {
    const next = [...places()];
    const origin = next[id];
    if (origin === bin) return;
    if (spec.single && bin !== null) {
      const resident = members(bin)[0];
      // Pieces trade places when both are on the board already.
      if (resident !== undefined) next[resident] = origin;
    }
    next[id] = bin;
    arrival.set([...arrival().filter((n) => n !== id), id]);
    props.set(next);
  }
  function choose(bin: number | null) {
    const id = held();
    if (id === null) return;
    put(id, bin);
    held.set(null);
    nodes[id]?.focus();
  }
  function press(id: number) {
    const picked = held();
    if (picked !== null && picked !== id && places()[id] !== null) return choose(places()[id]);
    held.set(picked === id ? null : id);
  }
  const gap = t.space[12];
  const pad = t.space[8];
  const caption = () => scaled(t.type.control.lineHeight) * Math.max(...spec.bins.map((name) => Math.ceil((name.length * scaled(t.type.control.fontSize)) / Math.max(1, binWidth() - 2 * t.space[12])))) + t.space[16];
  // A place fits its card, so it reads as a slot and not as a form area.
  const binWidth = () => {
    const share = (width() - gap * (spec.bins.length - 1)) / spec.bins.length;
    return spec.single ? Math.min(share, wanted() + 2 * t.space[16]) : share;
  };
  const binLeft = () => (width() - spec.bins.length * (binWidth() + gap) + gap) / 2;
  // Four cards keep one row even in the narrowest window.
  const card = () =>
    Math.min(
      wanted(),
      Math.floor((width() - pad * (spec.items.length - 1)) / spec.items.length),
    );
  const tile = () =>
    spec.single
      ? { w: card(), h: words ? tall(labels, card() - t.space[8]) : Math.round((card() * t.fifo.height) / t.fifo.width) }
      : { w: binWidth() - 2 * pad, h: Math.max(scaled(binWidth() < 200 ? 56 : 44), tall(labels, binWidth() - 2 * pad - 2 * t.space[12] - t.component.icon.size - t.space[8])) };
  const columns = () =>
    (spec.single ? spec.items.length : spec.bins.length);
  const rows = () => Math.ceil(spec.items.length / columns());
  const trayHeight = () => rows() * (tile().h + pad) - pad;
  const binTop = () => trayHeight() + t.space[24];
  const depth = () =>
    spec.single ? 1 : Math.max(3, ...spec.bins.map((_, i) => members(i).length + (over() === i ? 1 : 0)));
  const binHeight = () => caption() + depth() * (tile().h + pad);
  const bin = (i: number): Box => ({
    x: binLeft() + i * (binWidth() + gap),
    y: binTop(),
    w: binWidth(),
    h: binHeight(),
  });
  const trayBox = (id: number): Box => {
    const lane = columns() * (tile().w + pad) - pad;
    return {
      // Tray columns share their edges with the bins below.
      x: spec.single
        ? (width() - lane) / 2 + id * (tile().w + pad)
        : (id % columns()) * (binWidth() + gap) + pad,
      y: Math.floor(id / columns()) * (tile().h + pad),
      ...tile(),
    };
  };
  const box = (id: number): Box => {
    const at = places()[id];
    if (at === null) return trayBox(id);
    const b = bin(at);
    const row = members(at).indexOf(id);
    return {
      x: spec.single ? b.x + (b.w - tile().w) / 2 : b.x + pad,
      y: b.y + caption() + Math.max(0, row) * (tile().h + pad),
      ...tile(),
    };
  };
  // Every bin that would take the piece shows its rim. The one under it turns blue.
  const rim = (i: number) => {
    if (held() === null && over() !== i) return undefined;
    const aimed = over() === i;
    return (
      "inset 0 0 0 " +
      (aimed ? t.component.focus.width : t.optical.step) +
      "px " +
      ink(aimed ? "action" : "outline")
    );
  };
  const find = (x: number, y: number) => {
    const i = spec.bins.findIndex((_, n) => inside(bin(n), x, y));
    return i < 0 ? null : i;
  };
  return (
    <View style={{ height: binTop() + binHeight() }}>
      {spec.items.map((_, id) => (
        <View
          accessible={false}
          class="absolute"
          style={{
            left: trayBox(id).x,
            top: trayBox(id).y,
            width: tile().w,
            height: tile().h,
            borderRadius: t.radius.control,
            borderCurve: "continuous",
            backgroundColor: tint("well"),
          }}
        />
      ))}
      {spec.bins.map((name, i) => (
        <Button
          testID={spec.id + "-bin-" + i}
          accessibilityLabel={
            name +
            "，" +
            (members(i).length
              ? "已放" + members(i).map((id) => spec.items[id].label).join("、")
              : "空")
          }
          disabled={props.locked() || held() === null}
          onPress={() => choose(i)}
          class="absolute"
          style={{
            left: bin(i).x,
            top: bin(i).y,
            width: bin(i).w,
            height: bin(i).h,
            paddingTop: t.space[8],
            paddingHorizontal: t.space[12],
            borderRadius: t.radius.panel,
            borderCurve: "continuous",
            backgroundColor: over() === i ? tone("experiment", "well", "hover") : tint("well"),
            boxShadow: rim(i),
            transitionProperty: "background-color",
            transitionDuration: respond(),
          }}
          hoverStyle={{ backgroundColor: held() !== null ? tone("experiment", "well", "hover") : tint("well") }}
          activeStyle={{ backgroundColor: tone("experiment", "well", "pressed") }}
          focusVisibleStyle={{ boxShadow: ring(rim(i)) }}
        >
          <Text
            style={{
              ...t.type.control,
              textAlign: spec.single ? "center" : "left",
              color: ink("secondary"),
            }}
          >
            {name}
          </Text>
        </Button>
      ))}
      {spec.items.map((item, id) => (
        <Piece
          id={spec.id + "-item-" + id}
          label={item.label}
          place={places()[id] === null ? "未放" : "在" + spec.bins[places()[id]!]}
          box={() => box(id)}
          width={width}
          held={() => held() === id}
          locked={props.locked}
          centered={spec.single}
          pigment={item.pigment === undefined ? undefined : pigments[item.pigment]}
          verdict={() =>
            places()[id] === null ? undefined : props.verdict(id)
          }
          turn={() => (props.passed() ? wave(reading().indexOf(id), reading().length) : 0)}
          nodeRef={(node) => {
            nodes[id] = node;
          }}
          keys={{ escape: () => held.set(null) }}
          onPress={() => press(id)}
          onLift={() => held.set(null)}
          onDrag={(x, y) => over.set(find(x, y))}
          onDrop={(x, y, finished) => {
            over.set(null);
            if (finished) put(id, find(x, y));
          }}
        />
      ))}
    </View>
  );
}

function Sorter(props: { spec: Spec }) {
  const { spec } = props;
  const { checked } = useTask();
  const home = spec.items.map(() => null as number | null);
  const places = signal<(number | null)[]>(home);
  const held = signal<number | null>(null);
  const members = (bin: number) => places().filter((p) => p === bin);
  const placed = () => places().filter((p) => p !== null).length;
  const ready = () =>
    spec.single ? spec.bins.every((_, i) => members(i).length === 1) : placed() === spec.items.length;
  const right = (id: number) => places()[id] === spec.items[id].answer;
  const score = () => spec.items.filter((item, id) => item.answer !== null && right(id)).length;
  const total = spec.items.filter((item) => item.answer !== null).length;

  const status = () => {
    if (checked()) return score() === total ? spec.done : "放对了 " + score() + " 张，共 " + total + " 张。";
    if (held() !== null) return "点一个框放下";
    return placed() ? "已放 " + placed() + " 张，仍可拿出来改" : "拖进框里，或点一下纸片再点框";
  };
  return (
    <Bench
      id={spec.id}
      title={spec.title}
      task={spec.task}
      status={status()}
      ready={ready()}
      checked={checked()}
      passed={score() === total}
      dirty={placed() > 0}
      onClear={() => {
        held.set(null);
        places.set(home);
      }}
      onCheck={() => {
        held.set(null);
        checked.set(true);
      }}
      onRetry={() => checked.set(false)}
    >
      {(width) => (
        <SortBoard
          id={spec.id}
          items={spec.items}
          bins={spec.bins}
          single={spec.single}
          width={width}
          places={places}
          set={(next) => places.set([...next])}
          held={held}
          locked={checked}
          verdict={(id) => (checked() ? (right(id) ? "right" : "wrong") : undefined)}
          passed={() => checked() && score() === total}
        />
      )}
    </Bench>
  );
}

const classify: Spec = {
  id: "classify",
  title: "分类",
  task: "由硬件查页表的机器上，这些事由谁来做？",
  bins: ["处理器", "操作系统"],
  items: [
    { label: "查 TLB", answer: 0 },
    { label: "挑选换出的页", answer: 1 },
    { label: "触发缺页异常", answer: 0 },
    { label: "从磁盘调入页", answer: 1 },
    { label: "检查访问权限", answer: 0 },
  ],
  done: "全对。处理器发现问题，操作系统来解决。",
};
const place: Spec = {
  id: "place",
  title: "放置",
  task: "三个页框，按 FIFO 依次读 1、2、3、4、1。现在队列里是谁？",
  single: true,
  bins: ["队首", "中间", "队尾"],
  items: [
    { label: "1", answer: 2, pigment: 0 },
    { label: "2", answer: null, pigment: 1 },
    { label: "3", answer: 0, pigment: 2 },
    { label: "4", answer: 1, pigment: 3 },
  ],
  done: "全对。第 2 页刚被换出。",
};
export const Classify = () => <Sorter spec={classify} />;
export const Place = () => <Sorter spec={place} />;
