---
name: lectio-lesson
description: 用标准 MDX 写一节带教具、插图、公式和练习的 Lectio 讲义（.mdx），写完用编译器核对。这套写法还在试用，会有不兼容的改动。改正式教材（examples/courses，lectio 命令）请用 lectio-authoring。
---

# 写一节讲义

一节讲义是一个 `.mdx` 文件：正文用标准 Markdown，组件从 `lectio` 引入，需要会动的地方写普通的 JavaScript。排版、颜色、留白、判分和打印都由应用负责，不用写。

照着写之前，先读一篇写完的：[分页](../../examples/lessons/paging.mdx)以正文、图和公式为主，[页面置换](../../examples/lessons/replacement.mdx)多了分步演示和共用的变量。

## 先想清楚怎么讲

1. **正文是主线。**　把教具和题目全部遮住，剩下的文字也要读得通。
2. **全节用同一个例子。**　先定好一组数字或一串数据，从头用到尾，最后可以用一张表收住。
3. **能不做交互就不做。**　一段话、一张图或一张表说得清，就用它。要让读者亲眼看到一步步怎么变，才做分步演示。要让读者自己调一个量才明白，才做能调的教具。
4. **题目只问最容易弄混的地方。**　一节两三道，放在刚讲完的那一段后面。每个常见的错都写一句 `<Feedback>`，说它错在哪，不要只说“不对”。
5. **先说事，再给名字。**　术语第一次出现时加粗，后面一直用同一个词。
6. 事实和数字要有出处，写成脚注。没有把握的不写。

标题写成读者会问的问题或一句结论，例如“多给一个页框，反而更糟”。全文只有一个 `#`，小节用 `##`。

## 按要做的事选

| 要做的事 | 用什么 | 不要这样用 |
| --- | --- | --- |
| 讲一件事 | 段落、列表、加粗 | 每句话都加粗 |
| 列几项数据来比较 | Markdown 表格 | 拿表格排版 |
| 写算式 | `$…$`、`$$…$$` | 把公式截成图 |
| 说明话从哪来 | 脚注 `[^名字]` | 正文里放外部链接 |
| 看趋势、比大小 | `<Chart>` | 只有两三个数，直接写进句子。要查准确的数，用表格 |
| 画结构、位置、形状 | `<Drawing>` | 画只有几个格子连几条线的流程，那用 `<Diagram>` |
| 给人看画不出来的东西，如软件界面、实物、扫描件 | 图片 `![说明](文件.png)` | 示意图、数据图和文字，那些用上面几种 |
| 画先后和分支 | `<Diagram>` | 画坐标、比例有意义的图 |
| 放一段代码 | 代码块，要点亮某一行时套 `<Code>` | |
| 放一串按顺序排的数 | `<Sequence>` | |
| 几样东西进进出出、换位置，如队列、栈、缓存 | `<Blocks>` | 不会动的数据，用 `<Sequence>` 或表格 |
| 提醒一个常见的错 | `<Pitfall>`，一节至多一两处 | 当成“小贴士”，放补充知识 |
| 把一道题算给读者看 | `<Example>` | 让读者自己做，那是题目 |
| 看着它一步步变 | `<Board>` 加 `<Steps>` | 一张图就能看出来的过程 |
| 比几种情况 | `<Board>` 加 `<Choose>` | 情况可以并排写进一张表时 |
| 调一个量看结果 | `<Board>` 加 `<Slider>`、`<Button>` | 只是为了让页面能动 |
| 问一句 | `<Pick>`、`<Mark>`、`<Fill>`、`<Reveal>`、`<Write>` | 问正文里刚写过的原话 |
| 让读者自己把一段过程走完 | `<Walk>` | 只有一两步，或者每一步都不用想时 |
| 排先后、归类、配对、拼算式 | `<Order>`、`<Sort>`、`<Match>`、`<Connect>`、`<Assemble>` | 点一下就能答的，用 `<Pick>` |

## 正文

公式写在行内用 `$…$`，单独一行用 `$$…$$`。行内公式里只能写数学符号，中文写在外面。标题和题目的文字里不写公式，简单的直接写成 2 × 4096 + 13。

脚注按出现的先后编号，读者点一下数字就看到内容。要注明的话写完就跟脚注，再写句号。一条脚注写一段，里面的链接要用 http 或 https。同一份资料引用了不同的几节，就各写一条，注明是哪一节。几处都出自同一节，就用同一个名字，只写一条。

````mdx
# 8205 在哪一页？

每页 4096 字节，其中 $4096 = 2^{12}$[^paging]。拿地址去除：

$$
8205 = 2 \times 4096 + 13
$$

商是**页号**，余数是**页内偏移**。

| 地址 | 页号 | 页内偏移 |
| --: | --: | --: |
| 8205 | 2 | 13 |

[^paging]: [《Operating Systems: Three Easy Pieces》第 18 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf)，18.1 节。
````

