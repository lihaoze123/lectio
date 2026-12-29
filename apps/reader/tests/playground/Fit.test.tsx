import { expect, open, test, type App } from "nsh/test";

const start = async (width: number, height: number) => {
  const app = await open("../../Playground.tsx", { width, height, reducedMotion: true });
  if (width < 1000) await app.press("nav-open");
  await app.press("nav-linked");
  await app.waitFor("lookup-steps-next");
  await app.wait(100);
  return app;
};
const top = 64;
const seen = (app: App, height: number, id: string) => {
  const box = app.layout(id);
  if (!box) throw new Error(id + " 不在");
  return box.y >= top - 0.5 && box.y + box.height <= height + 0.5;
};
const tap = async (app: App, target: string) => {
  await app.press(target);
  await app.wait(50);
};
const to = async (app: App, id: string) => {
  await app.scroll("specimen-scroll", app.layout(id)!.y - top - 4);
  await app.wait(50);
};

test("一屏装得下图和几行代码时，每一步都看得到变化和按钮", async () => {
  const app = await start(390, 844);
  expect(app.count("lookup-turn-0")).toBe(0);
  // The buttons are there as soon as the board is.
  expect(seen(app, 844, "lookup-steps-next")).toBe(true);
  await to(app, "lookup-path");
  const y = app.layout("lookup-path")!.y;
  for (const line of ["find", "walk", "read"]) {
    for (const id of ["lookup-path", "lookup-load-" + line, "lookup-steps-label", "lookup-steps-next"]) expect(id + seen(app, 844, id)).toBe(id + true);
    expect(app.accessibility("lookup-load-" + line)?.selected).toBe(true);
    if (line !== "read") await tap(app, "lookup-steps-next");
    expect(app.layout("lookup-path")!.y).toBe(y);
  }
  const short = app.layout("lookup")!.height;
  await app.press("lookup-load-whole");
  expect(app.layout("lookup")!.height).toBeGreaterThan(short + 100);
  await app.scroll("specimen-scroll", 200);
  await app.press("lookup-load-whole");
  expect(app.layout("lookup")!.height).toBe(short);
  // Past the board they are gone.
  await app.scroll("specimen-scroll", 2000);
  await app.wait(50);
  expect(app.layout("lookup-steps-next")!.y).toBeLessThan(top);
});

test("更小的屏幕上图和代码轮流看，换着看时下面不动", async () => {
  const app = await start(360, 640);
  await to(app, "lookup-turn-0");
  expect(app.count("lookup-load")).toBe(0);
  for (const id of ["lookup-turn-0", "lookup-path", "lookup-steps-next"]) expect(id + seen(app, 640, id)).toBe(id + true);
  const [y, height] = [app.layout("lookup-steps-next")!.y, app.layout("lookup")!.height];
  await tap(app, "lookup-turn-1");
  expect(app.count("lookup-path")).toBe(0);
  expect(app.layout("lookup-steps-next")!.y).toBe(y);
  expect(app.layout("lookup")!.height).toBe(height);
  await tap(app, "lookup-steps-next");
  expect(seen(app, 640, "lookup-load-walk")).toBe(true);
});

test("放得下时什么都不收", async () => {
  const app = await start(820, 1180);
  for (const id of ["lookup-steps-held", "lookup-turn-0", "lookup-load-whole"]) expect(app.count(id)).toBe(0);
});
