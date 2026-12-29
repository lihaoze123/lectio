import { Blocks, Box, Handout, Part, Screen, Text } from "lectio";

// 三个页框，依次读这 8 次。每读一次选一个动作，队伍照着变。
export const visits = [2, 5, 3, 2, 6, 5, 2, 5];
const size = 3;
const actions = [
  [
    { id: "stay", when: "命中", then: "队伍不动" },
    { id: "last", when: "命中", then: "移到最后" },
  ],
  [
    { id: "free", when: "缺页", then: "放进空位" },
    { id: "swap", when: "缺页", then: "最左边的走" },
  ],
];

// 做完这几个动作，队伍里是谁，最左边的先走。选错了也照着做，做不到的就不动。
function after(moves: string[]) {
  let queue: number[] = [];
  moves.forEach((move, i) => {
    const page = visits[i];
    if (move === "last" && queue.includes(page)) queue = [...queue.filter((p) => p !== page), page];
    if (move === "free" && queue.length < size) queue = [...queue, page];
    if (move === "swap") queue = [...queue.slice(1), page];
  });
  return queue;
}

// 两种算法只差在命中的时候。
const rule = (hit: string) => (moves: string[]) => {
  if (moves.length === visits.length) return undefined;
  const queue = after(moves);
  if (queue.includes(visits[moves.length])) return hit;
  return queue.length < size ? "free" : "swap";
};
export const fifo = (moves: string[]) => rule("stay")(moves);
export const lru = (moves: string[]) => rule("last")(moves);

export function Queueing({ moves }: { moves: string[] }) {
  return (
    <>
      <Screen>
        <Box gap={16}>
          <Box gap={4} align="center">
            <Text size="small">依次读</Text>
            <Box direction="row" wrap gap={4}>
              {visits.map((page, i) => (
                <Box key={i} width={28} height={32} tone={i === moves.length ? "selected" : i < moves.length ? "plain" : "muted"} round="small" align="center" justify="center">
                  <Text tone={i < moves.length ? "muted" : undefined}>{page}</Text>
                </Box>
              ))}
            </Box>
          </Box>
          <Box gap={4} align="center">
            <Text size="small">内存里的页，最左边的先走</Text>
            <Blocks id="queue" slots={size} items={after(moves)} about={[visits[moves.length - 1] ?? ""]} name={(page) => `第 ${page} 页`} />
          </Box>
          <Box gap={8}>
            {actions.map((row, i) => (
              <Box key={i} direction="row" gap={8}>
                {row.map(({ id, when, then }) => (
                  <Box key={id} grow>
                    <Part id={id} name={`${when}，${then}`} height={56}>
                      <Text size="small">{when}</Text>
                      <Text>{then}</Text>
                    </Part>
                  </Box>
                ))}
              </Box>
            ))}
          </Box>
        </Box>
      </Screen>
      <Handout>
        <Table moves={moves} />
      </Handout>
    </>
  );
}

// 纸上每读一次填一列，从上到下是队伍，最上面的先走。
function Table({ moves }: { moves: string[] }) {
  return (
    <Box gap={8}>
      <Text size="small">每读一次，在下面写出内存里的页，最上面的先走</Text>
      <Box direction="row" gap={6}>
        {visits.map((page, i) => (
          <Box key={i} gap={4} width={36} align="center">
            <Text>{page}</Text>
            {Array.from({ length: size }, (_, at) => (
              <Box key={at} width={36} height={32} tone="tile" round="small" align="center" justify="center">
                <Text>{i < moves.length ? (after(moves.slice(0, i + 1))[at] ?? "") : ""}</Text>
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
