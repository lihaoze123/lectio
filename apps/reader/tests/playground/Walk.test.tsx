import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";

// One lesson more and Compose.test.tsx would have too many open at once.
for (const width of [1120, 320])
  test(`${width} 宽时走一遍：走完才判，停在第一步错的地方，从那里重做`, async () => {
    const app = await open("../../Playground.tsx", { width, height: 1500, platform: "linux" });
    if (width < 1048) {
      await app.keyboard.press("mod+b");
      await app.waitFor("nav-moves");
    }
    await app.press("nav-moves");
    await app.waitFor("walk-check");
    const { right } = lessons.moves.manifest.questions.find((q) => q.name === "walk")!;
    const go = async (...ids: (string | number)[]) => {
      for (const id of ids) await app.press("walk-" + id);
    };
    const going = () => app.texts("walk-going").join("");
    // The empty frames may be filled in any order.
    await go("空2", "空0");
    expect(going()).toBe("第 3 步，共 8 步");
    await app.press("walk-back");
    expect(going()).toBe("第 2 步，共 8 步");
    expect(app.accessibility("walk-空0")!.name).toContain("空页框");
    expect(app.enabled("walk-check")).toBe(false);
    // For 6 the page 5 is put out, as LRU would.
    await go("空0", "空1", 2, 5, 2, 3, 5);
    expect(going()).toBe("走完了，共 8 步");
    expect(app.enabled("walk-2")).toBe(false);
    const check = app.layout("walk-check")!;
    expect(check.x + check.width).toBeLessThanOrEqual(width);
    await app.press("walk-check");
    expect(app.texts("walk-status")).toEqual(["前 4 步都对，第 5 步不对。LRU 会这样选。FIFO 只看谁最早装入。"]);
    expect(app.accessibility("walk-5")!.name).toContain("不对");
    expect(app.accessibility("walk-2")!.name).not.toContain("正确");
    await app.press("walk-check");
    expect(going()).toBe("第 5 步，共 8 步");
    await go(2, 5, 5, 3);
    await app.press("walk-check");
    expect(app.texts("walk-status")).toEqual([right]);
  });
