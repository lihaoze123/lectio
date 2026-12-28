import { Text, View, signal } from "nsh";
import { wave } from "../../src/ui/design/motion";
import { ink, t } from "../../src/ui/design/theme";
import { Bench, Piece, scaled, useTask, type Box } from "./kit";

const steps = [
  "查页表，发现存在位为 0",
  "腾出一个空闲页框",
  "把这一页从磁盘读进页框",
  "更新页表，重新执行原指令",
];
const initial = [2, 0, 3, 1];

export function Order() {
  const { checked } = useTask();
  const order = signal(initial);
  const held = signal<number | null>(null);
  let before = initial;
  const dirty = () => order().some((id, i) => id !== initial[i]);
  const right = () => order().filter((id, i) => id === i).length;

  function move(id: number, to: number) {
    const from = order().indexOf(id);
    const target = Math.max(0, Math.min(steps.length - 1, to));
    if (from === target) return;
    const next = order().filter((n) => n !== id);
    next.splice(target, 0, id);
    order.set(next);
  }
  function press(id: number) {
    const picked = held();
    if (picked === null) {
      before = order();
      held.set(id);
    } else {
      if (picked !== id) move(picked, order().indexOf(id));
      held.set(null);
    }
  }
  const status = () => {
    if (checked()) {
      if (right() === steps.length) return "顺序全对。";
      return "有 " + right() + " 步在对的位置。";
    }
    return held() === null ? "拖动，或点一下拿起再点目标位置" : "点目标位置放下，也可用上下键移动";
  };
  return (
    <Bench
      id="order"
      title="排序"
      task="要访问的页不在内存里，从查页表开始，按什么顺序处理？"
      status={status()}
      ready={dirty()}
      checked={checked()}
      passed={right() === steps.length}
      dirty={dirty()}
      onClear={() => {
        held.set(null);
        order.set(initial);
      }}
      onCheck={() => {
        held.set(null);
        checked.set(true);
      }}
      onRetry={() => checked.set(false)}
    >
      {(width) => {
        const gutter = t.space[32];
        const height = () => scaled(width() < t.container.sequence / 2 ? 60 : 52);
        const pitch = () => height() + t.space[8];
        const box = (id: number): Box => ({
          x: gutter,
          y: order().indexOf(id) * pitch(),
          w: width() - gutter,
          h: height(),
        });
        const slot = (y: number) => Math.floor((y + t.space[4]) / pitch());
        return (
          <View style={{ height: steps.length * pitch() - t.space[8] }}>
            {steps.map((_, i) => (
              <View
                class="absolute justify-center"
                accessible={false}
                style={{ left: 0, top: i * pitch(), height: height(), width: gutter }}
              >
                <Text
                  style={{
                    ...t.type.figure,
                    color: ink("secondary"),
                    fontVariant: "tabular-nums",
                  }}
                >
                  {i + 1}
                </Text>
              </View>
            ))}
            {steps.map((label, id) => (
              <Piece
                id={"order-" + id}
                label={label}
                place={"第 " + (order().indexOf(id) + 1) + " 步"}
                box={() => box(id)}
                width={width}
                held={() => held() === id}
                locked={checked}
                verdict={() => (checked() ? (order()[id] === id ? "right" : "wrong") : undefined)}
                turn={() => (right() === steps.length ? wave(order().indexOf(id), steps.length) : 0)}
                grip
                keys={{
                  up: () => move(id, order().indexOf(id) - 1),
                  down: () => move(id, order().indexOf(id) + 1),
                  escape: () => {
                    order.set(before);
                    held.set(null);
                  },
                }}
                onPress={() => press(id)}
                onLift={() => {
                  before = order();
                  held.set(null);
                }}
                onDrag={(_, y) => move(id, slot(y))}
                onDrop={(_, __, finished) => {
                  if (!finished) order.set(before);
                }}
              />
            ))}
          </View>
        );
      }}
    </Bench>
  );
}
