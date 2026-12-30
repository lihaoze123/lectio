import { open, test } from "nsh/test";

for (const width of [390, 1100])
  test(`${width} 宽时，控件页的菜单、面板和确认都能打开和关上`, async () => {
    const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 844, reducedMotion: true });
    if (width < 600) {
      await app.press("nav-open");
      await app.waitFor("nav-controls");
    }
    await app.press("nav-controls");
    await app.waitFor("control-primary");
    const gone = (id: string) => app.waitUntil(() => app.count(id) === 0);
    await app.press("control-menu");
    await app.waitFor("control-export");
    await app.keyboard.press("escape");
    await gone("control-export");
    await app.press("control-panel");
    await app.waitFor("control-panel-row");
    await app.press("panel-close");
    await gone("control-panel-row");
    await app.press("control-ask");
    await app.press("ask-also");
    await app.waitFor("进度和做题记录都会清空，不能恢复。");
    await app.press("ask-no");
    await gone("ask-no");
  });
