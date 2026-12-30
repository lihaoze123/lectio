import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";

// One lesson more and Compose.test.tsx would have too many open at once.
for (const width of [1120, 320])
  test(`${width} 宽时走一遍：走完才判，停在第一步错的地方，从那里重做`, async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 1500, platform: "linux" });
    if (width < 1048) {
      await app.keyboard.press("mod+b");
      await app.waitFor("nav-moves");
    }
    await app.press("nav-moves");
    await app.waitFor("walk-check");
    const { right } = lessons.moves.manifest.questions.find((q) => q.name === "walk")!;
    const go = async (...ids: string[]) => {
      for (const id of ids) await app.press("walk-" + id);
    };
    const going = () => app.texts("walk-going").join("");
    await go("free", "free");
    expect(going()).toBe("第 3 步，共 8 步");
    // The row follows what was chosen, and what was taken back.
    const row = () => app.accessibility("walk-queue")?.name;
    expect(row()).toBe("内存里的页，左边先走，从左到右：第 2 页、第 5 页，空 1 格");
    await app.press("walk-back");
    expect(row()).toBe("内存里的页，左边先走，从左到右：第 2 页，空 2 格");
    expect(going()).toBe("第 2 步，共 8 步");
    expect(app.enabled("walk-check")).toBe(false);
    // Read again, 2 goes to the end, as LRU would have it.
    await go("free", "free", "last", "swap", "swap", "stay", "stay");
    expect(going()).toBe("走完了，共 8 步");
    expect(app.enabled("walk-stay")).toBe(false);
    const check = app.layout("walk-check")!;
    expect(check.x + check.width).toBeLessThanOrEqual(width);
    await app.press("walk-check");
    expect(app.texts("walk-status")).toEqual(["前 3 步都对，第 4 步不对。命中不算重新装入，先后不变。移到最后是 LRU 的做法。"]);
    expect(app.accessibility("walk-last")!.name).toContain("不对");
    expect(app.accessibility("walk-stay")!.name).not.toContain("正确");
    await app.press("walk-check");
    expect(going()).toBe("第 4 步，共 8 步");
    await go("stay", "swap", "stay", "swap", "swap");
    await app.press("walk-check");
    expect(app.texts("walk-status")).toEqual([right]);
  });