## 知识点

地图、练习和复习都按知识点来。讲一件新东西的小节，在标题下面紧接着写一行 `<Point>`：

````mdx
import { Point } from "lectio";

## 谁先来，谁先走

<Point id="fifo" title="先进先出 FIFO" goal="学会按装入的先后换出" aliases="FIFO算法 队列" />
````

- `id` 是读者的进度认的名字，整本书里不能重复。**定了就不要改**，标题可以随便改。换成讲另一件事，就换一个新 `id`。
- `title` 是地图上的名字，写术语。不写就用小节标题。
- `goal` 用一句话说学完会什么。`aliases` 是查找时的别名，用空格隔开。
- 开场、小结这类不讲新东西的小节不写。讲义里照常显示，只是不上地图。整节一个都没有，读者在地图上就看不到这一节。

## 内容

下面几种内容都可以直接写在正文里。只有要配步骤、选择或按钮时，才放进 `<Board>`。

`<Drawing>`　放标准 SVG。`alt` 说给看不见图的人听，`caption` 是图下面的一句话，只说图里是什么，结论写在正文里。

- 可以用数组和函数生成，坐标算出来比手写可靠。
- 不写颜色，应用会配浅色和深色。封闭的图形平常不写 `fill`，`fill="none"` 是透明的，`fill="currentColor"` 是实心的。只有红黑本身有含义时，例如红黑树，才写 `fill="red"` 和 `fill="black"`，压在上面的字会自动换成白色。要突出一格，把边线加粗，写 `strokeWidth="3"`。
- 连着两个图形的线写 `<line from="a" to="b" />`，填两头图形的 `id`，不用算坐标。线自动画在图形下面，箭头停在边上，图形移动时线跟着走，也不用写 `key`。
- 宽度以 340 左右为宜，手机上才不用缩小。文字默认 16，小字写 `fontSize="13"`。一个汉字和字号一样宽，照这个算放不放得下。
- 能用 `rect`、`circle`、`ellipse`、`line`、`polyline`、`polygon`、`path`、`text`、`g`，箭头照下面的例子写 `marker`，样子由应用统一画，箭头尖落在线的终点。
- 图形要能点亮或作答，就给它 `id`，里面加 `<title>` 写名字。

````mdx
import { Drawing } from "lectio";

export const frames = ["第 3 页", "", "第 0 页"];

<Drawing alt="三个页框，第 3 页在页框 0，第 0 页在页框 2，页框 1 空着。一个箭头指着页框 0。" caption="下一个换出页框 0 里的页">
  <svg viewBox="0 0 176 96">
    <defs>
      <marker id="tip" orient="auto"><path d="M0 0L8 4L0 8" /></marker>
    </defs>
    <line x1="172" y1="16" x2="132" y2="16" markerEnd="url(#tip)" />
    {frames.map((page, n) => (
      <g>
        <rect x="0" y={n * 32} width="100" height="32" />
        {page && <text x="50" y={n * 32 + 16} textAnchor="middle" dominantBaseline="central">{page}</text>}
        <text x="116" y={n * 32 + 16} dominantBaseline="central" fontSize="13">{n}</text>
      </g>
    ))}
  </svg>
</Drawing>
````

图片　放在讲义旁边，单独占一段，读者点开能放大。方括号里是说给看不见图的人听的，必填。引号里是图注，可以不写。

```md
![系统监视器的进程列表。看图程序的虚拟内存是 4.3 GB，常驻内存是 328.8 MB](monitor.png "同一个程序，两个内存差了十几倍")
```

- 只收 PNG、JPG 和 WebP，不能写网址。每张最多 4 MB，最长边最多 4096 像素。
- 截图裁到只剩要看的部分，手机上字才看得清。
- 不是自己拍的、截的，出处在正文里用脚注写明。不要编造图片，没有合适的就画图。

要指着图讲，或者让读者在图上点，就把图片放进 `<Drawing>`，上面画框。框和别的图形一样，有 `id` 就能点亮、能作答，不写 `fill` 就是透明的。`<image>` 必须写宽和高，比例和图片一致，不能有 `id`。

```mdx
<Drawing id="list" alt="系统监视器的进程列表，框出了看图程序的两个数">
  <svg viewBox="0 0 620 155">
    <image href="monitor.png" width="620" height="155" />
    <rect id="resident" x="540" y="81" width="75" height="24" rx="4"><title>常驻内存</title></rect>
  </svg>
</Drawing>
```

`<Diagram>`　里面放一个 mermaid 代码块，写 `flowchart`，位置由工具排。只支持方框、连线、连线上的字和虚线，不写颜色、分组和点击。

````mdx
import { Diagram } from "lectio";

<Diagram alt="先查快表，没有命中再查页表，最后读数据">
```mermaid
flowchart LR
  tlb[快表] -->|命中| data[数据]
  tlb -->|没有命中| table[页表]
  table --> data
```
</Diagram>
````

