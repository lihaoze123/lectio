// The questions of the specimen. What it teaches is written in examples/lessons.
export type Pick = {
  kind: "pick";
  id: string;
  // The step of the map that explains it.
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
