// Whatever can light up keeps off the edge of the window, of what it lies in, and of its neighbour.
// Colors at rest hide this: a wash shows only under the pointer, so it is measured, not looked at.
import { expect, open, test, type App, type LayoutTreeNode } from "nsh/test";

type Box = { id: string; role: string; x: number; y: number; r: number; b: number; scrolls: boolean };
const roles = new Set(["button", "radio", "checkbox", "menuitem", "tab", "link", "switch"]);
const edge = 8;
const slit = 4;

function boxes(app: App) {
  const out: Box[] = [];
  const walk = (n: LayoutTreeNode, scrolls: boolean) => {
    if (n.hidden) return;
    const { x, y, width, height } = n.frame;
    const role = n.testID && width > 0 && height > 0 ? app.accessibility(n.testID)?.role : undefined;
    if (role && roles.has(role)) out.push({ id: n.testID!, role, x, y, r: x + width, b: y + height, scrolls });
    n.children.forEach((c) => walk(c, scrolls || /scroll|list/i.test(n.type)));
  };
  app.layoutTree().forEach((n) => walk(n, false));
  return out;
}

// Joined on purpose: the parts of one choice, the lines of a system menu.
// Of a tile and of a step only the block lights up, and it stands clear.
const joined = (a: Box, b: Box) =>
  (a.role === "radio" && b.role === "radio") || (a.role === "menuitem" && b.role === "menuitem");
const block = (b: Box) => /^(learn|step)-/.test(b.id);

function tight(app: App, width: number, height: number, only?: RegExp) {
  const list = boxes(app).filter((b) => !block(b) && (!only || only.test(b.id)));
  const found: string[] = [];
  const near = (d: number, least: number) => d >= 0 && d < least - 0.5;
  for (const a of list) {
    const sides = { 左: a.x, 右: width - a.r, ...(a.scrolls ? {} : { 上: a.y, 下: height - a.b }) };
    for (const [side, d] of Object.entries(sides)) if (near(d, edge)) found.push(a.id + " 离窗口" + side + "边 " + d);
  }
  list.forEach((a, i) =>
    list.slice(i + 1).forEach((b) => {
      const dx = Math.max(a.x, b.x) - Math.min(a.r, b.r);
      const dy = Math.max(a.y, b.y) - Math.min(a.b, b.b);
      if (dx < 0 && dy < 0) {
        const [out, inn] = (a.r - a.x) * (a.b - a.y) >= (b.r - b.x) * (b.b - b.y) ? [a, b] : [b, a];
        const d = Math.min(inn.x - out.x, inn.y - out.y, out.r - inn.r, out.b - inn.b);
        if (near(d, edge)) found.push(inn.id + " 离外面的 " + out.id + " " + d);
      } else if (!joined(a, b) && a.scrolls === b.scrolls && Math.min(dx, dy) < 0 && near(Math.max(dx, dy), slit))
        found.push(a.id + " 和 " + b.id + " 相隔 " + Math.max(dx, dy));
    }),
  );
  return found;
}

for (const [name, width, height] of [["手机", 390, 844], ["平板竖屏", 820, 1180], ["平板横屏", 1180, 820], ["桌面", 1280, 860]] as const)
  test("能点的东西都留了气口，" + name, async () => {
    const app = await open("../../playground/" + (name === "桌面" ? "Flow" : "Handheld") + ".tsx", { locale: "zh-CN", width, height, platform: "linux", reducedMotion: true });
    const found: string[] = [];
    // What lies over a page is measured alone, not against the page under it.
    const look = (page: string, only?: RegExp) => found.push(...tight(app, width, height, only).map((s) => page + "：" + s));
    const shut = async (by: string, gone: string) => {
      await app.press(app.shows("panel-close") ? "panel-close" : by);
      await app.waitUntil(() => !app.shows(gone));
    };
    await app.waitFor("step-why");
    look("地图");
    await app.press("where");
    await app.waitFor("contents");
    look("目录", /^(chapter|section|panel)-/);
    await shut("where", "contents");
    await app.press("book-name");
    await app.waitFor("book-binary");
    look("换书", /^(book-(os|binary)|import|panel-.*)$/);
    await shut("book-name", "book-binary");
    await app.press("open-search");
    await app.waitFor("search-field");
    await app.type("search-field", "页");
    await app.waitFor("search-field-clear");
    look("查找");
    // The box is no button. Its field is as tall as it is.
    const box = app.layout("search-field")!, clear = app.layout("search-field-clear")!;
    expect(clear.y - box.y >= edge).toBe(true);
    expect(box.y >= edge).toBe(true);
    await app.press("search-back");
    await app.waitFor("learn");
    await app.press("tab-shelf");
    await app.waitFor("shelf");
    look("书架");
    await app.press("more-os");
    await app.waitFor("remove");
    look("书的操作", /^(export|panel)-|^(clear|remove)$/);
    await app.press("remove");
    await app.waitFor("ask-also");
    look("移除", /^ask-/);
    await app.press("ask-no");
    await app.waitUntil(() => !app.shows("ask-no"));
    const side = app.shows("flow-rail");
    if (side) {
      await app.press("settings");
      await app.waitFor("settings-page");
      look("设置");
    }
    await app.press("tab-practice");
    await app.waitFor("practice");
    look("练习");
    await app.press("chapter-2");
    await app.waitFor("chapter");
    look("一章");
    await app.press("chapter-start");
    await app.waitFor("drill");
    look("做题");
    await app.press("give-up");
    await app.waitFor("reason");
    look("答案");
    await app.press("drill-close");
    await app.press("chapter-back");
    await app.waitFor("practice");
    await app.press("set-chapter-3");
    await app.waitFor("set-intro");
    look("题集");
    await app.press("set-back");
    await app.press("tab-learn");
    await app.press("continue");
    await app.waitFor("paper");
    look("讲义");
    if (app.shows("point-contents")) {
      await app.press("point-contents");
      await app.waitFor("near-why");
      if (side) {
        look("展开的目录");
        await app.press("rail-hide");
        await app.waitUntil(() => !app.shows("near-why"));
      } else {
        look("小节的内容", /^(near|panel)-/);
        await shut("point-contents", "near-why");
      }
      await app.press("point-looks");
      await app.waitFor("size-0");
      look("文字和外观", /^(size|scheme|panel)-/);
      await shut("point-looks", "size-0");
    }
    await app.press("point-back");
    await app.waitFor("learn");
    await app.press(side ? "settings" : "tab-shelf");
    await app.press("anew");
    await app.waitFor("welcome");
    for (const title of ["欢迎使用 Lectio", "选择外观", "选择文字大小", "选择第一门课"]) {
      await app.waitFor(title);
      look(title);
      if (app.shows("welcome-next")) await app.press("welcome-next");
    }
    expect(found.join("\n")).toBe("");
  });