`<Code>`　只在要给代码起 `id` 时套上，否则直接写代码块。行尾写 `// [!mark walk]` 给这一行起名，编译时会去掉。

`<Table>`　只在要给表格起 `id`，或说明用法时套上。`use="lookup"` 是查一格，`use="compare"` 是比几行。

`<Chart>`　把表格画成图。第一列是横轴，后面每列是一条线，最多四列，也可以写 `type="bar"` 画柱形。

- 横轴有先后或大小次序时用折线，是几个名字时用柱形。
- 只有一列数时，列名就是纵轴的名字。有几列时用 `y` 写明数的是什么。
- 颜色、刻度、线名和数值的位置都由应用定。点亮写横轴上的名字，如 `highlight={["3", "4"]}`，连着的两点会带上中间那段线。只点亮一条线上的一点，写 `FIFO-4`。
- 在组件里画，或数是算出来的，用 `data`，每个对象是一行。几步的图用同一个组件，数变了线会滑过去。

````mdx
import { Chart } from "lectio";

export const runs = [1, 2, 3, 4].map((n) => ({ 遍数: n, 比较次数: n * 3 }));

<Chart y="缺页次数" caption="同一串访问">

| 页框数 | FIFO | LRU |
| --- | --: | --: |
| 3 | 9 | 10 |
| 4 | 10 | 8 |
| 5 | 5 | 5 |

</Chart>

<Chart id="runs" type="bar" data={runs} />
````

`<Sequence>`　按顺序排的一串数或词，例如每次访问的页号。下面会标出第几个，从 1 数。下标从 0 开始的数组不要用它，用表格，或自己画。`reading` 写读到第几个，那一个点亮，前面的变淡。

`<Blocks>`　立在格子里的一排方块，一排里不能有重复的。`items` 是不动的一排，可以放进题目里点选。放在 `<Board>` 里写 `steps`，每一步给一排，和 `<Step>` 一样多，怎么从这一排变到下一排由应用演，不用写动画。`about` 写每一步说到哪一块。地方有限、空位也要看见时写 `slots`，格子会画出来。读者要认出谁是谁时加 `colored`。`label` 是这一排叫什么。`notes` 每一步写一句结果，如 `缺页，共缺 5 次`，演到了才换上，所以跟着变的次数写在这里，不另放 `<Text>`。两排并着放时，应用先演没变的那排，再演有进出的。

题目里的一排要跟着读者的选择变时，写 `slots` 和 `items`，不写 `steps`。`items` 一变，应用就演过去。这时方块只看不点，读者选错放重了也照样画。

````mdx
import { Blocks, Board, Step, Steps } from "lectio";

<Board>
  三个格子放满后，第 4 个来了会怎样？

  <Blocks slots={3} steps={[[1, 2, 3], [2, 3, 4]]} about={[3, 4]} colored />

  <Steps play>
    <Step>1、2、3 依次放进来</Step>
    <Step>4 来了，最早的 1 离开</Step>
  </Steps>
</Board>
````

`<Use>`　把前面有 `id` 的内容再放一次。

`<Pitfall>`　这里最容易犯的错，加上为什么错。只写文字、列表和行内公式。

`<Example>`　算给读者看的一道题。依次写题目、`1. 2. 3.` 编号的步骤、一句结果，中间空行。

````mdx
import { Code, Example, Pitfall, Sequence, Table, Use } from "lectio";

<Sequence id="visits" items={[1, 2, 3, 1]} />

<Code id="load">
```c
int frame = page_table[page];  // [!mark walk]
return memory[frame * PAGE_SIZE + offset];  // [!mark read]
```
</Code>

<Table id="cost" use="compare">
| 情况 | 用时 |
| --- | --: |
| 命中 | 110 纳秒 |
| 没有命中 | 210 纳秒 |
</Table>

再看一眼刚才的访问。

<Use id="visits" />

<Pitfall>
  快表里没有记录，不等于这一页不在内存里。它只说明最近没查过。
</Pitfall>

<Example>
  查快表 10 纳秒，读内存 100 纳秒。快表里查到时要多久？

  1. 查一次快表，10 纳秒。
  2. 读一次数据，$10 + 100 = 110$ 纳秒。

  一共 110 纳秒。
</Example>
````

`<Pitfall>` 和 `<Example>` 直接写在正文里，不能放进 `<Board>`：

````mdx 错
import { Board, Pitfall } from "lectio";

<Board>
  看一看。

  <Pitfall>放错了地方。</Pitfall>
</Board>
````

## 会动的教具

`<Board>`　放教具的底板。开头写一句话，告诉读者看什么，例如“看 6 每次和谁换”。这一句也会印在纸上，所以不写“点一下”“拖动”，也不放进 `<Screen>`。

