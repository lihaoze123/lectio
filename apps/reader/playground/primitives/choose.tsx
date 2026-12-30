import { PanResponder, Text, View, createAnimatedValue, signal } from "nsh";
import { respond, settle } from "../../src/ui/design/motion";
import { Option, Options, type Verdict } from "../../src/ui/design/option";
import { compact, depth, ink, reduced, scaled, t, tint, tool } from "../../src/ui/design/theme";
import { Bench, useTask } from "../../src/primitives/kit";

const claim = "访问顺序不变时，给 FIFO 多加页框，缺页不会变多。";

export function Judge() {
  const { checked } = useTask();
  const value = signal(-1);
  const aim = signal(-1);
  const x = createAnimatedValue(0);
  const lifted = signal(false);
  const reach = t.space[48];
  const right = 1;
  let pushed = 0;
  const home = () => {
    lifted.set(false);
    aim.set(-1);
    if (reduced()) x.set(0);
    else void settle(x, 0, pushed);
  };
  // The sentence itself can be pushed to the side of its answer.
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !checked() && Math.abs(g.dx) > t.space[4] && Math.abs(g.dx) >= Math.abs(g.dy),
    onPanResponderGrant: () => {
      lifted.set(true);
      void x.stop();
    },
    onPanResponderMove: (_, g) => {
      pushed = g.dx;
      x.set(g.dx);
      aim.set(g.dx <= -reach ? 0 : g.dx >= reach ? 1 : -1);
    },
    onPanResponderRelease: () => {
      if (aim() >= 0) value.set(aim());
      home();
    },
    onPanResponderTerminate: home,
    onPanResponderTerminationRequest: () => false,
  });
  const verdict = (i: number): Verdict =>
    !checked() ? undefined : i === right ? "right" : value() === i ? "wrong" : undefined;
  return (
    <Bench
      id="judge"
      title="判断"
      task="这句话对吗？"
      status={
        checked()
          ? (value() === right ? "判断正确。" : "判断错了。") +
            "讲义里的访问序列就是反例，3 个页框缺页 9 次，4 个缺页 10 次。"
          : value() < 0
            ? "点一个答案，或把这句话拖向一边"
            : "检查前可以改"
      }
      ready={value() >= 0}
      checked={checked()}
      passed={value() === right}
      onCheck={() => checked.set(true)}
      onRetry={() => {
        checked.set(false);
        value.set(-1);
      }}
    >
      {() => (
        <View style={{ gap: t.space[12] }}>
          <View {...pan.panHandlers} testID="judge-claim" style={{ zIndex: 1, transform: [{ translateX: x }] }}>
            <View
              class="justify-center"
              style={{
                minHeight: scaled(96),
                paddingHorizontal: compact() ? t.space[16] : t.space[24],
                paddingVertical: t.space[16],
                cursor: checked() ? "default" : lifted() ? "grabbing" : "grab",
                borderRadius: t.radius.control,
                borderCurve: "continuous",
                backgroundColor: tint("tile"),
                boxShadow: depth(lifted() ? "lift" : "rest"),
                transitionProperty: "box-shadow",
                transitionDuration: respond(),
              }}
            >
              <Text style={{ ...tool.content, textAlign: "center", color: ink("title") }}>{claim}</Text>
            </View>
          </View>
          <Options across label={claim}>
            {["对", "不对"].map((label, i) => (
              <Option
                id={"judge-" + i}
                label={label}
                centered
                on={value() === i}
                aimed={aim() === i}
                locked={checked()}
                verdict={verdict(i)}
                note={checked() ? (i === right ? "正确答案" : value() === i ? "你的选择" : "") : ""}
                onChange={() => value.set(i)}
              />
            ))}
          </Options>
        </View>
      )}
    </Bench>
  );
}

const next = ["从磁盘读入这一页", "触发缺页异常", "挑一页换出", "把存在位改成 1"];

export function Single() {
  const { checked } = useTask();
  const value = signal(-1);
  const right = 1;
  const task = "处理器查到页表项，发现存在位是 0。它接着做什么？";
  return (
    <Bench
      id="single"
      title="单选"
      task={task}
      status={
        checked()
          ? value() === right
            ? "答对了。处理器只报告问题，后面交给内核。"
            : "这件事由内核来做。处理器先要把问题报告给它。"
          : value() < 0
            ? "选一项"
            : "检查前可以改"
      }
      ready={value() >= 0}
      checked={checked()}
      passed={value() === right}
      onCheck={() => checked.set(true)}
      onRetry={() => {
        checked.set(false);
        value.set(-1);
      }}
    >
      {() => (
        <Options label={task}>
          {next.map((label, i) => (
            <Option
              id={"single-" + i}
              label={label}
              on={value() === i}
              locked={checked()}
              verdict={!checked() ? undefined : i === right ? "right" : value() === i ? "wrong" : undefined}
              note={
                !checked() ? "" : i === right ? (value() === i ? "答对了" : "正确答案") : value() === i ? "你的选择" : ""
              }
              onChange={() => value.set(i)}
            />
          ))}
        </Options>
      )}
    </Bench>
  );
}

const fields = ["页框号", "页内偏移", "存在位", "虚拟页号", "脏位"];
const stored = [0, 2, 4];

export function Multiple() {
  const { checked } = useTask();
  const chosen = signal<number[]>([]);
  const passed = () => chosen().length === stored.length && stored.every((i) => chosen().includes(i));
  const status = () => {
    if (!checked()) return chosen().length ? "已选 " + chosen().length + " 项，再点一次取消" : "可以选多项";
    if (passed()) return "全对。偏移原样保留，虚拟页号用来找到这一项。";
    const missed = stored.filter((i) => !chosen().includes(i)).length;
    const extra = chosen().filter((i) => !stored.includes(i)).length;
    return [missed && "漏了 " + missed + " 项", extra && "多了 " + extra + " 项"].filter(Boolean).join("，") + "。";
  };
  return (
    <Bench
      id="multiple"
      title="多选"
      task="单级页表的一个页表项里，通常存着哪些信息？"
      status={status()}
      ready={chosen().length > 0}
      checked={checked()}
      passed={passed()}
      dirty={chosen().length > 0}
      onClear={() => chosen.set([])}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {() => (
        <View style={{ gap: t.space[8] }}>
          {fields.map((label, i) => {
            const on = () => chosen().includes(i);
            const right = stored.includes(i);
            return (
              <Option
                id={"multiple-" + i}
                label={label}
                many
                on={on()}
                locked={checked()}
                verdict={!checked() ? undefined : right ? "right" : on() ? "wrong" : undefined}
                note={!checked() ? "" : right ? (on() ? "选对了" : "漏选") : on() ? "多选" : ""}
                onChange={(yes) =>
                  chosen.set(yes ? [...chosen().filter((n) => n !== i), i] : chosen().filter((n) => n !== i))
                }
              />
            );
          })}
        </View>
      )}
    </Bench>
  );
}
