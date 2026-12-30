// The courses of the specimen, and a reader in the middle of one. The outline of the
// operating systems book has the size of a real one, so finding the way is tested at
// full length.
import systemCover from "./system.svg";
import starterCover from "./halving.svg";
import { lessons } from "../compose/lessons.generated";
import { blank, createFlow, type Backup, type Progress } from "../../src/flow/course";
import { dayOf, review } from "../../src/flow/memory";
import { stand, type Doors } from "./stand";
import { isPoint, stepsOf, type Book, type Exam, type Point, type Quiz } from "../../src/flow/outline";
import { tr } from "../../src/ui/words";

export const quizzes: Record<string, Quiz> = Object.fromEntries(
  Object.entries(lessons)
    .filter(([file]) => file.endsWith(".practice"))
    .flatMap(([file, { manifest }]) => manifest.questions.map((task) => [task.name, { id: task.name, file, task }])),
);

// A section has one lesson, which names its points. The ones listed here are not written yet.
type Source = { title: string; lesson?: string; practice?: string; points: string[]; questions?: string[] };

function build(id: string, title: string, chapters: { title: string; sections: Source[] }[], sets: Exam[] = []): Book {
  const files = chapters.flatMap((c) => c.sections).flatMap((s) => [s.lesson, s.practice]).flatMap((f) => (f ? [f] : []));
  return {
    id,
    title,
    version: "1.1.0",
    sets,
    lessons: Object.fromEntries(files.map((f) => [f, lessons[f]])),
    quizzes: Object.fromEntries(Object.entries(quizzes).filter(([, q]) => files.includes(q.file))),
    chapters: chapters.map((chapter, c) => ({
      title: chapter.title,
      sections: chapter.sections.map((source, s) => {
        const number = c + 1 + "." + (s + 1);
        const section = id + "-" + number.replace(".", "-");
        return {
          id: section,
          number,
          title: source.title,
          chapter: c,
          steps: [
            ...(source.lesson ? lessons[source.lesson].manifest.points : []).map(
              ({ under, ...p }): Point => ({ kind: "point", goal: "", aliases: "", ...p, part: under, lesson: source.lesson, practice: source.practice, chapter: c, section }),
            ),
            ...source.points.map(
              (title, i): Point => ({ kind: "point", id: section + "-" + i, title, goal: "", aliases: "", part: "", practice: source.practice, chapter: c, section }),
            ),
            {
              kind: "drill",
              id: section + "-drill",
              get title() {
                return tr("flow.drill");
              },
              questions: (source.questions ?? []).filter((q) => quizzes[q]),
              chapter: c,
              section,
            },
          ],
        };
      }),
    })),
  };
}

const system = build(
  "os",
  "操作系统",
  [
    {
      title: "系统概述",
      sections: [
        { title: "操作系统是什么", points: ["管理者与服务者", "并发与共享", "虚拟与异步", "批处理到分时"] },
        { title: "运行环境", points: ["内核态与用户态", "中断", "异常", "系统调用", "一次系统调用的全过程"] },
        { title: "系统结构", points: ["分层与模块", "宏内核", "微内核", "虚拟机"] },
        { title: "启动过程", points: ["从固件到引导程序", "装入内核", "第一个进程"] },
      ],
    },
    {
      title: "进程与线程",
      sections: [
        { title: "进程", points: ["程序与进程", "进程控制块", "进程的状态", "进程切换", "创建与终止", "进程间通信"] },
        { title: "线程", points: ["为什么要有线程", "线程的资源", "用户级与内核级线程", "线程池"] },
        {
          title: "处理机调度",
          points: ["调度的时机", "周转时间与响应时间", "先来先服务", "短作业优先", "优先级调度", "时间片轮转", "多级反馈队列"],
        },
        {
          title: "同步与互斥",
          points: ["竞争条件", "临界区", "软件实现互斥", "硬件实现互斥", "信号量", "生产者与消费者", "读者与写者", "哲学家进餐", "管程"],
        },
        { title: "死锁", points: ["死锁的四个条件", "预防死锁", "安全状态", "银行家算法", "检测与解除"] },
      ],
    },
    {
      title: "内存管理",
      sections: [
        { title: "装入与分配", points: ["程序怎样装入内存", "连续分配", "碎片", "首次适应与最佳适应"] },
        {
          title: "分页与分段",
          lesson: "paging",
          practice: "paging.practice",
          points: ["多级页表", "分段", "段页式"],
          questions: ["offset", "lookup", "table-walk"],
        },
        {
          title: "请求分页",
          lesson: "demand",
          practice: "demand.practice",
          points: ["写时复制"],
          questions: ["first-read", "kind", "effective"],
        },
        {
          title: "页面置换",
          lesson: "replacement",
          practice: "replacement.practice",
          points: [],
          questions: ["fifo-victim", "oldest", "empty", "future", "tell-difference"],
        },
        {
          title: "页框分配与抖动",
          lesson: "allotment",
          practice: "allotment.practice",
          points: ["内存映射文件"],
          questions: ["loop", "window", "one-more"],
        },
      ],
    },
    {
      title: "文件管理",
      sections: [
        { title: "文件", points: ["文件与属性", "打开文件表", "逻辑结构", "文件保护"] },
        { title: "目录", points: ["目录项与索引节点", "树形目录", "硬链接与软链接"] },
        { title: "文件的实现", points: ["连续分配", "链接分配", "索引分配", "混合索引"] },
        { title: "空闲空间与文件系统", points: ["位图", "成组链接", "虚拟文件系统", "日志文件系统"] },
      ],
    },
    {
      title: "输入输出",
      sections: [
        { title: "设备与控制方式", points: ["设备控制器", "轮询", "中断驱动", "直接存储器访问"] },
        { title: "输入输出软件", points: ["软件层次", "设备独立性", "缓冲区", "假脱机"] },
        { title: "磁盘", points: ["一次读写要多久", "先来先服务", "最短寻道优先", "扫描与循环扫描", "固态硬盘"] },
      ],
    },
  ],
  [
    { id: "chapter-3", title: "第 3 章测验", questions: ["lookup", "absent", "empty", "fifo-victim", "oldest", "window"] },
    {
      id: "sample",
      title: "综合真题（示例）",
      note: "这一套是样张拼的，不是真的考题。",
      questions: ["translate", "fifo-hit", "lru-hit", "belady-any", "clock-zero"],
    },
  ],
);

