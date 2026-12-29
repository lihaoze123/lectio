import { Drawing } from "lectio";

const [left, wide] = [20, 320];
const most = 10100;
const long = (time: number) => (time / most) * wide;

// 每 1000 次访问缺页 faults 次时，平均一次用多久。前一段是读内存，后一段是等磁盘。
export function Wait({ faults }: { faults: number }) {
  const disk = 10000 * faults;
  const all = Math.round((100 + disk) / 10) * 10;
  return (
    <Drawing id="wait" alt={`每 1000 次访问缺页 ${faults.toFixed(2)} 次，平均一次 ${all} 纳秒`}>
      <svg viewBox="0 0 360 128">
        <text x={left} y={20} fontSize={13}>每 1000 次访问缺页 {faults.toFixed(2)} 次</text>
        <text x={left + wide} y={20} textAnchor="end" fontWeight={500}>{all} 纳秒</text>
        <rect x={left} y={40} width={wide} height={40} rx={6} strokeDasharray="5 4" />
        <rect id="disk" x={left} y={40} width={long(100 + disk)} height={40}><title>等磁盘</title></rect>
        <rect x={left} y={40} width={long(100)} height={40} fill="black" />
        <text x={left} y={104} fontSize={13}>读内存 100</text>
        <text x={left + wide} y={104} textAnchor="end" fontSize={13}>等磁盘 {all - 100}</text>
      </svg>
    </Drawing>
  );
}
