// What the specimen teaches. A lesson is one page about one thing. It stops
// only where the reader has something to work out, so an act that a sentence or
// a picture could replace does not belong here.
export type Figure = "full" | "waiting" | "first-out" | "two-queues" | "address";
export type Part =
  | { kind: "text"; markdown: string }
  | { kind: "figure"; figure: Figure }
  // The one line to keep.
  | { kind: "keep"; text: string }
  // A first instinct, asked only where instinct misleads. Never graded.
  | { kind: "guess"; prompt: string; figure?: Figure; options: string[] }
  | { kind: "order"; task: string; start: number[]; answer: number[]; right: string; wrong: string }
  | { kind: "frames"; task: string; right: string }
  | { kind: "mark"; task: string; held: number[]; next: number[]; answer: number[]; out: number; right: string; wrong: string }
  | { kind: "clock"; task: string }
  | { kind: "build"; task: string; lead: string; words: string[]; answers: number[][]; right: string; wrong: string }
  | { kind: "check"; quiz: string };
export type Lesson = { headline: string; parts: Part[] };

const text = (markdown: string): Part => ({ kind: "text", markdown });
const keep = (line: string): Part => ({ kind: "keep", text: line });
const figure = (name: Figure): Part => ({ kind: "figure", figure: name });
const check = (quiz: string): Part => ({ kind: "check", quiz });

