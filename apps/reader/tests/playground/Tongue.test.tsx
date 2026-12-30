// 界面语言：跟随系统，能当场换，英文界面里不留中文。
import { expect, open, test } from "nsh/test";
import { sectionsOf } from "../../playground/flow/outline";
import { books } from "../../playground/flow/samples";
import { lessons } from "../../playground/compose/lessons.generated";

const han = /\p{Script=Han}/u;
// What the author wrote is shown as it was written.
const written = JSON.stringify(books) + JSON.stringify(sectionsOf(books[0])) + JSON.stringify(Object.values(lessons).map((l) => l.manifest)) + "中文" +
  // In the program of a question.
  "内存的页框";
// Chapter 3: 内存管理 → 内存管理
const left = (texts: string[]) => texts.filter((x) => han.test(x) && !written.includes(x) && !(x.match(/[\p{Script=Han}（）、，]+/gu) ?? []).every((part) => written.includes(part)));

for (const [name, size] of [["手机", { width: 390, height: 844 }], ["桌面", { width: 1280, height: 860 }]] as const)
  test("英文界面里只有讲义的内容是中文，" + name, async () => {
    const app = await open("../../playground/" + (name === "手机" ? "Handheld" : "Flow") + ".tsx", { locale: "en-US", ...size, platform: "linux", reducedMotion: true });
    const found: string[] = [];
    const look = () => found.push(...left(app.texts()));
    await app.waitFor("Learn");
    look();
    await app.press("tab-practice");
    await app.waitFor("Question sets");
    look();
    await app.press("chapter-2");
    await app.waitFor("chapter-start");
    look();
    await app.press("chapter-start");
    await app.waitFor("proceed");
    look();
    await app.press("give-up");
    look();
    await app.press("drill-close");
    await app.waitFor("chapter-back");
    await app.press("chapter-back");
    await app.press("set-chapter-3");
    await app.waitFor("set-start");
    look();
    await app.press("set-back");
    await app.press("tab-shelf");
    await app.waitFor("more-os");
    look();
    await app.press("more-os");
    await app.waitFor("Export PDF");
    look();
    await app.press("export-pdf");
    await app.waitFor("ask-no");
    await app.press("ask-no");
    await app.waitUntil(() => !app.shows("ask-no"));
    if (name === "桌面") await app.press("settings");
    await app.press("anew");
    for (const title of ["Welcome to Lectio", "Choose an appearance", "Choose a text size", "Choose your first course"]) {
      await app.waitFor(title);
      look();
      if (app.shows("welcome-next")) await app.press("welcome-next");
    }
    expect(found).toEqual([]);
  });

test("语言跟随系统，在设置里换了当场就变", async () => {
  const app = await open("../../playground/Flow.tsx", { locale: "en-US", width: 1280, height: 860, platform: "linux", reducedMotion: true });
  await app.waitFor("Learn");
  await app.press("settings");
  await app.waitFor("Text size");
  await app.press("language-1");
  await app.waitFor("文字大小");
  expect(app.texts("tab-learn")).toEqual(["学习"]);
  await app.press("language-0");
  await app.waitFor("Text size");
  await app.press("language-2");
  expect(app.texts("tab-learn")).toEqual(["Learn"]);
});
