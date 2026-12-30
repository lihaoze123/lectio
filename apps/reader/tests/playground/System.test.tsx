import { expect, open, test } from "nsh/test";

for (const width of [1120, 390])
  test(`${width} 宽时回应、就位、落定和完成都能在一页里试和重播`, async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 900, platform: "linux" });
    await app.waitFor("playground");
    if (width < 1048) {
      await app.keyboard.press("mod+b");
      await app.waitFor("nav-motion");
    }
    await app.press("nav-motion");
    const to = async (id: string) => void (await app.scroll("specimen-scroll", app.layout(id)!.y - 120).catch(() => {}));
    await app.waitFor("lively-press");
    await to("lively-tabs");
    await app.press("lively-tab-practice");
    expect(app.accessibility("lively-tab-practice")?.selected).toBe(true);
    await to("lively-way");
    const name = () => app.accessibility("step-why")?.name;
    for (let i = 0; i < 3; i++) await app.press("lively-finish");
    await app.waitFor("从头再来");
    expect(name()).toContain("已完成");
    await app.press("lively-finish");
    await app.waitFor("学完这一个");
    expect(name()).toContain("现在学这里");
    await to("lively-option");
    await app.press("lively-choice-0");
    await app.press("lively-check");
    await app.waitFor("答对了");
    await to("lively-cube");
    await app.press("lively-block-3");
    await app.press("lively-cube-check");
    expect(app.accessibility("lively-block-3")?.name).toBe("第 3 页，正确");
    await to("lively-results");
    await app.press("lively-again");
    expect(app.count("lively-results")).toBe(1);
  }, 40000);
