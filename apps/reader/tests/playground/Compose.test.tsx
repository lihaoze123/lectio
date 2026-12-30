import { expect, test } from "nsh/test";
import { start, even, right, contents, uses, taskOf, kindOf } from "./compose";

for (const width of [1120, 320])
  test(`${width} 宽时三份内容配四种做法，都能做对，也不越界`, async () => {
    const app = await start("ready", width);
    for (const [c, content] of contents.entries()) {
      await app.press("ready-content-" + c);
      for (const [u, use] of uses.entries()) {
        await app.press("ready-use-" + u);
        const task = taskOf(content + "-" + use);
        await app.waitFor("ready-scene >> " + task.label);
        for (const id of [...(task.answer ?? []), ...(task.among ?? [])])
          expect(right(app.layout("question-" + kindOf[content] + "-" + id)!)).toBeLessThanOrEqual(width);
        if (use === "mark" || use === "pick")
          for (const id of task.answer!) await app.press("question-" + kindOf[content] + "-" + id);
        if (use === "fill")
          for (const [i, blank] of task.blanks!.entries()) await app.type("question-blank-" + i, blank.answer);
        const times = use === "reveal" ? task.among!.length : 1;
        for (let i = 0; i < times; i++) await app.press("question-check");
        expect(app.texts("question-status")).toEqual([task.right]);
      }
    }
  });

test("做错时分别指出多标和漏标，再试一次保留原来的标记", async () => {
  const app = await start("ready");
  const name = (id: string) => app.accessibility("question-code-" + id)?.name ?? "";
  await app.press("question-code-walk");
  await app.press("question-code-keep");
  expect(name("walk")).toContain("已标记");
  await app.press("question-check");
  expect(name("walk")).toContain("正确");
  expect(name("keep")).toContain("不对");
  expect(name("read")).toContain("漏了");
  expect(app.enabled("question-code-read")).toBe(false);
  await app.press("question-check");
  expect(name("walk")).toContain("已标记");
  expect(name("read")).not.toContain("漏了");
});

test("访问序列里的空和旁边的格子一样大，不互相压住", async () => {
  const app = await start("ready");
  await app.press("ready-content-2");
  await app.press("ready-use-2");
  const [given, first, second] = ["question-sequence-4", "question-blank-0", "question-blank-1"].map((id) => app.layout(id)!);
  for (const blank of [first, second]) expect([blank.y, blank.width, blank.height]).toEqual([given.y, given.width, given.height]);
  expect(second.x - first.x).toBe(first.x - given.x);
});

test("点选只留一处，选错时不透露正确的那处", async () => {
  const app = await start("ready");
  await app.press("ready-use-1");
  await app.press("question-code-find");
  await app.press("question-code-offset");
  expect(app.accessibility("question-code-find")?.name).not.toContain("已选中");
  await app.press("question-check");
  expect(app.accessibility("question-code-offset")?.name).toContain("不对");
  expect(app.accessibility("question-code-2")?.name).not.toMatch(/正确|漏了/);
});

test("遮着的部位读屏听不到内容，点一下只揭开这一处", async () => {
  const app = await start("ready");
  await app.press("ready-use-3");
  const name = (id: string) => app.accessibility("question-code-" + id)?.name ?? "";
  expect(name("walk")).toBe("第 6 行，遮着");
  await app.press("question-code-keep");
  expect(name("keep")).toContain("tlb_add");
  expect(name("walk")).toBe("第 6 行，遮着");
  await app.press("question-check");
  expect(name("walk")).toContain("page_table");
});

test("正文、步进、代码和图共用同一步，命中时跳过页表", async () => {
  const app = await start("linked");
  const lit = (id: string) => !!app.accessibility("lookup-" + id)?.name?.includes("正看到这里");
  expect([lit("load-find"), lit("path-tlb")]).toEqual([true, true]);
  await app.press("lookup-steps-next");
  expect([lit("load-walk"), lit("path-table"), lit("load-find")]).toEqual([true, true, false]);
  await app.press("lookup-path-data");
  expect([lit("load-read"), lit("path-data")]).toEqual([true, true]);
  await app.waitFor(even("走到了终点，一共 201 纳秒，比命中多了一次读页表。"));
  // The step a hit does not have is skipped both ways.
  await app.press("lookup-choose-0");
  await app.waitFor(even("走到了终点，一共 101 纳秒。"));
  await app.press("lookup-steps-prev");
  expect(lit("load-find")).toBe(true);
  // On a hit the page table leads nowhere, so it is as still as printed text.
  expect(app.accessibility("lookup-load-walk")?.name).not.toContain("第 6 行");
  await app.press("lookup-choose-1");
  await app.press("lookup-load-walk");
  expect([lit("load-walk"), lit("path-table")]).toEqual([true, true]);
  await app.press("lookup-choose-0");
  expect(lit("load-read")).toBe(true);
});

test("同一张图换一种用法，答对后才出现下一段，重试时收起", async () => {
  const app = await start("linked");
  // The source below holds the same words, so only the scene is read.
  const next = "linked-scene >> 所以快表命中得越多，平均就越接近只访问一次内存。这一段在你答对以后才出现。";
  // The walk above is at the page table. The question must not show it.
  await app.press("lookup-steps-next");
  expect(app.accessibility("lookup-path-table")?.name).toContain("正看到这里");
  expect(app.accessibility("where-path-table")?.name).not.toContain("正看到这里");
  await app.press("where-path-table");
  await app.press("where-check");
  expect(app.shows(next)).toBe(false);
  await app.press("where-check");
  await app.press("where-path-data");
  await app.press("where-check");
  await app.waitFor(next);
  await app.press("where-check");
  await app.waitFor(next, { state: "gone" });
});

test("选错时说的是选错的那一处，几处都错时说最先点的", async () => {
  const app = await start("ready");
  const notes = taskOf("load-mark").notes!;
  await app.press("question-code-keep");
  await app.press("question-code-find");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([notes.keep]);
  await app.press("question-check");
  await app.press("question-code-keep");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([notes.find]);
  await app.press("question-check");
  await app.press("question-code-find");
  await app.press("question-code-2");
  await app.press("question-check");
  expect(app.texts("question-status")).toEqual([taskOf("load-mark").wrong]);
});

test("自写的圆盘直接用现成的点选和步进", async () => {
  const app = await start("own", 320);
  expect(app.shows("walk")).toBe(false);
  await app.press("guess-7");
  await app.press("guess-check");
  await app.waitFor("walk-steps-next");
  await app.waitFor("walk >> label:指针指着第 3 页");
  await app.press("walk-steps-next");
  await app.press("walk-steps-next");
  await app.waitFor("walk >> label:指针指着第 7 页");
  expect(app.enabled("walk-steps-next")).toBe(false);
});
