import { Box, Part, Text } from "lectio";

// 页框排成一圈，指针指着其中一页。走过的页，记号已经抹掉。
export function Clock({ pages, used, hand = 0 }: { pages: number[]; used: number[]; hand?: number }) {
  const tile = 56;
  const ring = 96;
  const side = 2 * ring + tile;
  const angle = (i: number) => (360 / pages.length) * i;

  return (
    <Box width={side} height={side} center>
      <Box left={0} top={0} width={side} height={side} rotate={angle(hand)} label={`指针指着第 ${pages[hand]} 页`}>
        <Box left={side / 2 - 2} top={tile + 8} width={4} height={ring - tile / 2 - 8} tone="action" round="full" />
      </Box>
      <Box left={side / 2 - 8} top={side / 2 - 8} width={16} height={16} tone="action" round="full" />
      {pages.map((page, i) => {
        const fresh = used.includes(page) && i >= hand;
        const a = (angle(i) * Math.PI) / 180;
        return (
          <Box key={page} left={ring + ring * Math.sin(a)} top={ring - ring * Math.cos(a)}>
            <Part id={page} name={`第 ${page} 页`} note={fresh ? "最近用过" : "没用过"} width={tile} height={tile}>
              <Text size="title">{page}</Text>
              <Text size="small">{fresh ? "用过" : "没用"}</Text>
            </Part>
          </Box>
        );
      })}
    </Box>
  );
}