手机上放不下时，应用会自己收：按钮贴在屏幕底部，长的序列缩成一行，长代码只露当前几行，再不行就让几样东西轮流显示。这些都不用管。哪一样必须一直完整露着，就写 `<Board keep="它的 id">`，只写一样。

`<Steps>` 和 `<Step>`　一步步走。每步写一句话，`highlight` 写明这一步点亮哪份内容的哪几处。代码用行的记号，表格用 `行号-列号`，序列用第几个（从 1 数），图用图形的 `id`，自己写的组件用 `<Part>` 的 `id`。

- 加上 `play`，读者可以让它自己往下走，也能调速。每步停多久由应用按字数算。连起来看才明白的过程才加，每步都要停下来想的不加。播放时应用先换字、点亮，约 1 秒后动图，动完再停一会儿，所以一步只做一件事，一句不超过 15 个字，一段演示不超过六步，再长就拆成两段。
- `<Step show={…}>` 写这一步的图，不写就沿用上一步的。步骤不写 `id` 时，叫第几步，从 1 数，`handout` 里也这样写。
- 几步的 `show` 用同一个组件画，应用会补出中间的过程，移动、变色、出现和消失都有。你只画每一步的样子。用 `map` 画的图形写 `key`，同一个东西每一步用同一个 `key`。`viewBox` 每一步要一样。
- 图的一步里才出现的部位，只能在那一步点亮。
- 一步里要分先后，`show` 给几张图，应用依次演：`show={[<A />, <B />]}`。只在两件事必须连着看时用，否则拆成两步。
- 一个量连着变，`show` 给一个函数，`k` 从 0 到 1：`show={(k) => <A at={k} />}`。只画 `k` 时的样子，快慢由应用管。动的东西画在 `<Drawing>` 里最平滑。
- 第一步是开始时的样子，只能给一张图。函数在 `k` 为 0 时要和上一步的图一样。
- 默认的时间合适就不用写。要改时，`time` 是这一步演几秒，`wait` 是播放时演完停几秒。

````mdx
import { Board, Drawing, Step, Steps } from "lectio";

export const Row = ({ of }) => (
  <Drawing alt={`三个数，从左到右是 ${of.join("、")}`}>
    <svg viewBox="0 0 200 60">
      {of.map((n, i) => (
        <g key={n} id={`n${n}`} transform={`translate(${40 + 60 * i} 30)`}>
          <circle r="20" />
          <text textAnchor="middle" dominantBaseline="central">{n}</text>
        </g>
      ))}
    </svg>
  </Drawing>
);

<Board name="bubble">
  看 3 怎么一步步换到最后。

  <Steps play>
    <Step show={<Row of={[3, 1, 2]} />} highlight={["n3", "n1"]}>3 比 1 大，要换</Step>
    <Step show={<Row of={[1, 3, 2]} />} highlight={["n3", "n2"]}>3 比 2 大，还要换</Step>
    <Step show={<Row of={[1, 2, 3]} />} highlight={["n3"]}>3 到了最后</Step>
  </Steps>
</Board>
````

````mdx
import { Board, Drawing, Step, Steps } from "lectio";

export const Tank = ({ full }) => (
  <Drawing alt={`水箱里有 ${Math.round(full * 100)} 升水`}>
    <svg viewBox="0 0 120 130">
      <rect x="20" y="10" width="80" height="100" fill="none" />
      <rect id="water" x="20" y={110 - 100 * full} width="80" height={100 * full}><title>水</title></rect>
      <text x="60" y="126" textAnchor="middle" fontSize="13">{Math.round(full * 100)} 升</text>
    </svg>
  </Drawing>
);

<Board name="tank">
  看水箱要多久放满。

  <Steps play>
    <Step show={<Tank full={0.1} />}>开始时有 10 升</Step>
    <Step show={(k) => <Tank full={0.1 + 0.9 * k} />} time={3} highlight={["water"]}>水一直往里流</Step>
  </Steps>
</Board>
````

`<Choose>` 和 `<Option>`　在几种情况里选一种。`<Option>` 也用来写 `<Pick>` 的文字选项。

几处要一起变时，用 `signal` 存一个变量，传给 `value`，其他地方读 `变量.value`。

````mdx
import { Board, Choose, Code, Option, Sequence, Step, Steps, signal } from "lectio";

export const at = signal("1");
export const way = signal("hit");

<Board name="walk">
  往下走，看每次读的是哪一页。

  <Sequence id="visits" items={[1, 2, 1]} />

  <Steps value={at}>
    <Step id="1" highlight={{ visits: ["1"] }}>读 1，缺页，放进空页框</Step>
    <Step id="2" highlight={{ visits: ["2"] }}>读 2，缺页，放进空页框</Step>
    <Step id="3" highlight={{ visits: ["3"] }}>读 1，已经在内存里</Step>
  </Steps>
</Board>

已经走了 {at.value} 步。

