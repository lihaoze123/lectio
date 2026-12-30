import { expect, open, test } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";
import { said } from "../../playground/flow/find";
import { isPoint, stepsOf } from "../../playground/flow/outline";
import { books } from "../../playground/flow/samples";

const phone = { width: 390, height: 844, platform: "linux", reducedMotion: true } as const;

// Every passage of a lesson can be reached: the page finds the node it stands in.
test("讲义里每一段都翻得到", async () => {
  const points = stepsOf(books[0]).filter(isPoint).filter((p) => p.lesson);
  const app = await open("../../playground/Flow.tsx", { locale: "zh-CN", ...phone });
  const lost: string[] = [];
  for (const point of points)
    for (const { text, under } of lessons[point.lesson!].manifest.text) {
      if (under !== point.part || under === text) continue;
      if (!said(books[0], text, []).some((l) => l.point === point && l.passage.text === text)) continue;
      await app.press("open-search");
      await app.type("search-field", text);
      if (!app.shows("line-" + point.id)) lost.push("没列出 " + text);
      else {
        await app.press("line-" + point.id);
        await app.waitFor("paper");
        await app.wait(5);
        if (!app.shows("found")) lost.push(text);
        await app.press("point-back");
      }
      await app.press("search-back");
    }
  expect(lost).toEqual([]);
}, 60000);
