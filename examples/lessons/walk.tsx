import { Box, Handout, Part, Screen, Text } from "lectio";

// 三个页框，依次读这 8 次。moves 是读者每一步点了哪里：一页，或一个空页框。
export const visits = [2, 5, 3, 2, 6, 5, 2, 5];
const empty = (at: number) => "空" + at;

// 走过这几步之后，三个页框里各放着什么。点了哪一框，要读的页就在哪一框。
function after(moves: string[]) {
  const frames: (number | undefined)[] = [undefined, undefined, undefined];
  moves.forEach((move, i) => {
    const at = frames.findIndex((page, k) => move === String(page ?? empty(k)));
    const old = frames.indexOf(visits[i]);
    if (old >= 0) frames[old] = undefined;
    frames[at] = visits[i];
  });
  return frames;
}

// 下一步该点哪里：已经在内存里就点它，有空页框就点空的，都满了就点 since 最早的那一页。
function next(moves: string[], since: (page: number) => number) {
  const page = visits[moves.length];
  if (page === undefined) return undefined;
  const frames = after(moves);
  if (frames.includes(page)) return page;
  const free = frames.flatMap((page, at) => (page ? [] : [empty(at)]));
  return free.length ? free : (frames as number[]).reduce((a, b) => (since(b) < since(a) ? b : a));
}
// FIFO 看哪一次装入，LRU 看上一次什么时候用到。
export const fifo = (moves: string[]) => next(moves, (page) => moves.findLastIndex((move, i) => visits[i] === page && move !== String(page)));
export const lru = (moves: string[]) => next(moves, (page) => visits.slice(0, moves.length).lastIndexOf(page));

export function Frames({ moves }: { moves: string[] }) {
  return (
    <>
      <Screen>
        <Box gap={16}>
          <Box gap={4}>
            <Text size="small">依次读</Text>
            <Box direction="row" wrap gap={4}>
              {visits.map((page, i) => (
                <Box key={i} width={28} height={32} tone={i === moves.length ? "selected" : i < moves.length ? "plain" : "muted"} round="small" align="center" justify="center">
                  <Text tone={i < moves.length ? "muted" : undefined}>{page}</Text>
                </Box>
              ))}
            </Box>
          </Box>
          <Box gap={4}>
            <Text size="small">页框</Text>
            <Box direction="row" gap={8}>
              {after(moves).map((page, at) => (
                <Part key={at} id={page ?? empty(at)} name={page ? `第 ${page} 页` : "空页框"} width={56} height={56}>
                  <Text size="title">{page ?? ""}</Text>
                </Part>
              ))}
            </Box>
          </Box>
        </Box>
      </Screen>
      <Handout>
        <Table moves={moves} />
      </Handout>
    </>
  );
}

// 纸上每读一次填一列，三格是三个页框。
function Table({ moves }: { moves: string[] }) {
  return (
    <Box direction="row" gap={6}>
      {visits.map((page, i) => (
        <Box key={i} gap={4} width={36} align="center">
          <Text>{page}</Text>
          {after(moves.slice(0, i + 1)).map((held, at) => (
            <Box key={at} width={36} height={32} tone="tile" round="small" align="center" justify="center">
              <Text>{i < moves.length ? (held ?? "") : ""}</Text>
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
}
