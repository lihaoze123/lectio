import { Box, Part, Text } from "lectio";

// 一行读过或要读的页，只看不动。
function Visits({ name, pages }: { name: string; pages: number[] }) {
  return (
    <Box gap={4} label={`${name}：${pages.join("、")}`}>
      <Text size="small">{name}</Text>
      <Box direction="row" wrap gap={4}>
        {pages.map((page, i) => (
          <Box key={i} width={32} height={32} tone="muted" round="small" align="center" justify="center">
            <Text>{page}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

// 练习用：内存里的页，和它之前、之后的访问。点一页来作答。
export function Memory({ name = "内存里的页", pages, before, next }: { name?: string; pages: number[]; before?: number[]; next?: number[] }) {
  return (
    <Box gap={16}>
      {before && <Visits name="到现在读过的，从左到右" pages={before} />}
      <Box gap={4}>
        <Text size="small">{name}</Text>
        <Box direction="row" gap={4}>
          {pages.map((page) => (
            <Part key={page} id={page} name={`第 ${page} 页`} width={48} height={48}>
              <Text size="title">{page}</Text>
            </Part>
          ))}
        </Box>
      </Box>
      {next && <Visits name="接下来要读的，从左到右" pages={next} />}
    </Box>
  );
}