<Board name="ways">
  比一比两种情况各要多久。

  <Choose label="快表命中了吗" value={way}>
    <Option id="hit">命中</Option>
    <Option id="miss">没有命中</Option>
  </Choose>

  一共 {way.value === "hit" ? 110 : 210} 纳秒。
</Board>
````

要让读者自己改数据试试，在 `<Sequence>` 上写 `edit`，列出可以换成哪些。`items` 给一个 `signal`，图和文字都从它算。点选、按键、加减格子和恢复原样由应用管。改了以后能看出不同，才值得让读者改。

````mdx
import { Board, Chart, Sequence, Text, signal } from "lectio";

export const marks = signal([1, 3, 2, 3]);
export const count = (all) => [1, 2, 3].map((n) => ({ 分数: n, 人数: all.filter((x) => x === n).length }));

<Board name="scores">
  换掉一个人的分数，看人数怎么变。

  <Sequence edit={[1, 2, 3]} items={marks} />

  <Chart type="bar" data={count(marks.value)} />

  <Text live>得 3 分的有 {count(marks.value)[2].人数} 人</Text>
</Board>
````

现成的内容拼不出来时，自己写组件，放在旁边的 `.tsx` 里或直接写在讲义里，用 `useState` 和下面几样：

- `<Box>`　排版的方框。`direction`、`gap` 排队，写了 `left`、`top` 就按坐标放，外面一层要写明 `width` 和 `height`。
  - 坐标变了会平滑移过去。会动的那几个要有不变的 `key`，排列的先后也不变，只改坐标。
  - `tone` 选颜色：`tile` 是一格，`muted` 是空位，`selected` 是正在看的那一格，`action` 是蓝色实心，`line` 是线，`plain` 是透明。
  - 斜线用 `tone="line"`、高 2 的方框加 `rotate`，单位是度，绕中心转。
  - 整块是一幅图时，最外面写 `center`，和插图一样居中。
- `<Text>`　文字。会变的结果加 `live`，读屏会念。
- `<Part>`　读者能指、能选、能点亮的一处。`name` 是读屏念的名字，`id` 不能重复。
  - 能拿、能点、会被排除的东西写 `block`，画成立体方块：`up` 立着，`gone` 落下去只剩凹槽，`tried` 是读者点过的，`right` 是对的那块。几块一起变时用 `turn` 写先后，从 0 数。例子见 `examples/lessons/guess.tsx`。
- `<Button>`、`<Slider>`　按钮和滑块。

长度按正常字号写，会随字号放大。`<Text>` 平常是 16 号，小字 13 号，一格放两位数至少要宽 28。整块在手机上要放得下，宽度不超过 280。

````mdx
import { Board, Box, Button, Part, Slider, Text, useState } from "lectio";

export function Split() {
  const [address, set] = useState(8205);
  return (
    <Box direction="column" gap={16}>
      <Slider label="地址" min={0} max={16383} value={address} text={String(address)} onChange={set} />
      <Box gap={8} wrap>
        <Part id="page" name="页号"><Text size="title" live>{Math.floor(address / 4096)}</Text></Part>
        <Part id="offset" name="页内偏移"><Text size="title" live>{address % 4096}</Text></Part>
      </Box>
      <Button onPress={() => set(8205)}>回到 8205</Button>
    </Box>
  );
}

<Board name="split">
  拖动地址，看页号什么时候变。

  <Split />
</Board>
````

`<Show>`　条件成立才出现的一段，例如 `when={solved("first")}` 是答对名叫 first 的题以后。

`<Link>`　正文里的一个词，点了就改变量，让旁边的教具走到那里。

讲义拿不到网络、时钟、随机数和页面，也不能引入别的包。需要数据就写在文件里。

## 题目

题目要直接写在正文或 `<Show>` 里，不能由函数和循环生成，答案要写死，这样编译时就能核对。每道题开头是一句题干，然后放**一份**内容。写了 `name` 才能用 `solved("…")` 引用它。

- `<Mark>`　标出几处。
- `<Pick>`　选一处，或在几个 `<Option>` 里选一个。
- `<Fill>`　填空。表格和序列里直接写 `<Blank answer="3" />`，代码写 `<Blank for="行的记号" answer="…" />`，会把那一行里的这个词挖掉。
- `<Reveal>`　先自己想，再逐个揭开。不判对错。
- `<Write>`　用自己的话写，再和 `<Right>` 里的参考说法对照。不判对错。

还有五种要动手摆。它们不放别的内容，**照正确的样子写**，应用打乱了给读者。可以写 `<Right>`、`<Wrong>` 和 `<Hint>`，不能写 `<Feedback>`。一张纸片上最多 40 字，越短越好。

