import { Box, Text } from "lectio";

// 从第 at 次访问往回数 size 次，出现过的不同的页，从小到大。
export function recent(visits: number[], at: number, size: number) {
  return [...new Set(visits.slice(Math.max(0, at - size), at))].sort((a, b) => a - b);
}

const tile = 48;
const step = tile + 4;

// 这一刻的工作集。高度不变，页进出时下面的内容不跳。
export function Working({ pages }: { pages: number[] }) {
  return (
    <Box gap={8}>
      <Text>工作集，{pages.length} 页</Text>
      <Box width={5 * step - 4} height={tile} label={`工作集里是第 ${pages.join("、")} 页`}>
        {pages.map((page, i) => (
          <Box key={page} left={i * step} top={0} width={tile} height={tile} tone="tile" round="control" align="center" justify="center">
            <Text size="title">{page}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