export const lessons: Record<string, Lesson> = {
  translation: {
    headline: "程序给出的地址，在内存的哪里？",
    parts: [
      text(
        "程序用的是**虚拟地址**。它按固定大小分成页，物理内存也分成同样大小的页框。[页表](#table)记着哪一页放在哪个页框。\n\n要找地址 8205，先把它拆成两段。每页 4096 字节，8205 里有 2 个整页，还剩 13。所以它在第 2 页，**页内偏移**是 13。",
      ),
      figure("address"),
      {
        kind: "build",
        task: "页表说第 2 页在页框 7。拼出物理地址的算式，有一块用不上。",
        lead: "物理地址 =",
        words: ["13", "×", "7", "+", "2", "4096"],
        answers: [
          [2, 1, 5, 3, 0],
          [5, 1, 2, 3, 0],
          [0, 3, 2, 1, 5],
          [0, 3, 5, 1, 2],
        ],
        right: "对，等于 28685。偏移没有变，换掉的只是页号。",
        wrong: "先找到页框 7 从哪里开始，再加上偏移。",
      },
      keep("页号换成页框号，偏移照抄。"),
      check("translate"),
    ],
  },
  why: {
    headline: "内存满了，还要再装一页，怎么办？",
    parts: [
      text(
        "要访问的页不在内存里，就会发生[缺页](#fault)，系统得从磁盘把它读进来。只要还有空闲的页框，直接放进去就行。\n\n麻烦在页框都占满的时候。",
      ),
      figure("full"),
      text(
        "要放进第 4 页，就得先换出一页。这一步叫**页面置换**，决定换出谁的规则叫**置换算法**。\n\n换错了要付代价。刚换出的页如果马上又要用，就会再缺页一次，再读一次磁盘，而磁盘比内存慢得多。接下来几种算法，都在回答同一个问题：**换出谁，以后的缺页最少？**",
      ),
    ],
  },
  fifo: {
    headline: "刚刚用过的页，会先被换出吗？",
    parts: [
      {
        kind: "guess",
        prompt: "三个页框里依次装入了 1、2、3，刚才又读了一次 1。现在要装入 4，你觉得会换出谁？",
        figure: "waiting",
        options: ["第 1 页", "第 2 页", "第 3 页"],
      },
      text(
        "**先进先出**（FIFO）只看一件事：谁最早装进来。1 最早，所以换出的是 1，哪怕刚刚才用过它。",
      ),
      figure("first-out"),
      text("要读的页已经在内存里，叫[命中](#hit)。命中不会改变先后。"),
      {
        kind: "order",
        task: "四个页框里依次装入 1、2、3、4，然后又读了 2 和 1。按 FIFO，把四页按换出的先后排好。",
        start: [3, 1, 4, 2],
        answer: [1, 2, 3, 4],
        right: "对。后来读的 2 和 1 都是命中，先后没有变。",
        wrong: "想想它们装入的先后。重读一次，不算重新装入。",
      },
      keep("先来的先走，用没用过都不管。"),
      check("fifo-hit"),
    ],
  },
  belady: {
    headline: "页框越多，缺页就越少吗？",
    parts: [
      text("页框多了，能留下的页也多，缺页似乎只会变少。用 [FIFO](#fifo) 试一试。"),
      {
        kind: "frames",
        task: "页框一个一个加上去，哪一次缺页反而变多？",
        right: "找到了。从 3 个加到 4 个，缺页从 9 次变成 10 次。",
      },
      text("这叫 **Belady 异常**。看看读完第 7 次时，两边各留下了谁。"),
      figure("two-queues"),
      text(
        "只有 3 个页框时，1 和 2 被换出过，后来又重新装入，排到了后面。有 4 个页框时，它们一直命中，也就一直排在最前面。第 5 页一来，先换出的是 1，接着读 1 又换出了 2，偏偏马上就要用。",
      ),
      keep("用 FIFO，多给页框也可能更糟。"),
      check("belady-any"),
    ],
  },
  opt: {
    headline: "要是能预知将来，该换出谁？",
    parts: [
      text("**最佳置换**（OPT）往后看：谁最晚才再用到，就换出谁。再也用不到的，最先换出。"),
      {
        kind: "mark",
        task: "现在要装入第 4 页。圈出 1、2、3 各自下一次用到的位置。",
        held: [1, 2, 3],
        next: [2, 1, 2, 4, 1, 3],
        answer: [0, 1, 5],
        out: 3,
        right: "对。第 3 页最晚才用到，所以换出它。",
        wrong: "每一页只圈一处，就是从左数第一次出现的地方。",
      },
      text(
        "每次都这样选，缺页次数最少。可是程序运行时，没人知道后面会读什么，所以 OPT 没法真的用。它是一把**尺子**：别的算法和它比一比，就知道还差多少。",
      ),
      check("opt-last"),
    ],
  },
  lru: {
    headline: "看不到将来，能不能看过去？",
    parts: [
      text(
        "刚用过的页，往往很快又会用到。很久没用的页，多半暂时也用不上。**最近最久未使用**（LRU）就按这个来：谁最久没用过，就换出谁。",
      ),
      {
        kind: "order",
        task: "还是刚才那组访问：依次装入 1、2、3、4，又读了 2 和 1。这次按 LRU，排好换出的先后。",
        start: [1, 2, 3, 4],
        answer: [3, 4, 2, 1],
        right: "对。FIFO 先换出 1，LRU 先换出 3。差别就在重读算不算数。",
        wrong: "从最后一次访问往回看，越早用过的越先走。",
      },
      text("代价是每次访问都得记一笔，才知道谁最久没用。每次都记太贵，所以真实的系统多用近似的办法。"),
      keep("FIFO 看什么时候装入，LRU 看上一次什么时候用。"),
      check("lru-hit"),
    ],
  },
  clock: {
    headline: "不记时间，怎么找出很久没用的页？",
    parts: [
      text(
        "**时钟算法**给每个页框配一个**访问位**。这一页被用到，硬件就把它设为 1。要换出一页时，指针沿着页框一个个看过去。",
      ),
      { kind: "clock", task: "要装入第 5 页，看指针停在谁那里。" },
      text("访问位是 1，等于多一次机会：先放过它，等指针转回来还是 0，再换出。这样不用记时间，也能大致找出很久没用的页。"),
      keep("是 1 就改成 0，放过。是 0 就换出。"),
      check("clock-zero"),
    ],
  },
  weights: {
    headline: "为什么 1011 能表示十一？",
    parts: [
      text(
        "二进制从右往左，每一位代表的大小依次是 1、2、4、8，每往左一位就翻倍。这个大小叫**位权**。\n\n1011 在 8、2、1 这三位上是 1，加起来就是 11。",
      ),
      keep("哪一位是 1，就加上那一位的位权。"),
      check("decimal"),
    ],
  },
  range: {
    headline: "四位能表示多大的数？",
    parts: [
      text(
        "四位全是 1，就是 8 + 4 + 2 + 1，等于 15。再算上 0，一共能表示 16 个数。\n\n每多一位，能表示的个数就翻一倍。",
      ),
      check("count"),
    ],
  },
};

// Words a lesson leans on without explaining.
export const terms: Record<string, { title: string; text: string }> = {
  table: { title: "页表", text: "记录每一页放在哪个页框的一张表。页不在内存里时，表里也会标明。" },
  fault: { title: "缺页", text: "要访问的页还没有装入内存。系统把它从磁盘读进来，再重新执行刚才那条指令。" },
  hit: { title: "命中", text: "要访问的页已经在内存里，可以直接读写。" },
  fifo: { title: "FIFO", text: "先进先出。页框满了，换出最早装入的那一页，命中不改变先后。" },
};

export type Pick = {
  kind: "pick";
  id: string;
  // The lesson that explains it.
  point: string;
  prompt: string;
  options: string[];
  correct: number;
  feedback: string[];
  explanation: string;
  hint: string;
};
// Said in the reader's own words, then laid beside a model. It has no grade.
export type Tell = { kind: "tell"; id: string; point: string; prompt: string; reference: string; look: string };
export type Quiz = Pick | Tell;

