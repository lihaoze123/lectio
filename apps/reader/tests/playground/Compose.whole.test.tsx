import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";
import { act } from "../../src/ui/design/motion";
import { course } from "../../src/compose/blocks";
import { t } from "../../src/ui/design/theme";
import { start, even, right } from "./compose";

test("讲义停不下来时应用照常，保留最后的画面，可以重新开始", async () => {
  const app = await open("./Broken.fixture.tsx", { locale: "zh-CN", width: 800, height: 600 });
  await app.press("加一");
  await app.waitFor("数到 1");
  await app.press("停不下来");
  await app.waitFor("stuck-broken");
  await app.waitFor("数到 1");
  await app.press("加一");
  await app.waitFor("数到 1");
  await app.press("stuck-restart");
  await app.waitFor("数到 0");
  await app.press("加一");
  await app.waitFor("数到 1");
});

for (const width of [1120, 320])
  test(`${width} 宽时整节读得完，步进、数目和三道题都对得上，也不越界`, async () => {
    const app = await start("whole", width);
    const name = (id: string) => app.accessibility(id)?.name ?? "";
    // Shown among the paragraphs it is only read. On the board it leads somewhere.
    expect(name("whole-sequence-4")).not.toContain("点");
    for (let i = 0; i < 9; i++) await app.press("fifo-steps-next");
    await app.waitFor("读 5，已经在内存里，先后不变");
    const note = (id: string) => app.texts(id + "-note").join("");
    await app.waitUntil(() => note("fifo-blocks") === "命中，共缺 9 次");
    await app.press("fifo-visits-4");
    await app.waitFor("读 4，缺页，换出最早装入的 1");
    for (let i = 0; i < 3; i++) await app.press("belady-steps-next");
    await app.waitUntil(() => note("belady-frames4") === "缺页，共缺 7 次");
    for (let i = 0; i < 3; i++) await app.press("belady-steps-next");
    await app.waitUntil(() => note("belady-frames4") === "缺页，共缺 10 次");
    expect(note("belady-frames3")).toBe("命中，共缺 9 次");
    for (const id of ["belady-frames3", "belady-frames4"]) expect(right(app.layout(id)!)).toBeLessThanOrEqual(width);
    for (const task of lessons.replacement.manifest.questions) {
      const kind = task.name === "victim" ? "blocks-" : task.name === "next" ? "sequence-" : "table-";
      for (const id of task.answer!) {
        const part = task.name + "-" + kind + id;
        expect(right(app.layout(part)!)).toBeLessThanOrEqual(width);
        await app.press(part);
      }
      await app.press(task.name + "-check");
      expect(app.texts(task.name + "-status")).toEqual([task.right]);
    }
  });

test("一排方块怎么变成下一排：先来的等着，最左边的被挤出去，其余依次左移，新的落进空位", () => {
  const { pose, lasts, lands } = course(["1", "2", "3"], ["2", "3", "4"]);
  const [come, half, end] = [act.come, (act.come + lands!) / 2, lasts];
  // Nobody moves before the new one stands beside the row.
  expect(pose("4", come * 0.9).side).toBe(1);
  expect(pose("4", come * 0.9).seen).toBe(1);
  for (const [i, id] of ["1", "2", "3"].entries()) expect(pose(id, come * 0.9).x).toBe(i);
  expect(pose("1", half).x).toBeLessThan(0);
  expect(1 - pose("2", half).x).toBeGreaterThan(2 - pose("3", half).x);
  expect(pose("4", half).side).toBe(1);
  expect(pose("1", end).seen).toBe(0);
  for (const [i, id] of ["2", "3", "4"].entries()) expect(Math.abs(pose(id, end).x + pose(id, end).side - i) < 0.02).toBe(true);
  // One that was there already jumps in its place, and nothing else stirs.
  const hit = course(["1", "2", "3"], ["1", "2", "3"], "2");
  expect(hit.pose("2", act.hop / 2).up).toBeGreaterThan(0.2);
  expect(hit.pose("2", hit.lasts).up).toBe(0);
  expect(hit.pose("1", act.hop / 2).up).toBe(0);
  // In a stack the last one goes, and the rest have no reason to move.
  expect(course(["1", "2"], ["1"]).pose("1", 200).x).toBe(0);
  expect(course(["1", "2"], ["1"]).pose("2", 300).up).toBeGreaterThan(0);
});

test("两排并着时先演命中的，缺页的次数等新块落位才加", async () => {
  const app = await start("whole");
  const notes = () => ["belady-frames3-note", "belady-frames4-note"].map((id) => app.texts(id).join(""));
  const bar = app.layout("belady-steps-bar-scrub")!;
  const to = (u: number) => app.drag("belady-steps-bar-scrub", { x: ((u - 3) * (bar.width - 24)) / 6, y: 0 });
  await to(1.08);
  expect(notes()).toEqual(["缺页，共缺 7 次", "缺页，共缺 5 次"]);
  await to(1.4);
  expect(notes()).toEqual(["命中，共缺 7 次", "缺页，共缺 5 次"]);
  await to(1.95);
  expect(notes()).toEqual(["命中，共缺 7 次", "缺页，共缺 6 次"]);
});

