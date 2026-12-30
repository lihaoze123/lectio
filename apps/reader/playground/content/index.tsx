// Six things that are only read, set in one real page instead of six specimens.
import { View, signal, type JSX } from "nsh";
import { Heading, Paragraph, Section } from "../../src/ui/design/type";
import { t } from "../../src/ui/design/theme";
import { Code } from "../../src/content/code";
import { Formula } from "../../src/content/formula";
import { Example, Figure, Pitfall } from "../../src/content/prose";
import { Table } from "../../src/content/table";
import light from "./lookup-light.svg";
import dark from "./lookup-dark.svg";

const load = [
  { id: "enter", text: "int load(int addr) {" },
  { id: "page", text: "  int page = addr / PAGE_SIZE;" },
  { id: "offset", text: "  int offset = addr % PAGE_SIZE;" },
  { id: "find", text: "  int frame = tlb_find(page);" },
  { id: "miss", text: "  if (frame < 0) {  // 快表里没有" },
  { id: "walk", text: "    frame = page_table[page];  // 读一次内存" },
  { id: "keep", text: "    tlb_add(page, frame);" },
  { id: "end", text: "  }" },
  { id: "read", text: "  return memory[frame * PAGE_SIZE + offset];  // 再读一次内存" },
  { id: "leave", text: "}" },
];

// What stands between two paragraphs keeps the same distance on both sides.
function Set(props: { children: JSX.Element }) {
  return <View style={{ paddingVertical: t.space[8] }}>{props.children}</View>;
}

export function Content() {
  const line = signal<string>();
  const point = (link: string) => {
    const id = link.slice(1);
    line.set(line() === id ? undefined : id);
  };
  return (
    <View testID="content">
      <View style={{ gap: t.gap.paragraph }}>
        <Heading title={["读一个数，", "要访问几次内存？"]} />
        <Paragraph
          prose
          markdown="页表也放在内存里。每读一个数，都要先读页表，再读数据，一次变成了两次。**快表**（TLB）把最近查到的页框号记在处理器里，查到了就能省掉第一次。"
        />
        <Set>
          <Code id="content-code" title="读一个地址，假设这一页已经在内存里" lines={load} pointed={line()} />
        </Set>
        <Paragraph
          prose
          id="content-refer"
          follow={point}
          markdown={"[第\u00a04\u00a0行](#find)先问快表。没有查到，才在[第\u00a06\u00a0行](#walk)去读页表，并在[第\u00a07\u00a0行](#keep)记下来，下次就不用再查。"}
        />
        <Set>
          <Figure
            id="content-figure"
            picture={{
              light,
              dark,
              width: 400,
              height: 168,
              alt: "虚拟地址先查快表。命中时直接读内存里的数据。没有命中时先读内存里的页表，再读数据。",
            }}
            caption="先查快表，没有命中才去查页表。"
          />
        </Set>
        <Paragraph prose markdown="所以，快表命中时只访问一次内存，**没有命中才要访问两次**。" />
        <Set>
        <Pitfall
          id="content-pitfall"
          markdown="快表没有命中，不等于缺页。这一页多半还在内存里，只是要多读一次页表。真的不在内存里，才是缺页，才要去读磁盘。"
        />
        </Set>
      </View>
      <View style={{ marginTop: t.pilot.gap.section }}>
        <Section title="平均要多久？">
          <Paragraph
            prose
            markdown="两种情况各占多少，由快表的命中率 $h$ 决定。把两种情况的时间按比例加起来，就是平均时间 $T$。"
          />
          <Set>
            <Formula
              id="content-formula"
              left="T"
              terms={[
                { id: "hit", tex: "= h\\,(t_{\\text{快表}} + t_{\\text{内存}})" },
                { id: "miss", tex: "+\\;(1 - h)\\,(t_{\\text{快表}} + 2t_{\\text{内存}})" },
              ]}
            />
          </Set>
          <Paragraph prose markdown="前一项是命中，后一项是没有命中。两个 $t$ 分别是查一次快表、读一次内存的时间。" />
          <Set>
            <Example
              id="content-example"
              question="查一次快表 1 纳秒，读一次内存 100 纳秒，命中率 98%。平均读一个数要多久？"
              steps={[
                <Paragraph prose markdown="命中时查一次快表、读一次内存，要 1 + 100 = 101 纳秒。" />,
                <Paragraph prose markdown="没有命中时多读一次页表，要 1 + 2 × 100 = 201 纳秒。" />,
                <Paragraph prose markdown="按比例加起来，0.98 × 101 + 0.02 × 201 = 103 纳秒。" />,
              ]}
              result="平均 103 纳秒，只比直接读内存多 3%。"
            />
          </Set>
        </Section>
      </View>
      <View style={{ marginTop: t.pilot.gap.section }}>
        <Section title="把页变大，会怎样？">
          <Paragraph
            prose
            markdown="快表能记的页数有限。页越大，同样多的记录管到的内存就越多，代价是最后一页用不满时浪费也更多。下面按 x86-64 和 64 条快表记录来算。"
          />
          <Table
            id="content-compare"
            label="三种页大小的比较"
            use="compare"
            columns={[
              { id: "size", name: "页大小" },
              { id: "offset", name: "偏移位数", number: true },
              { id: "levels", name: "查几级页表", number: true },
              { id: "reach", name: "快表管到", number: true },
              { id: "waste", name: "平均浪费", number: true },
            ]}
            rows={[
              { id: "small", cells: ["4 KB", "12", "4", "256 KB", "2 KB"] },
              { id: "large", cells: ["2 MB", "21", "3", "128 MB", "1 MB"] },
              { id: "huge", cells: ["1 GB", "30", "2", "64 GB", "512 MB"] },
            ]}
          />
        </Section>
      </View>
      <View style={{ marginTop: t.pilot.gap.section }}>
        <Section title="页表里还记了什么？">
          <Paragraph prose markdown="除了页框号，每一项还有几个标志位，置换和保护都靠它们。" />
          <Table
            id="content-lookup"
            label="页表项的标志位"
            use="lookup"
            columns={[
              { id: "name", name: "标志位" },
              { id: "means", name: "记录什么" },
              { id: "writer", name: "谁来改" },
              { id: "zero", name: "为 0 时" },
            ]}
            rows={[
              { id: "present", cells: ["有效位", "页在内存里", "操作系统", "一访问就缺页"] },
              { id: "used", cells: ["访问位", "最近用过", "硬件置 1，系统清 0", "可以优先换出"] },
              { id: "dirty", cells: ["修改位", "装入后被写过", "硬件置 1，系统清 0", "换出时不用写回磁盘"] },
              { id: "write", cells: ["写权限位", "允许写入", "操作系统", "一写入就报错"] },
            ]}
          />
        </Section>
      </View>
    </View>
  );
}
