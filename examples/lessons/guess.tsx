import { Box, Button, Part, Text, signal, useState } from "lectio";

// 要猜的数依次是这几个。讲义里没有随机数，也不需要。
const secrets = [11, 6, 13];
const most = 15;
const across = 5;

/** 猜过这些以后，还可能是哪些数。 */
export function left(secret: number, tried: readonly number[]) {
  let [from, to] = [1, most];
  for (const n of tried) {
    if (n < secret) from = Math.max(from, n + 1);
    else if (n > secret) to = Math.min(to, n - 1);
    else from = to = n;
  }
  return { from, to, count: to - from + 1 };
}

/** 一个数一块。排除了的落下去，离刚猜的那块越远落得越晚。 */
export function Numbers({ secret, tried, onGuess }: { secret: number; tried: readonly number[]; onGuess?: (n: number) => void }) {
  const { from, to } = left(secret, tried);
  const last = tried[tried.length - 1];
  const found = last === secret;
  const stand = (n: number) => (found && n === secret ? "right" : tried.includes(n) ? "tried" : n < from || n > to ? "gone" : "up");
  const notes = { right: "猜中了", tried: "猜过", gone: "已经排除", up: undefined };
  const rows = Array.from({ length: most / across }, (_, r) => Array.from({ length: across }, (_, i) => r * across + i + 1));
  return (
    <Box gap={4} center>
      {rows.map((row) => (
        <Box key={row[0]} direction="row" gap={4}>
          {row.map((n) => (
            <Part
              key={n}
              id={n}
              name={String(n)}
              note={notes[stand(n)]}
              width={48}
              block={stand(n)}
              turn={last === undefined ? 0 : Math.abs(n - last)}
              onPress={onGuess && stand(n) === "up" ? () => onGuess(n) : undefined}
            >
              <Text size="title">{n}</Text>
            </Part>
          ))}
        </Box>
      ))}
    </Box>
  );
}

/** 读者猜过的数。打印版也用它摆好一幅图。 */
export const guessed = signal<number[]>([]);

export function Guess() {
  const [round, setRound] = useState(0);
  const tried = guessed.value;
  const secret = secrets[round % secrets.length];
  const last = tried[tried.length - 1];
  const found = last === secret;
  const { count } = left(secret, tried);
  const says = found ? `猜中了，用了 ${tried.length} 次` : last === undefined ? "点一个数，猜它" : `${last} ${last > secret ? "大了" : "小了"}，还剩 ${count} 个`;
  return (
    <Box gap={16} width={256} center>
      <Numbers secret={secret} tried={tried} onGuess={found ? undefined : (n) => { guessed.value = [...tried, n]; }} />
      <Box direction="row" align="center" justify="between" gap={8} height={48}>
        <Text live>{says}</Text>
        {found && (
          <Button primary onPress={() => { setRound(round + 1); guessed.value = []; }}>再来一次</Button>
        )}
      </Box>
    </Box>
  );
}
