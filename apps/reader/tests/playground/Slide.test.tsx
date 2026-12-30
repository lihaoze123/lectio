import { expect, open, test, type App } from "nsh/test";

// The finger goes down in the middle of one choice. Where it goes is told from there.
const from = (app: App, start: string) => {
  const box = app.layout(start)!;
  const middle = (id: string) => {
    const b = app.layout(id)!;
    return { x: b.x + b.width / 2 - box.x, y: b.y + b.height / 2 - box.y };
  };
  const one = (action: object) => app.touch([{ id: 1, actions: [action as { type: "move" }] }]);
  let at = middle(start);
  return {
    down: () => one({ type: "down", target: start }),
    async to(id: string, off = { x: 0, y: 0 }) {
      const [a, b] = [at, middle(id)];
      at = { x: b.x + off.x, y: b.y + off.y };
      for (const k of [0.25, 0.5, 0.75, 1]) await one({ type: "move", position: { x: a.x + (at.x - a.x) * k, y: a.y + (at.y - a.y) * k } });
    },
    end: (type: "up" | "cancel" = "up") => one({ type }),
  };
};
const on = (app: App, id: string) => app.accessibility(id)?.selected === true;

for (const [name, width, height, away] of [["底栏", 390, 844, { x: 0, y: -120 }], ["窄栏", 1180, 820, { x: 160, y: 0 }]] as const)
  test(name + "按住滑动，松手才换页，移开就取消", async () => {
    const app = await open("../../playground/Handheld.tsx", { locale: "zh-CN", width, height, platform: "android", reducedMotion: true });
    await app.waitFor("tab-learn");
    // A tablet has the side bar until the reader asks for the narrow one.
    if (name === "窄栏") {
      await app.press("settings");
      await app.press("nav-1");
      await app.press("tab-learn");
    }
    const learning = () => app.count("learn") > 0;
    expect(learning()).toBe(true);

    const cancelled = from(app, "tab-learn");
    await cancelled.down();
    await cancelled.to("tab-shelf");
    expect(on(app, "tab-shelf")).toBe(true);
    expect(learning()).toBe(true);
    await cancelled.to("tab-shelf", away);
    expect(on(app, "tab-learn")).toBe(true);
    await cancelled.end();
    expect(on(app, "tab-learn")).toBe(true);
    expect(learning()).toBe(true);

    const stopped = from(app, "tab-learn");
    await stopped.down();
    await stopped.to("tab-practice");
    await stopped.end("cancel");
    expect(on(app, "tab-learn")).toBe(true);
    expect(learning()).toBe(true);

    const back = from(app, "tab-learn");
    await back.down();
    await back.to("tab-practice");
    await back.to("tab-practice", away);
    expect(on(app, "tab-learn")).toBe(true);
    await back.to("tab-practice");
    expect(on(app, "tab-practice")).toBe(true);
    await back.end();
    await app.waitUntil(() => !learning());
    expect(on(app, "tab-practice")).toBe(true);

    // It may start on another one than the current.
    const other = from(app, "tab-shelf");
    await other.down();
    await other.to("tab-learn");
    await other.end();
    await app.waitUntil(learning);
    await app.press("tab-practice");
    await app.waitUntil(() => !learning());
    expect(on(app, "tab-practice")).toBe(true);
  });

test("分段选择按住滑动，松手才生效", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1100, height: 900, reducedMotion: true });
  await app.press("nav-controls");
  await app.waitFor("control-segmented-0");
  await app.scroll("specimen-scroll", app.layout("control-segmented-0")!.y - 300);
  const checked = (i: number) => app.accessibility("control-segmented-" + i)?.checked === "true";
  const start = [0, 1, 2].findIndex(checked);
  const end = start === 2 ? 0 : 2;
  const hand = from(app, "control-segmented-" + start);
  await hand.down();
  await hand.to("control-segmented-" + end);
  expect(checked(start)).toBe(true);
  await hand.end();
  expect(checked(end)).toBe(true);
  await app.press("control-segmented-1");
  expect(checked(1)).toBe(true);
});
