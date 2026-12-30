import { expect, open, test } from "nsh/test";
import { lines, parts, stiff } from "../../src/ui/design/lines";
import { TextView } from "nsh/base";

const shape = (markdown: string) =>
  JSON.stringify(lines(TextView.parse(markdown).blocks), (key, value) => (value?.type === "custom" ? "|" : value));

test("数字跟着单位，段末两个字连在一起", () => {
  expect(parts("从第 6 次往下走，看领先是怎么丢掉的。")).toEqual(["从第 ", "6 ", "次往下走，看领先是怎么丢掉", "的。"]);
  expect(parts("要多久？")).toEqual(["要多", "久？"]);
  expect(parts("读 5，LRU 换出 4。")).toEqual(["读 5，LRU 换出 4。"]);
  expect(parts("好。")).toEqual(["好。"]);
  expect(parts("")).toEqual([""]);
});

test("加粗、列表和脚注前面的字也一样", () => {
  expect(shape("这叫**页面置换**。")).toContain('{"type":"text","text":"页面置"},"|",{"type":"text","text":"换"}');
  expect(shape("1. 找一个空着的页框。")).toContain('"text":"找一个空着的页"},"|",{"type":"text","text":"框。"}');
  expect(shape("代码 `4 页` 不动。")).toContain('"code":"4 页"');
});

test("两端对齐时，中文旁边的空格换成固定宽度，西文之间的不动", () => {
  const even = (markdown: string) =>
    JSON.stringify(lines(TextView.parse(markdown, { math: true }).blocks, true), (key, value) =>
      value?.name === "space" ? ("tied" in value.attributes ? "=" : "_") : value?.name === "tie" ? "|" : value?.type === "text" ? value.text : value,
    );
  expect(even("在 Linux 里读第 3 页，一项 4 KiB。")).toContain('"在","_","Linux","_","里读第","=","3","=","页，一项","_","4","=","KiB。"');
  expect(even("见 Operating Systems 一书")).toContain('"Operating Systems"');
  expect(even("一共 $2^{20}$ 页在这里")).toContain('"一共","_",{"tex":"2^{20}","type":"math"},"=","页在这');
});

test("公式里有一段很长又断不开时，这一段不两端对齐", () => {
  const is = (markdown: string) => stiff(TextView.parse(markdown, { math: true }).blocks);
  expect(is("每次多花 $10000000 \\div 1000 = 10000$ 纳秒。")).toBe(true);
  expect(is("加起来，$100 + 10000 = 10100$ 纳秒。")).toBe(false);
  expect(is("设读一次内存要 $m$。")).toBe(false);
  expect(is("- 每次多花 $10000000 \\div 1000$ 纳秒。")).toBe(true);
});

test("屏幕上读到的文字里没有多余的字符", async () => {
  const app = await open("../../Playground.tsx", { locale: "zh-CN", width: 1120, height: 1500, platform: "linux" });
  await app.waitFor("playground");
  await app.press("nav-paging");
  // The end of a lesson comes some frames after its beginning.
  await app.waitUntil(() => app.texts("paging").join("").includes("要读第 2 页，快表里没有它的记录。"));
  const said = app.texts("paging").join("");
  expect(said).toContain("这么大的表只能放在内存里。");
  expect(said).toContain("要读第 2 页，快表里没有它的记录。这说明什么？");
  expect(said).not.toContain("\u2060");
});