test("进度条能停在一步的半路，再按下一步先把这一步走完，播放从这里接着走", async () => {
  const app = await start("whole");
  const told = () => app.texts("fifo-steps-label")[0];
  const step = app.layout("fifo-steps-bar-scrub")!;
  const to = (u: number) => app.drag("fifo-steps-bar-scrub", { x: ((u - 5.5) * (step.width - 24)) / 11, y: 0 });
  await to(3.55);
  expect(told()).toBe("读 1，缺页，换出最早装入的 2");
  await app.press("fifo-steps-next");
  expect(told()).toBe("读 1，缺页，换出最早装入的 2");
  await app.press("fifo-steps-next");
  expect(told()).toBe("读 2，缺页，换出最早装入的 3");
  await app.press("fifo-steps-prev");
  await app.press("fifo-steps-prev");
  expect(told()).toBe("读 4，缺页，换出最早装入的 1");
  for (let i = 0; i < 4; i++) await app.press("fifo-steps-next");
  await app.waitUntil(() => app.texts("fifo-blocks-note").join("") === "命中，共缺 7 次");
  expect(told()).toBe("读 1，已经在内存里，先后不变");
  await app.press("fifo-steps-play");
  await app.waitFor("读 2，已经在内存里，先后不变");
  await app.press("fifo-steps-play");
  expect(app.accessibility("fifo-steps-play")?.name).toBe("播放");
  await app.press("fifo-visits-4");
  await app.waitUntil(() => told() === "读 4，缺页，换出最早装入的 1");
});

for (const width of [1120, 320])
  test(`${width} 宽时公式、插图和出处都在，出处就地打开，两道题做得对`, async () => {
    const app = await start("paging", width);
    const said = lessons.paging.manifest;
    const count = (id: string) => app.layout(id) !== undefined;
    for (const node of ["drawing", "larger", "unknown"]) expect(count(node) || count("paging-" + node)).toBe(true);
    // A formula is read as words, and keeps to the column.
    expect(app.texts("paging").join("")).not.toContain("$");
    await app.press("cite-2");
    await app.waitFor("cite-note");
    expect(app.texts("cite-note").join("")).toContain("快表的基本做法");
    expect(right(app.layout("cite-note")!)).toBeLessThanOrEqual(width);
    await app.keyboard.press("Escape");
    await app.waitUntil(() => !app.texts().join("").includes("快表的基本做法"));
    const [larger, unknown] = said.questions;
    for (const [i, blank] of larger.blanks!.entries()) await app.type("larger-blank-" + i, blank.answer);
    await app.press("larger-check");
    expect(app.texts("larger-status")).toEqual([larger.right]);
    await app.press("unknown-option-1");
    await app.press("unknown-check");
    expect(app.texts("unknown-status")).toEqual([unknown.right]);
  });

test("正文里的图、教具和小节各留各的空", async () => {
  const app = await start("whole");
  // A long lesson comes from the top down.
  await app.waitFor("多给一个页框，反而更糟");
  const box = (id: string) => app.layout(id)!;
  const under = (a: string, b: string) => box(b).y - box(a).y - box(a).height;
  // The space around a tool is the same wherever two of them are looked at.
  const [figure, tool, section] = [t.gap.block, t.pilot.gap.tool, t.pilot.gap.section];
  expect(figure < tool && tool < section).toBe(true);
  const heading = app.layout("多给一个页框，反而更糟")!;
  expect(heading.y - box("victim").y - box("victim").height).toBeGreaterThanOrEqual(section);
  const before = app.layout(even("给程序 3 个页框，前三次正好填满。从第 4 次开始，每装入一页都要先换出一页。"))!;
  expect(box("fifo").y - before.y - before.height).toBe(tool);
  expect(under("fifo", "victim")).toBeGreaterThan(tool * 2);
});

test("文字选项、写一写和填错的反馈，放进讲义里也能用，还能再试一次", async () => {
  const app = await open("./Asked.fixture.tsx", { locale: "zh-CN", width: 800, height: 3000 });
  await app.press("belady-any-option-0");
  await app.press("belady-any-check");
  await app.waitFor("讲义里那串访问就变多了。");
  // Trying again would mean nothing if the answer were shown now.
  expect(app.accessibility("belady-any-option-2")?.name).not.toContain("正确");
  await app.press("belady-any-check");
  await app.press("belady-any-option-2");
  await app.press("belady-any-check");
  await app.waitFor("多数访问序列会因为页框变多而少缺页，但 FIFO 不保证这一点。");
  await app.type("tell-difference-text", "看的时间不一样");
  await app.press("tell-difference-check");
  expect(app.texts("tell-difference-status").join("")).toContain("参考说法");
  await app.type("lookup-blank-0", "12308");
  await app.press("lookup-check");
  expect(app.texts("lookup-status").join("")).toContain("应该换成页框号");
});