const list: Omit<Pick, "kind">[] = [
  {
    id: "translate",
    point: "translation",
    prompt: "每页 1024 字节，第 2 页在页框 5。虚拟地址 2100 对应哪个物理地址？",
    options: ["2100", "5120", "5172"],
    correct: 2,
    feedback: ["这还是转换之前的地址。", "这是页框 5 的起点，还没加偏移。", "2100 在第 2 页，偏移是 52。5 × 1024 + 52 = 5172。"],
    explanation: "2100 = 2 × 1024 + 52。页号 2 换成页框 5，偏移 52 照抄，得到 5 × 1024 + 52 = 5172。",
    hint: "先算 2100 里有几个 1024，还剩多少。",
  },
  {
    id: "offset",
    point: "translation",
    prompt: "按字节编址，一页 8 KiB。页内偏移要占几位？",
    options: ["8 位", "12 位", "13 位"],
    correct: 2,
    feedback: ["8 位只能区分 256 个字节。", "12 位只够 4 KiB。", "2 的 13 次方是 8192，正好 8 KiB。"],
    explanation: "8 KiB 是 8192 字节，也就是 2 的 13 次方，所以要 13 位。",
    hint: "8 KiB 是多少字节？它是 2 的几次方？",
  },
  {
    id: "lookup",
    point: "translation",
    prompt: "每页 4096 字节，第 3 页在页框 6，页内偏移是 20。物理地址是多少？",
    options: ["24596", "12308", "24576"],
    correct: 0,
    feedback: ["从页框 6 的起点再往后数 20 个字节。", "这里用的是页号 3，应该换成页框号。", "这是页框起点，还差偏移。"],
    explanation: "页框 6 从 6 × 4096 = 24576 开始，加上偏移 20，得到 24596。",
    hint: "先算页框从哪里开始，再加偏移。",
  },
  {
    id: "absent",
    point: "fault",
    prompt: "要读的页还没装入内存，系统还有空闲的页框。会发生什么？",
    options: ["直接命中", "缺页，不用换出", "缺页，必须换出"],
    correct: 1,
    feedback: ["有空位，不等于要读的页已经在内存里。", "直接装进空闲的页框就行。", "还有空位，不用换出别的页。"],
    explanation: "页不在内存里就会缺页。没有空闲页框时，才需要换出一页。",
    hint: "先看页在不在，再看有没有空位。",
  },
  {
    id: "fifo-hit",
    point: "fifo",
    prompt: "三个页框里依次装入 2、5、3，又读了一次 2。现在要装入 6，FIFO 换出谁？",
    options: ["第 2 页", "第 5 页", "第 3 页"],
    correct: 0,
    feedback: ["2 最早装入，刚才那次只是命中。", "2 比 5 更早装入。重读 2 不会改变先后。", "3 是最后装入的。"],
    explanation: "FIFO 只看装入的先后。2 最早装入，后来重读只是命中，它仍然先走。",
    hint: "只看装入的先后。",
  },
  {
    id: "belady-any",
    point: "belady",
    prompt: "换一组访问，仍然用 FIFO，页框从 3 个加到 4 个。缺页次数会怎样？",
    options: ["一定变少", "一定变多", "可能变少，也可能变多"],
    correct: 2,
    feedback: ["刚才那组访问就变多了。", "多数时候还是会变少，变多是例外。", "多数时候会变少，但 FIFO 不保证。"],
    explanation: "多数访问序列会因为页框变多而少缺页，但 FIFO 不保证这一点。",
    hint: "刚才的图上，从 2 个加到 3 个时怎么变的？",
  },
  {
    id: "opt-last",
    point: "opt",
    prompt: "内存里是 1、2、3，接下来依次读 4、1、3、1、2。读 4 时，OPT 换出谁？",
    options: ["第 1 页", "第 2 页", "第 3 页"],
    correct: 1,
    feedback: ["读完 4 马上就要读 1。", "三页里，2 最晚才用到。", "3 比 2 更早用到。"],
    explanation: "从 4 往后看，先用到 1，再用到 3，最后才是 2。OPT 换出最晚用到的 2。",
    hint: "从 4 往后，找每一页第一次出现的位置。",
  },
  {
    id: "lru-hit",
    point: "lru",
    prompt: "三个页框里依次装入 2、5、3，又读了一次 2。现在要装入 6，LRU 换出谁？",
    options: ["第 2 页", "第 5 页", "第 3 页"],
    correct: 1,
    feedback: ["2 刚刚才用过。这是 FIFO 的选法。", "5 最久没用过。", "3 比 5 更晚用过。"],
    explanation: "按上一次使用排，从早到晚是 5、3、2，所以换出 5。同一组访问，FIFO 换出的是 2。",
    hint: "从最后一次访问往回看，谁最久没出现？",
  },
  {
    id: "clock-zero",
    point: "clock",
    prompt: "指针接下来依次遇到第 4、2、5 页，访问位是 1、0、1。换出谁？",
    options: ["第 4 页", "第 2 页", "第 5 页"],
    correct: 1,
    feedback: ["4 的访问位是 1，先改成 0 放过它。", "第一个遇到的 0，就换出它。", "指针还没走到 5，就已经找到了。"],
    explanation: "4 的访问位是 1，改成 0 后放过。接着遇到 2，访问位是 0，换出它。",
    hint: "指针遇到 1 做什么？遇到 0 做什么？",
  },
  {
    id: "fifo-victim",
    point: "fifo",
    prompt: "三个页框已满，从最早装入到最晚装入是 4、1、2。现在要读第 5 页，FIFO 换出谁？",
    options: ["第 1 页", "第 4 页", "第 2 页"],
    correct: 1,
    feedback: ["1 比 4 晚装入。", "4 最早装入。", "2 是最后装入的。"],
    explanation: "FIFO 换出最早装入的 4，再装入 5。剩下的先后是 1、2、5。",
    hint: "找最早装入的那一页。",
  },
  {
    id: "empty",
    point: "why",
    prompt: "三个页框一开始是空的，依次读 1、2、1、3。一共要换出几次？",
    options: ["0 次", "1 次", "3 次"],
    correct: 0,
    feedback: ["三页正好都放得下。", "第二次读 1 是命中，不占新位置。", "这是缺页的次数，每次都有空位可放。"],
    explanation: "1、2、3 第一次读时各缺页一次，都有空闲页框，一次也不用换出。",
    hint: "把缺页和换出分开数。",
  },
  {
    id: "oldest",
    point: "lru",
    prompt: "三个页框一开始是空的，依次读 1、2、3、1、2。接着读 4，LRU 换出谁？",
    options: ["第 1 页", "第 2 页", "第 3 页"],
    correct: 2,
    feedback: ["1 在第 4 步又用过。", "2 刚刚才用过。", "1 和 2 后来都又用过，只有 3 没有。"],
    explanation: "按上一次使用排，从早到晚是 3、1、2，所以换出 3。",
    hint: "从右往左，找每一页最后出现的位置。",
  },
  {
    id: "future",
    point: "opt",
    prompt: "内存里是 1、2、3，接下来依次读 4、3、1、3、1。读 4 时，OPT 换出谁？",
    options: ["第 1 页", "第 2 页", "第 3 页"],
    correct: 1,
    feedback: ["1 后面还会用到。", "2 再也没有用到。", "读完 4 马上就要读 3。"],
    explanation: "后面只用到 3 和 1，2 再也用不到，换出它没有任何代价。",
    hint: "有没有哪一页后面再也不出现？",
  },
  {
    id: "window",
    point: "working-set",
    prompt: "最近 5 次访问是 2、1、3、2、4。用这 5 次作窗口，工作集有几页？",
    options: ["3 页", "4 页", "5 页"],
    correct: 1,
    feedback: ["除了 1、2、3，还有 4。", "2 出现两次，只算一页。", "5 是访问次数，里面有重复的页。"],
    explanation: "工作集只数窗口里出现过的不同页：1、2、3、4，一共 4 页。",
    hint: "重复的页只数一次。",
  },
  {
    id: "decimal",
    point: "weights",
    prompt: "二进制 1101 等于十进制的多少？",
    options: ["11", "13", "14"],
    correct: 1,
    feedback: ["这是 1011。", "8 + 4 + 1 = 13。", "14 是 1110，最右边一位是 0。"],
    explanation: "1101 在 8、4、1 这三位上是 1，加起来是 13。",
    hint: "从右往左写出 1、2、4、8，再看哪几位是 1。",
  },
  {
    id: "count",
    point: "range",
    prompt: "五位二进制一共能表示多少个数？",
    options: ["31", "32", "25"],
    correct: 1,
    feedback: ["31 是最大的数，别忘了还有 0。", "四位能表示 16 个，多一位就翻倍。", "每多一位是翻倍，不是相乘。"],
    explanation: "四位能表示 16 个数，再多一位翻一倍，是 32 个：从 0 到 31。",
    hint: "四位是 16 个，多一位会怎样？",
  },
];
const told: Tell[] = [
  {
    kind: "tell",
    id: "tell-difference",
    point: "lru",
    prompt: "不看讲解，用一两句话说说：LRU 和 FIFO 差在哪里？",
    reference: "两种算法看的时间不一样。FIFO 看什么时候装入，命中不改变先后。LRU 看上一次什么时候用，每次命中都会让这一页排到最后。",
    look: "对照一处：你有没有写到，命中在 LRU 里算数，在 FIFO 里不算？",
  },
];
export const quizzes: Record<string, Quiz> = Object.fromEntries(
  [...list.map((q) => ({ kind: "pick" as const, ...q })), ...told].map((q) => [q.id, q]),
);