- `<Order>`　排先后。写一个编号列表，3 到 8 条。先后本身就是要学的才用，几步可以互换的不用。
- `<Sort>`　归类。写一个两层列表，外层是类名，2 到 4 类。每类正好放一个时写 `one`。哪一类都不属于的写进 `extra`，只和 `one` 一起用。
- `<Match>`　配对。写一张两列的表，每行是一对，2 到 5 对。
- `<Connect>`　从左往右画箭头。也是一张两列的表，没有去处的，右边那格留空。
- `<Assemble>`　把词块拼成一行。写一个列表，每项是一种正确的拼法，词块写成行内代码。多出来的词块写进 `extra`。

`<Walk>` 让读者自己走完一段过程，**走完才判**，然后停在第一步错的地方，从那里重做。中途不提示，所以画面里不要泄露对错。

- `answer` 是一条规则，写成函数。它收到已经走过的几步 `moves`，返回下一步该点的 `<Part>` 的 id。几处都对就返回一组，走完了返回 `undefined`。
- 每一步能做什么要一眼看懂。动作不是“点图里的哪一处”时，就写成几个 `<Part>` 按钮，说清是什么动作，图照着变，见 `examples/lessons/walk.tsx`。同一个东西的画法和讲义里保持一样。
- 图用 `moves("名字")` 画出走过这几步以后的样子。读者走错了，图也照他的走法往下变，所以画图的函数要接得住错的走法。
- `<Feedback for={另一条规则}>` 说的是另一种走法。读者第一步错的地方正好和它一样，才显示那一句。同样的操作可能出自不同的想法，所以只说“LRU 会这样选”，不说“你把它当成了 LRU”。
- 先挑一段能分出对错的过程：常见的错法要在前几步就和正确的分开。3 到 10 步合适。
- 纸上点不了，在图的组件里用 `<Screen>` 和 `<Handout>` 分开写，打印时给一张能填的表。答案页会用走完以后的 `moves` 再画一次。

````mdx
import { Box, Feedback, Part, Right, Text, Walk, Wrong, moves } from "lectio";

export const middle = (moves) => ["b", "a", "c"][moves.length];
export const first = (moves) => ["a", "b", "c"][moves.length];

export const Tree = ({ done }) => (
  <Box gap={8} align="center">
    {[["a"], ["b", "c"]].map((row) => (
      <Box key={row[0]} direction="row" gap={24}>
        {row.map((id) => (
          <Part key={id} id={id} name={"结点 " + id} width={48} height={48}>
            <Text tone={done.includes(id) ? "action" : undefined}>{id}</Text>
          </Part>
        ))}
      </Box>
    ))}
  </Box>
);

<Walk name="in-order" answer={middle}>
  按中序遍历，依次点这三个结点。

  <Tree done={moves("in-order")} />

  <Right>先左子树，再根，最后右子树。</Right>
  <Wrong>想想根排在第几个。</Wrong>
  <Feedback for={first}>先序遍历会先到这里。中序要先走完左子树。</Feedback>
</Walk>
````

题目里还可以写：`<Right>` 答对后的解析，`<Wrong>` 答错后的提示（不要直接说出答案），`<Feedback>` 针对某一个错。填空有几个空时，`for` 里的内容填进哪个空，只要在那里是错的，就显示这一句，所以两个答案填反了也能写。`<Hint>` 是答题前能看的提示，只写在练习文件里。

`among` 限定只在哪几处里选。指一处内容，代码写行的记号，图写 `id`，表格写 `{ row: "第一列的字", column: "表头" }`，序列写 `{ position: 3 }`。

````mdx
import { Assemble, Connect, Match, Order, Right, Sort, Wrong } from "lectio";

<Order name="boot">
  按下电源以后，先后发生什么？

  1. 运行固件里的程序
  2. 装入引导程序
  3. 启动内核

  <Right>每一步都由前一步装入。</Right>
  <Wrong>想想每一步的程序是谁放进内存的。</Wrong>
</Order>

<Sort name="volatile">
  断电以后，这些地方的数据还在吗？

  - 还在
    - 磁盘
    - 闪存
  - 不在了
    - 内存
    - 寄存器
</Sort>

<Sort name="heap" one extra={[9]}>
  最小堆里依次插入 5、3、8。现在哪个数在哪里？

  - 根
    - 3
  - 左孩子
    - 5
  - 右孩子
    - 8
</Sort>

<Match name="units">
  这些量用什么单位？

  | 量 | 单位 |
  | --- | --- |
  | 主频 | 赫兹 |
  | 容量 | 字节 |
</Match>

<Connect name="pointers">
  a 指向 y，b 是空指针。画出来。

  | 指针 | 变量 |
  | --- | --- |
  | a | y |
  | b | |
  | | x |
</Connect>

<Assemble name="average" extra={["-"]}>
  拼出两个数的平均值。有一块用不上。

  - 平均值 = `(a + b)` `÷` `2`
</Assemble>
````

