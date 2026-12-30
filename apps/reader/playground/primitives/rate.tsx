import { signal } from "nsh";
import { Scale } from "../../src/ui/design/scale";
import { Bench, useTask } from "../../src/primitives/kit";

const levels = [
  ["还讲不清", "先对照两条队列，只看第一次不同的那一步。"],
  ["能讲，要看图", "下次先合上图讲一遍，再打开核对。"],
  ["能讲，还能举例", "过几天换一个访问序列，再讲一次。"],
] as const;

// None of the three is a wrong answer.
export function Rate() {
  const { checked } = useTask();
  const value = signal(-1);
  return (
    <Bench
      id="rate"
      title="自评"
      task="FIFO 多了页框，缺页反而可能变多。你能给同学讲清原因吗？"
      status={
        checked() ? levels[value()][1] : value() < 0 ? "点一档，或按住拖过去" : "按现在的感觉选，没有对错"
      }
      ready={value() >= 0}
      checked={checked()}
      labels={["就这一档", "改一改"]}
      onCheck={() => checked.set(true)}
      onRetry={() => checked.set(false)}
    >
      {(width) => <Scale id="rate" label="现在的把握" levels={levels.map(([label]) => label)} width={width} value={value} locked={checked} />}
    </Bench>
  );
}
