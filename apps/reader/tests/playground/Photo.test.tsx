import { expect, open, test } from "nsh/test";

for (const width of [1120, 320])
  test(`${width} 宽时图片点开放大，放得进窗口，Escape 关上`, async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 900, platform: "linux" });
    if (width < 1048) {
      await app.keyboard.press("mod+b");
      await app.waitFor("nav-pictured");
    }
    await app.press("nav-pictured");
    const photo = "pictured-scene-photo-monitor.png";
    await app.waitFor(photo);
    const small = app.layout(photo)!;
    expect(small.x + small.width).toBeLessThanOrEqual(width);
    expect(Math.round((small.width / small.height) * 10)).toBe(40);
    await app.press(photo);
    await app.waitFor(photo + "-close");
    expect(app.layout(photo + "-view")!.width).toBeLessThanOrEqual(width);
    expect(app.enabled(photo + "-in")).toBe(true);
    await app.keyboard.press("Escape");
    for (let i = 0; i < 40 && app.layout(photo + "-close"); i++) await new Promise((r) => setTimeout(r, 25));
    expect(!!app.layout(photo + "-close")).toBe(false);
  });
