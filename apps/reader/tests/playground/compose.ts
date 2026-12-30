// Opens a page of the Playground with lessons on it, for the three files of tests that do.
import { open } from "nsh/test";
import { lessons } from "../../playground/compose/lessons.generated";

export const start = async (page: string, width = 1120) => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width, height: 1500, platform: "linux" });
  await app.waitFor("playground");
  if (width < 1048) {
    await app.keyboard.press("mod+b");
    await app.waitFor("nav-" + page);
  }
  await app.press("nav-" + page);
  await app.waitFor(page);
  return app;
};
// Where both edges are even, the spaces beside Chinese are drawn, not read.
export const even = (text: string, width = 1120) => (width < 500 ? text : text.replaceAll(" ", ""));
export const right = (box: { x: number; width: number }) => box.x + box.width;

export const contents = ["load", "cost", "visits"];
export const uses = ["mark", "pick", "fill", "reveal"];
export const taskOf = (name: string) => lessons[name].manifest.questions[0];
export const kindOf: Record<string, string> = { load: "code", cost: "table", visits: "sequence" };