````mdx
import { Blank, Feedback, Fill, Mark, Option, Pick, Reveal, Right, Sequence, Show, Write, Wrong, solved } from "lectio";

<Pick name="victim" answer="first">
  页框都满了，FIFO 换出哪一页？

  <Option id="first">最早装入的那一页</Option>
  <Option id="unused">最久没用过的那一页</Option>

  <Right>只看装入的先后，不管刚才有没有用过。</Right>
  <Feedback for="unused">这是 LRU 的选法。</Feedback>
</Pick>

<Show when={solved("victim")}>
  接下来看它什么时候会选错。
</Show>

<Fill name="split">
  每页 4096 字节，把地址拆开。

  | 地址 | 页号 | 页内偏移 |
  | --- | --- | --- |
  | 8205 | <Blank answer="2" /> | <Blank answer="13" /> |

  <Right>8205 = 2 × 4096 + 13。</Right>
  <Wrong>先看里面有几个整页，剩下的就是偏移。</Wrong>
  <Feedback for="3">编号从 0 开始，第三页的页号是 2。</Feedback>
</Fill>

<Mark name="again" answer={[{ position: 3 }]}>
  三个页框，一开始都空着。标出命中的那一次。

  <Sequence items={[1, 2, 1, 3]} />

  <Right>只有第 3 次读的页已经在内存里。</Right>
  <Wrong>命中，就是要读的页之前装入过，现在还在。</Wrong>
</Mark>

<Reveal parts={[{ position: 1 }, { position: 2 }]}>
  地址 5000 和 100 各在第几页？

  <Sequence items={[1, 0]} />

  <Right>除以 4096，取整数部分。</Right>
</Reveal>

<Write name="why">
  为什么偏移可以照抄？

  <Right>一页是整块放进页框的，里面每个字节的先后都没变。</Right>
</Write>
````

练习题写在同名的 `*.practice.mdx` 里，例如 `paging.mdx` 的练习是 `paging.practice.mdx`。每道题上面写它属于哪一段，`##` 标题照抄讲义。第一段的题放在讲义的 `#` 标题下面，这个标题在练习里也可以写成 `##`。讲义的这个标题下要有 `<Point>`，练习里不再写。对不上时编译会报错。除了标题和题目，不写别的，要画图可以引入讲义旁边的 `.tsx`。判对错的题都写 `<Hint>` 和 `<Right>`，再写 `<Wrong>` 或 `<Feedback>`，单选的每个错项都写一条 `<Feedback>`。

````mdx
import { Blank, Feedback, Fill, Hint, Right, Wrong } from "lectio";

## 页号查表，偏移照抄

<Fill name="translate">
  每页 4096 字节，地址 12300 怎么拆？

  | 页号 | 页内偏移 |
  | --- | --- |
  | <Blank answer="3" /> | <Blank answer="12" /> |

  <Hint>里面有几个整页？</Hint>
  <Right>12300 = 3 × 4096 + 12。</Right>
  <Wrong>先除以 4096，商是页号，余数是偏移。</Wrong>
  <Feedback for="12">12 是余数，要填在偏移那里。</Feedback>
</Fill>
````

每个知识点的第一道题会排进小节练习，所以把最该做的放在最前面。想自己挑，在 `book.json` 那一节写 `"drill": ["translate"]`。整章的测验写在 `book.json` 的 `sets` 里，写法见[新格式](../../docs/protocol/FORMAT.md)。题名和知识点的 `id` 一样，定了就不要改。

## 打印

不写也能印：分步演示印最后一步的图，下面列出每一步。最后一步的图说明不了问题时，再指定：

- `<Steps handout={["2", "5"]}>`　并排印这几步的图。
- `<Board handout={[() => { way.value = "hit"; }, () => { way.value = "miss"; }]}>`　每个函数摆好一幅图。组件里 `useState` 存的值这里改不到，要印几种情况，就把值放进 `signal`，再传给组件。滑块在纸上只印名字和当时的值。
- `<Handout>` 里的话只印在纸上，`<Screen>` 里的话只在屏幕上出现。“点一下”“拖动”这类话放进 `<Screen>`。

## 全部参数

<!-- 参数由代码生成，不要手改。改完组件后运行 npm run guide --prefix packages/compiler -->

