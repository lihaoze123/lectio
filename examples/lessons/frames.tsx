import { Box, Drawing, Part, Text } from "lectio";

// 按先进先出重放一遍，记下每次访问之后的样子。队列左边最早装入。
export function replay(visits: number[], size: number) {
  let queue: number[] = [];
  let faults = 0;
  return visits.map((page) => {
    const hit = queue.includes(page);
    const out = !hit && queue.length === size ? queue[0] : undefined;
    if (!hit) {
      queue = [...queue.filter((p) => p !== out), page];
      faults += 1;
    }
    return { page, hit, out, queue, faults };
  });
}

// 同一串访问，用 1 到 5 个页框各缺页几次。
export const faults = (visits: number[]) =>
  [1, 2, 3, 4, 5].map((n) => ({ 页框数: n, 缺页次数: replay(visits, n).at(-1)!.faults }));
// 加到几个页框时，缺页反而变多。
export const worse = (visits: number[]) =>
  faults(visits).find((now, i, all) => i && now.缺页次数 > all[i - 1].缺页次数)?.页框数;

const tile = 48;
const step = tile + 4;

// 一排页框，从左到右是先后，最左边的先走。页换了位置就移过去。
export function Line({ pages, size }: { pages: number[]; size: number }) {
  return (
    <Box width={size * step - 4} height={tile} label={pages.length ? `从最左边开始，依次是第 ${pages.join("、")} 页` : "都空着"}>
      {Array.from({ length: size }, (_, i) => (
        <Box key={"frame" + i} left={i * step} top={0} width={tile} height={tile} tone="muted" round="control" />
      ))}
      {pages.map((page, i) => (
        <Box key={page + "-" + pages.slice(0, i).filter((p) => p === page).length} left={i * step} top={0} width={tile} height={tile} tone="tile" round="control" align="center" justify="center">
          <Text size="title">{page}</Text>
        </Box>
      ))}
    </Box>
  );
}

export function Queue({ queue, size, faults }: { queue: number[]; size: number; faults: number }) {
  return (
    <Box gap={8}>
      <Text>{size} 个页框，缺页 {faults} 次</Text>
      <Line pages={queue} size={size} />
    </Box>
  );
}

// 几个页框里放着的页，用来作答。
export function Pages({ pages }: { pages: number[] }) {
  return (
    <Box direction="row" gap={4}>
      {pages.map((page) => (
        <Part key={page} id={page} name={`第 ${page} 页`} width={tile} height={tile}>
          <Text size="title">{page}</Text>
        </Part>
      ))}
    </Box>
  );
}

export function Full() {
  return (
    <Drawing id="full" alt="三个页框里放着第 1、2、3 页，第 4 页等在外面，没有空位">
      <svg viewBox="0 0 320 88">
        <defs>
          <marker id="tip" viewBox="0 0 8 8" refX="8" refY="4" orient="auto"><path d="M0 0L8 4L0 8" /></marker>
        </defs>
        <rect x={2} y={8} width={48} height={48} rx={8} strokeDasharray="5 4" />
        <text x={26} y={32} textAnchor="middle" dominantBaseline="central">4</text>
        <text x={26} y={78} textAnchor="middle" fontSize={13}>要装入</text>
        <line x1={62} y1={32} x2={134} y2={32} markerEnd="url(#tip)" />
        {[1, 2, 3].map((page, i) => (
          <g key={page}>
            <rect x={150 + i * 56} y={8} width={48} height={48} rx={8} />
            <text x={174 + i * 56} y={32} textAnchor="middle" dominantBaseline="central">{page}</text>
          </g>
        ))}
        <text x={230} y={78} textAnchor="middle" fontSize={13}>页框都占着</text>
      </svg>
    </Drawing>
  );
}
