import {
  Canvas,
  PanResponder,
  Text,
  View,
  createAnimatedValue,
  signal,
  type PanResponderInstance,
  type ViewRef,
} from "nsh";
import { Button } from "nsh/base";
import { travel, settle, wave } from "../../src/ui/design/motion";
import { depth, ink, over, reduced, ring, t, tint, tool } from "../../src/ui/design/theme";
import { Mark } from "../../src/ui/design/choice";
import { Bench, inside, pigmentInk, pigments, scaled, useTask, type Box } from "./kit";

type Spec = {
  id: string;
  title: string;
  task: string;
  left: readonly string[];
  right: readonly string[];
  // The right node of each left node, or null when it must stay loose.
  answer: readonly (number | null)[];
  directed?: boolean;
  heads: readonly [string, string];
  done: string;
};

// Match draws a plain line. Connect adds the arrow, and allows loose ends.
function Linker(props: { spec: Spec }) {
  const { spec } = props;
  const { checked } = useTask();
  const none = spec.left.map(() => null as number | null);
  const links = signal(none);
  const held = signal<number | null>(null);
  const aim = signal<number | null>(null);
  const live = signal<number | null>(null);
  // Either end may start. An answer never depends on which one did.
  const heldRight = signal<number | null>(null);
  const liveRight = signal<number | null>(null);
  const aimLeft = signal<number | null>(null);
  const newestTail = signal<number | null>(null);
  const tipX = createAnimatedValue();
  const tipY = createAnimatedValue();
  // The newest line settles into its port. Earlier lines are already still.
  const newest = signal<number | null>(null);
  const nodes: ViewRef[] = [];
  const count = () => links().filter((n) => n !== null).length;
  const needed = spec.answer.filter((n) => n !== null).length;
  const ok = (i: number) => links()[i] === spec.answer[i];
  const score = () => spec.left.filter((_, i) => ok(i)).length;

  function connect(from: number, to: number | null) {
    links.set(links().map((n, i) => (i === from ? to : n === to ? null : n)));
  }
  const status = () => {
    if (checked())
      return score() === spec.left.length
        ? spec.done
        : "对了 " + score() + " 处，共 " + spec.left.length + " 处。";
    if (heldRight() !== null) return "点左边一项连上";
    if (held() !== null) return links()[held()!] === null ? "点右边一项连上" : "点另一项改连，点已连的一项断开";
    return count() ? "已连 " + count() + " 条，点任一端可以改" : "拖动圆点，或依次点两端";
  };
  return (
    <Bench
      id={spec.id}
      title={spec.title}
      task={spec.task}
      status={status()}
      ready={spec.directed ? count() > 0 : count() === needed}
      checked={checked()}
      passed={score() === spec.left.length}
      dirty={count() > 0}
      onClear={() => {
        held.set(null);
        heldRight.set(null);
        newest.set(null);
        newestTail.set(null);
        links.set(none);
      }}
      onCheck={() => {
        held.set(null);
        heldRight.set(null);
        checked.set(true);
      }}
      onRetry={() => checked.set(false)}
    >
      {(width) => {
        const head = () => scaled(t.type.caption.lineHeight) + t.space[8];
        const tight = () => width() < t.container.sequence / 2 + 80;
        // The gulf between the columns belongs to the lines.
        const leftWidth = () => Math.floor(width() * (spec.directed ? 0.3 : tight() ? 0.36 : 0.28));
        const rightWidth = () => Math.floor(width() * (spec.directed ? 0.3 : 0.44));
        // The longest label sets one height for every row. A full-width glyph is one em,
        // and the left column also keeps room for its mark.
        const lines = () => {
          const mark = t.component.icon.size + t.space[4];
          const rows = (labels: readonly string[], room: number) =>
            labels.map((text) => Math.ceil(text.length / Math.max(1, Math.floor(room / scaled(tool.content.fontSize)))));
          return Math.max(
            ...rows(spec.left, leftWidth() - 2 * t.space[12] - mark),
            ...rows(spec.right, rightWidth() - 2 * t.space[12]),
          );
        };
        const height = () =>
          Math.max(scaled(tight() ? 64 : 48), scaled(lines() * tool.content.lineHeight) + t.space[16]);
        const pitch = () => height() + t.space[12];
        const leftBox = (i: number): Box => ({ x: 0, y: head() + i * pitch(), w: leftWidth(), h: height() });
        const rightBox = (i: number): Box => ({
          x: width() - rightWidth(),
          y: head() + i * pitch(),
          w: rightWidth(),
          h: height(),
        });
        const rowCount = Math.max(spec.left.length, spec.right.length);
        const total = () => head() + rowCount * pitch() - t.space[12];
        const port = (box: Box, side: "left" | "right") => ({
          x: side === "right" ? box.x + box.w : box.x,
          y: box.y + box.h / 2,
        });
        // Generous around the target, since the eye aims for the dot.
        const target = (x: number, y: number) => {
          const i = spec.right.findIndex((_, n) => {
            const b = rightBox(n);
            return inside({ x: b.x - t.space[32], y: b.y, w: b.w + t.space[32], h: b.h }, x, y);
          });
          return i < 0 ? null : i;
        };
        // A line the reader let go settles. One drawn by two presses just runs across.
        const arrive = (end: { x: number; y: number }, dropped: boolean) =>
          Promise.all(
            dropped
              ? [settle(tipX, end.x), settle(tipY, end.y)]
              : [tipX.timing(end.x, travel()), tipY.timing(end.y, travel())],
          );
        function land(from: number, to: number, drop?: { x: number; y: number }) {
          const start = port(leftBox(from), "right");
          const end = port(rightBox(to), "left");
          connect(from, to);
          newestTail.set(null);
          if (reduced()) {
            newest.set(null);
            return;
          }
          tipX.set(drop?.x ?? start.x);
          tipY.set(drop?.y ?? start.y);
          newest.set(from);
          void arrive(end, !!drop).then((done) => {
            if (done.every((d) => d.finished) && newest() === from) newest.set(null);
          });
        }
        // The loose end sits under the pointer, wherever on the card it was grabbed.
        let board: ViewRef | undefined;
        let corner: { x: number; y: number } | undefined;
        const locate = () => {
          corner = undefined;
          void board?.measure().then((m) => {
            if (m) corner = m.pagePosition;
          });
        };
        const tip = (origin: { x: number; y: number }, g: { dx: number; dy: number; moveX: number; moveY: number }) =>
          corner
            ? { x: g.moveX - corner.x, y: g.moveY - corner.y }
            : { x: origin.x + g.dx, y: origin.y + g.dy };
        const pans: PanResponderInstance[] = spec.left.map((_, i) => {
          let origin = { x: 0, y: 0 };
          let before: (number | null)[] = none;
          return PanResponder.create({
            onMoveShouldSetPanResponder: (_, g) =>
              !checked() && Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy),
            onPanResponderGrant: () => {
              origin = port(leftBox(i), "right");
              before = links();
              held.set(null);
              heldRight.set(null);
              newest.set(null);
              newestTail.set(null);
              tipX.set(origin.x);
              tipY.set(origin.y);
              connect(i, null);
              live.set(i);
            },
            onPanResponderMove: (_, g) => {
              const p = tip(origin, g);
              tipX.set(p.x);
              tipY.set(p.y);
              aim.set(target(p.x, p.y));
            },
            onPanResponderRelease: (_, g) => {
              const p = tip(origin, g);
              const to = target(p.x, p.y);
              live.set(null);
              aim.set(null);
              if (to !== null) land(i, to, p);
            },
            onPanResponderTerminate: () => {
              live.set(null);
              aim.set(null);
              links.set(before);
            },
            onPanResponderTerminationRequest: () => false,
          });
        });
        const leftTarget = (x: number, y: number) => {
          const i = spec.left.findIndex((_, n) => {
            const b = leftBox(n);
            return inside({ ...b, w: b.w + t.space[32] }, x, y);
          });
          return i < 0 ? null : i;
        };
        // Drawn from the right, the loose end is the tail. The arrow stays put.
        function landTail(from: number, to: number, dropped: boolean) {
          const end = port(leftBox(from), "right");
          connect(from, to);
          newest.set(null);
          if (reduced()) return newestTail.set(null);
          newestTail.set(from);
          void arrive(end, dropped).then((done) => {
            if (done.every((d) => d.finished) && newestTail() === from) newestTail.set(null);
          });
        }
        const rightPans: PanResponderInstance[] = spec.right.map((_, i) => {
          let origin = { x: 0, y: 0 };
          let before: (number | null)[] = none;
          return PanResponder.create({
            onMoveShouldSetPanResponder: (_, g) =>
              !checked() && Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy),
            onPanResponderGrant: () => {
              origin = port(rightBox(i), "left");
              before = links();
              held.set(null);
              heldRight.set(null);
              newest.set(null);
              newestTail.set(null);
              tipX.set(origin.x);
              tipY.set(origin.y);
              links.set(before.map((n) => (n === i ? null : n)));
              liveRight.set(i);
            },
            onPanResponderMove: (_, g) => {
              const p = tip(origin, g);
              tipX.set(p.x);
              tipY.set(p.y);
              aimLeft.set(leftTarget(p.x, p.y));
            },
            onPanResponderRelease: (_, g) => {
              const p = tip(origin, g);
              const from = leftTarget(p.x, p.y);
              liveRight.set(null);
              aimLeft.set(null);
              if (from !== null) landTail(from, i, true);
            },
            onPanResponderTerminate: () => {
              liveRight.set(null);
              aimLeft.set(null);
              links.set(before);
            },
            onPanResponderTerminationRequest: () => false,
          });
        });
        function press(side: "left" | "right", i: number) {
          if (side === "left") {
            const to = heldRight();
            if (to !== null) {
              heldRight.set(null);
              if (links()[i] === to) connect(i, null);
              else {
                const start = port(rightBox(to), "left");
                tipX.set(start.x);
                tipY.set(start.y);
                landTail(i, to, false);
              }
            } else held.set(held() === i ? null : i);
            return;
          }
          const from = held();
          if (from === null) {
            heldRight.set(heldRight() === i ? null : i);
            return;
          }
          held.set(null);
          if (links()[from] === i) connect(from, null);
          else land(from, i);
          nodes[from]?.focus();
        }
        const linkedTo = (i: number) => links().findIndex((n) => n === i);
        function node(side: "left" | "right", i: number) {
          const label = side === "left" ? spec.left[i] : spec.right[i];
          const box = () => (side === "left" ? leftBox(i) : rightBox(i));
          const owner = () => (side === "left" ? i : linkedTo(i));
          const joined = () => (side === "left" ? links()[i] !== null : linkedTo(i) >= 0);
          const active = () => 
            side === "left"
              ? held() === i || live() === i || aimLeft() === i
              : heldRight() === i || liveRight() === i || aim() === i;
          // The row is judged once, at the end the reader draws from.
          const graded = () => checked() && side === "left";
          const edge = () => {
            const line = (width: number, name: "action" | "success" | "error") =>
              depth("rest") + ", inset 0 0 0 " + width + "px " + ink(name);
            if (graded()) return line(t.optical.step, ok(i) ? "success" : "error");
            return active() ? line(t.component.focus.width, "action") : depth("rest");
          };
          const partner = () =>
            side === "left"
              ? links()[i] === null
                ? "未连接"
                : "连到" + spec.right[links()[i]!]
              : joined()
                ? "已与" + spec.left[linkedTo(i)] + "相连"
                : "未连接";
          return (
            <View
              class="absolute"
              testID={spec.id + "-" + side + "-" + i + "-place"}
              {...(side === "left" ? pans : rightPans)[i].panHandlers}
              style={{ left: box().x, top: box().y, width: box().w, height: box().h }}
            >
              <Button
                ref={(ref) => {
                  if (side === "left") nodes[i] = ref;
                }}
                testID={spec.id + "-" + side + "-" + i}
                accessibilityLabel={
                  label + "，" + partner() + (checked() && side === "left" ? (ok(i) ? "，正确" : "，不对") : "")
                }
                selected={side === "left" ? held() === i : heldRight() === i}
                disabled={checked()}
                onPress={() => press(side, i)}
                class="flex-row items-center w-full h-full"
                style={{
                  gap: t.space[4],
                  paddingHorizontal: t.space[12],
                  borderRadius: t.radius.control,
                  borderCurve: "continuous",
                  backgroundColor: graded() && ok(i) ? ink("correctSurface") : tint("tile"),
                  boxShadow: edge(),
                }}
                hoverStyle={checked() ? {} : { backgroundColor: over("tile", "hover") }}
                activeStyle={checked() ? {} : { backgroundColor: over("tile", "pressed") }}
                focusVisibleStyle={{ boxShadow: ring(edge()) }}
              >
                <Text style={{ ...tool.content, flexShrink: 1, flexGrow: 1, color: ink("title") }}>
                  {label}
                </Text>
                <If when={checked() && side === "left"}>
                  <View style={{ width: t.component.icon.size, height: t.component.icon.size }}>
                    <Mark id={spec.id + "-mark-" + i} chosen correct={ok(i)} delay={score() === spec.left.length ? wave(i, spec.left.length) : 0} />
                  </View>
                </If>
              </Button>
              <View
                accessible={false}
                class="absolute rounded-full"
                style={{
                  pointerEvents: "none",
                  width: t.space[12],
                  height: t.space[12],
                  top: box().h / 2 - t.space[12] / 2,
                  left: side === "left" ? box().w - t.space[12] / 2 : -t.space[12] / 2,
                  backgroundColor:
                    joined() || live() === i && side === "left" ? pigmentInk(pigments[owner()]) : tint("tile"),
                  borderWidth: t.optical.limit,
                  borderColor: joined() || (live() === i && side === "left") ? tint("tile") : ink("outline"),
                }}
              />
            </View>
          );
        }
        return (
          <View
            ref={(ref) => {
              board = ref;
            }}
            onTouchStart={locate}
            style={{ height: total() }}
          >
            {spec.heads.map((text, i) => (
              <Text
                class="absolute"
                style={{
                  ...t.type.caption,
                  color: ink("secondary"),
                  top: 0,
                  left: i ? width() - rightWidth() : 0,
                }}
              >
                {text}
              </Text>
            ))}
            {spec.left.map((_, i) => node("left", i))}
            {spec.right.map((_, i) => node("right", i))}
            <Canvas
              testID={spec.id + "-lines"}
              accessible={false}
              class="absolute inset-0"
              style={{ pointerEvents: "none" }}
              draw={(cx) => {
                cx.lineCap = "round";
                cx.lineJoin = "round";
                cx.lineWidth = t.optical.limit + t.optical.step / 2;
                const loose = liveRight();
                if (loose !== null) {
                  // No left item owns this line yet, so it has no colour yet.
                  const end = port(rightBox(loose), "left");
                  cx.strokeStyle = ink("outline");
                  cx.fillStyle = ink("outline");
                  cx.beginPath();
                  cx.moveTo(end.x - t.space[8], end.y);
                  const mid = tipX.add(end.x - t.space[8]).div(2);
                  cx.bezierCurveTo(mid, end.y, mid, tipY, tipX, tipY);
                  cx.stroke();
                  cx.beginPath();
                  cx.arc(tipX, tipY, t.space[4] + t.optical.step, 0, Math.PI * 2);
                  cx.fill();
                }
                spec.left.forEach((_, i) => {
                  const to = links()[i];
                  const moving = live() === i || newest() === i;
                  if (to === null && live() !== i) return;
                  const a = port(leftBox(i), "right");
                  const b = to === null ? a : port(rightBox(to), "left");
                  const tail = newestTail() === i;
                  const startX = tail ? tipX.add(t.space[8]) : a.x + t.space[8];
                  const startY = tail ? tipY : a.y;
                  // An arrow stops short of the port so its head stays legible.
                  const room = live() === i ? 0 : spec.directed ? t.space[12] : t.space[8];
                  const x = moving ? tipX.sub(room) : b.x - room;
                  const y = moving ? tipY : b.y;
                  cx.strokeStyle = pigmentInk(pigments[i]);
                  cx.beginPath();
                  cx.moveTo(startX, startY);
                  // Both handles share the midpoint, so a short line never folds back.
                  const mid = tail
                    ? tipX.add(t.space[8] + b.x - room).div(2)
                    : moving
                      ? tipX.add(startX).sub(room).div(2)
                      : (a.x + t.space[8] + b.x - room) / 2;
                  cx.bezierCurveTo(mid, startY, mid, y, x, y);
                  cx.stroke();
                  if (live() === i) {
                    cx.fillStyle = pigmentInk(pigments[i]);
                    cx.beginPath();
                    cx.arc(tipX, tipY, t.space[4] + t.optical.step, 0, Math.PI * 2);
                    cx.fill();
                    return;
                  }
                  if (!spec.directed) return;
                  const wing = t.space[4] + t.optical.step;
                  cx.beginPath();
                  cx.moveTo(moving ? tipX.sub(room + wing) : b.x - room - wing, moving ? tipY.sub(wing) : b.y - wing);
                  cx.lineTo(x, y);
                  cx.lineTo(moving ? tipX.sub(room + wing) : b.x - room - wing, moving ? tipY.add(wing) : b.y + wing);
                  cx.stroke();
                });
              }}
            />
          </View>
        );
      }}
    </Bench>
  );
}

const match: Spec = {
  id: "match",
  title: "配对",
  task: "地址和页表项里的这些信息，各自回答什么问题？",
  heads: ["信息", "问题"],
  left: ["页号", "页内偏移", "存在位", "脏位"],
  right: ["页在不在内存里？", "换出前要不要写回？", "查页表的哪一行？", "在页框里走多远？"],
  answer: [2, 3, 0, 1],
  done: "全对。地址管前两问，标志位管后两问。",
};
const connect: Spec = {
  id: "connect",
  title: "连线",
  task: "页 0 在页框 2，页 1 在页框 0，页 3 在页框 1，页 2 不在内存。画出映射。",
  heads: ["虚拟页", "页框"],
  directed: true,
  left: ["页 0", "页 1", "页 2", "页 3"],
  right: ["页框 0", "页框 1", "页框 2"],
  answer: [2, 0, null, 1],
  done: "全对。页 2 没有箭头，访问它就会缺页。",
};
export const Match = () => <Linker spec={match} />;
export const Connect = () => <Linker spec={connect} />;