```text
<Handout> 没有属性
<Screen> 没有属性
<Board> name?: string; keep?: string; handout?: (() => void)[]
<Show> when: unknown
<Link> onPress: () => void
<Step> id?: string; when?: unknown; highlight?: string[] | Record<string, string[]>; show?: string | number | bigint | boolean | object | ComponentChild[] | VNode<any> | readonly ComponentChildren[] | ((k: number) => ComponentChildren); time?: number; wait?: number
<Option> id: string; when?: unknown; highlight?: string[] | Record<string, string[]>
<Steps> name?: string; value?: string | Signal<string>; onChange?: (id: string) => void; play?: boolean; handout?: string[]
<Choose> name?: string; value?: string | Signal<string>; onChange?: (id: string) => void; label: string
<Use> id: string
<Code> id?: string; language?: string
<Diagram> id?: string; alt?: string; caption?: string
<Table> id?: string; label?: string; use?: "lookup" | "compare"
<Chart> id?: string; type?: "line" | "bar"; y?: string; caption?: string; data?: readonly Record<string, string | number>[]
<Drawing> id?: string; alt: string; caption?: string
<Sequence> id?: string; items: Signal<Word[]> | readonly Word[]; reading?: number; edit?: readonly Word[]; onChange?: (items: Word[]) => void
<Blocks> id?: string; items?: readonly Word[]; steps?: readonly (readonly Word[])[]; about?: readonly Word[]; slots?: number; colored?: boolean; label?: string; notes?: readonly string[]; name?: (item: Word) => string
<Pitfall> 没有属性
<Example> 没有属性
<Part> id: string | number; name: string; note?: string; width?: number; height?: number; block?: "up" | "gone" | "tried" | "right"; turn?: number; onPress?: () => void
<Box> direction?: "row" | "column"; gap?: number; align?: "center" | "start" | "end" | "stretch"; justify?: "center" | "start" | "end" | "between"; wrap?: boolean; grow?: boolean; center?: boolean; width?: number; height?: number; left?: number; top?: number; rotate?: number; padding?: number; tone?: "line" | "plain" | "tile" | "muted" | "action" | "selected"; round?: "small" | "control" | "full"; label?: string
<Text> size?: "body" | "small" | "title"; tone?: "line" | "plain" | "tile" | "muted" | "action" | "selected"; live?: boolean
<Button> onPress: () => void; primary?: boolean; disabled?: boolean
<Slider> label: string; min: number; max: number; step?: number; value: number; text?: string; onChange: (value: number) => void
<Point> id: string; title?: string; goal?: string; aliases?: string
<Mark> name?: string; among?: Spot | Spot[]; answer: Spot | Spot[]
<Pick> name?: string; among?: Spot | Spot[]; answer: Spot
<Fill> name?: string
<Reveal> name?: string; parts: Spot | Spot[]
<Write> name?: string
<Order> name?: string
<Sort> name?: string; one?: boolean; extra?: string[]
<Match> name?: string
<Connect> name?: string
<Assemble> name?: string; extra?: string[]
<Walk> name: string; answer: (moves: string[]) => string | number | (string | number)[] | undefined
<Hint> 没有属性
<Right> 没有属性
<Wrong> 没有属性
<Feedback> for: Spot
<Blank> for?: string; answer: string | number
```

`Spot` 指内容里的一处，写法见“题目”。除 `<Sequence>`、`<Slider>`、`<Use>`、`<Blank>` 外，多数组件里面还能放内容。

## 核对

把讲义写进书目录的 `book.json`，在装了 `@lectio/sdk` 的项目里运行，`书目录` 是放 `book.json` 的文件夹：

```sh
npx vite build --config vite.config.ts 书目录
```

报错带行号和可用的名字。它分几批报：先是语法，再是写法和名字，然后是试运行时的错，最后核对答案。改完一批可能还有下一批，要改到没有报错为止。它还会从头走完每一步，算好打印版。

想边写边看，运行 `npx vite --config vite.config.ts 书目录`，保存后浏览器和终端都会更新。

讲义不是中文时，在 `book.json` 写 `"language": "en"` 这样的语言代号。断行、导出后的按钮和打印版的答案都按它来。

编译过了，还要看它长什么样：

```sh
npx lectio-look 书目录/clock.mdx
npx lectio-look 书目录/clock.mdx --board walk
```

第一条截整节：桌面、手机、最窄的手机配深色，还有打印版。第二条只看一块题板或一道题，每一步、每个选项各一张，题目有没做、答错、答对三种。`--boards` 把每一块都截一遍。它会列出图片在哪里，**每一张都打开看**：

- 字有没有挤在一起、挡住图形，线有没有穿过字。
- 手机上图还看不看得清，表格是不是太宽。
- 深色下该突出的还突不突出。
- 每一步和它的说明对不对得上，答错时说的话对不对得上错的那一处。
- 打印版离开屏幕还能不能看懂。

最后几行如果写着“量出 … 处要改”，是量出来的压字、出界、被屏幕切掉的内容和比手机一屏还高的教具，照行号改好再跑。没有量出来不等于好看，图还是要看。要有 Chrome。打印版另外要用 `LECTIO_PRINT_FONTS` 指明字体文件夹，没有就不截。

截图看不出讲得对不对。再逐项看：

- 每个数字重新算一遍，教具里、表格里和正文里的要一致。
- 每道题自己做一遍，再按每个 `<Feedback>` 的错法做一遍。
- 只读正文，看缺不缺一步。
- 只读标题，看能不能看出这一节讲了什么。
