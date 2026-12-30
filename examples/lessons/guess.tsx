import { Box, Button, Drawing, Slider, Text, useState } from "lectio";

// 要猜的数依次是这几个。讲义里没有随机数，也不需要。
const secrets = [11, 22, 5];
export const most = 31;
const rows = 5;
const middle = (most + 1) / 2;

// 画的尺寸。一个数占 8，左右各留半个圆。
const [step, high, edge] = [8, 32, 12];
const x = (n: number) => edge + (n - 1) * step;

/** 每猜一次以前，还可能是哪些数。 */
function ranges(secret: number, tried: readonly number[]) {
  let [from, to] = [1, most];
  const all = [[from, to]];
  for (const n of tried) {
    if (n < secret) from = Math.max(from, n + 1);
    else if (n > secret) to = Math.min(to, n - 1);
    else from = to = n;
    all.push([from, to]);
  }
  return all;
}

/** 一行是一次机会：粗的一段是还可能的数，圆里是猜的数。越往下越短。 */
export function Funnel({ secret, tried }: { secret: number; tried: readonly number[] }) {
  // 猜得多了，只留最后几行。
  const skip = Math.max(0, tried.length + (tried[tried.length - 1] === secret ? 0 : 1) - rows);
  const left = ranges(secret, tried).slice(skip, skip + rows);
  const shown = tried.slice(skip);
  const [from, to] = left[left.length - 1];
  return (
    <Drawing alt={tried.length ? `依次猜了 ${tried.join("、")}，${tried[tried.length - 1] === secret ? "猜中了" : `还剩 ${from} 到 ${to}`}` : `1 到 ${most} 都有可能`}>
      <svg viewBox={`0 0 ${x(most) + edge} ${rows * high}`}>
        {Array.from({ length: rows }, (_, i) => (
          <line key={`line${i}`} x1={x(1)} x2={x(most)} y1={i * high + high / 2} y2={i * high + high / 2} strokeWidth="1" />
        ))}
        {left.map(([a, b], i) => {
          const y = i * high + high / 2;
          const n = shown[i];
          // 猜中以后不再有下一行。
          if (n === undefined && shown[i - 1] === secret) return null;
          return (
            <g key={i + skip}>
              <rect x={x(a) - 4} y={y - 3} width={(b - a) * step + 8} height="6" rx="3" fill="currentColor" />
              {n !== undefined && (
                <g id={`g${n}`}>
                  <title>{`猜 ${n}`}</title>
                  <circle cx={x(n)} cy={y} r="12" fill={n === secret ? "currentColor" : undefined} />
                  <text x={x(n)} y={y} textAnchor="middle" dominantBaseline="central" fontSize="13">{n}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </Drawing>
  );
}

export function Guess() {
  const [round, setRound] = useState(0);
  const [tried, setTried] = useState<number[]>([]);
  const [at, setAt] = useState(middle);
  const secret = secrets[round % secrets.length];
  const last = tried[tried.length - 1];
  const found = last === secret;
  const says = found ? `猜中了，用了 ${tried.length} 次` : last === undefined ? `1 到 ${most}` : `${last} ${last > secret ? "大了" : "小了"}`;
  const press = () => {
    if (!found) return setTried([...tried, at]);
    setRound(round + 1);
    setTried([]);
    setAt(middle);
  };
  return (
    <Box gap={16} width={256} center>
      <Funnel secret={secret} tried={tried} />
      <Slider label="你猜" min={1} max={most} value={at} text={String(at)} onChange={setAt} />
      <Box direction="row" align="center" justify="between" gap={8}>
        <Text live>{says}</Text>
        <Button primary onPress={press}>{found ? "再来一次" : `猜 ${at}`}</Button>
      </Box>
    </Box>
  );
}
