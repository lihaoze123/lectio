// Book, chapter, section, point. The outline of the operating systems book has
// the size of a real one, so finding the way is tested at full length. Points
// without a lesson are titles only, and say so.
import systemCover from "./system.svg";
import starterCover from "./halving.svg";
import { lessons } from "../compose/lessons.generated";
import { quizzes, type Quiz } from "./quizzes";
import { tr } from "../../src/ui/words";

export type Point = {
  kind: "point";
  id: string;
  title: string;
  goal: string;
  aliases: string;
  // The lesson of its section, and the heading there under which it is taught.
  lesson?: string;
  part: string;
  // The file with the questions of its section.
  practice?: string;
  chapter: number;
  section: string;
};
export type Drill = { kind: "drill"; id: string; title: string; questions: string[]; chapter: number; section: string };
export type Step = Point | Drill;
export type Section = { id: string; number: string; title: string; chapter: number; steps: Step[] };
export type Chapter = { title: string; sections: Section[] };
// Without a picture from its author, a book gets a cover drawn by the app.
export type Book = { id: string; title: string; cover?: typeof systemCover; chapters: Chapter[]; sets: Exam[] };
// Made by the author as a whole, and done as one.
export type Exam = { id: string; title: string; note?: string; questions: string[] };

// A section has one lesson, which names its points. The ones listed here are not written yet.
type Source = { title: string; lesson?: string; practice?: string; points: string[]; questions?: string[] };

function build(id: string, title: string, chapters: { title: string; sections: Source[] }[], sets: Exam[] = []): Book {
  return {
    id,
    title,
    sets,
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
export const sectionsOf = (book: Book) => book.chapters.flatMap((c) => c.sections);
export const stepsOf = (book: Book) => sectionsOf(book).flatMap((s) => s.steps);
// A title alone cannot be opened.
export const written = (step: Step) => (step.kind === "point" ? !!step.lesson : step.questions.length > 0);
export const isPoint = (step: Step): step is Point => step.kind === "point";
// A question names its point by the heading it was written under.
export const teaches = (step: Step, quiz: Quiz): step is Point =>
  isPoint(step) && step.practice === quiz.file && (step.part || step.title) === quiz.task.under;
