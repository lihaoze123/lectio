import { expect, open, test } from "nsh/test";

test("按下时变成不可用，松手仍弹回原处", async () => {
  const app = await open("./Press.probe.tsx", { locale: "zh-CN", width: 300, height: 300, platform: "linux" });
  await app.press("b");
  await app.waitUntil(() => app.texts("at").join("") !== "");
  expect(Math.abs(Number(app.texts("at").join("")))).toBeLessThan(0.05);
});