const binary = build("binary", "二进制入门", [
  {
    title: "二进制",
    sections: [
      {
        title: "位权",
        lesson: "binary",
        practice: "binary.practice",
        points: [],
      },
    ],
  },
]);

// Only there to be imported, and to show how a long name sits on a cover.
const structures = build("structures", "数据结构与算法分析", [
  { title: "线性表", sections: [{ title: "顺序表与链表", points: ["顺序表", "单链表", "双链表"] }] },
  { title: "树", sections: [{ title: "二叉树", points: ["遍历", "二叉搜索树", "平衡二叉树"] }] },
]);

// Comes with the app, so that whoever has no book yet can see what learning here is like.
// A book like any other: it can be removed.
export const starter = { ...build("halving", "二分查找", [
  {
    title: "猜数字",
    sections: [{ title: "二分查找", lesson: "halving", practice: "halving.practice", points: [], questions: ["halve-next", "halve-count"] }],
  },
]), cover: starterCover };

export const books: Book[] = [{ ...system, cover: systemCover }, binary, structures, starter];

// The specimen opens in the middle of the book, where a real reader would be:
// everything before page replacement is finished, some days ago, and one question
// is not yet known.
function midway(today: number): Progress {
  const steps = stepsOf(books[0]);
  const at = steps.findIndex((s) => s.id === "why");
  const done = steps.slice(0, at).map((s) => s.id);
  return {
    ...blank(),
    done,
    last: done.at(-1),
    memory: Object.fromEntries(done.map((id) => [id, review(undefined, true, today - 3)])),
    said: { translation: "unknown" },
    knew: { translate: true, offset: true, lookup: false },
    order: ["translate", "offset", "lookup"],
  };
}

// As if from a second device, which got further some days ago.
export function further(today: number): Backup {
  const [os, binary] = books;
  const first = stepsOf(binary).filter(isPoint)[0];
  const now = midway(today);
  const on = stepsOf(os).filter(isPoint).filter((s) => s.id === "why" || s.id === "fifo").map((s) => s.id);
  const learnt = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, review(undefined, true, today - 3)]));
  return {
    day: today - 3,
    books: [os, binary],
    progress: {
      [os.id]: { ...now, done: [...now.done, ...on], last: on.at(-1), memory: { ...now.memory, ...learnt(on) } },
      [binary.id]: { ...blank(), done: [first.id], last: first.id, memory: learnt([first.id]), place: stepsOf(binary).filter(isPoint)[1]?.title },
    },
  };
}

/** The flow on these courses. Nothing in it is saved. */
export const sampleFlow = (start: "midway" | "empty" | "first" = "midway", clock: () => number = Date.now, doors?: Doors) =>
  createFlow(
    {
      books,
      shelf: start === "first" ? [starter.id] : [books[0].id, books[1].id],
      starter: starter.id,
      first: start === "first",
      progress: start === "midway" ? { [books[0].id]: midway(dayOf(clock())) } : {},
      host: stand(() => further(dayOf(clock())), doors),
    },
    clock,
  );
