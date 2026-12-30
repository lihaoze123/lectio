import { canReuseOffset } from "../../src/learning/reading";
import { quantity } from "../../src/learning/quantity";
import { codeLines, linearMath, mixedFormula } from "../../src/learning/prose";
import { expect, open, test } from "nsh/test";
import { fileFromDrop } from "../../src/desktop/model";

const modules = {
  "reader-native": {
    "Desktop.catalog": JSON.stringify({ selected: null, root: "/isolated", preferences: null, books: [] }),
  },
};
test("首次启动必须可添加自己的教材，书库从空白开始", async () => {
  for (const [width, height] of [
    [320, 640],
    [1280, 800],
    [844, 390],
  ]) {
    const app = await open("../../App.tsx", { locale: "zh-CN", width, height, platform: "linux", modules, reducedMotion: true });
    await app.waitFor("welcome");
    await app.waitFor("add-book");
    expect(app.layout("add-book")!.clipped).toBe(false);
    expect(app.texts().join("")).not.toContain("虚拟内存");
    await app.press("path-import");
    await app.waitFor("file-path");
    await app.press("catalog-back");
    await app.waitFor("welcome");
    expect(app.requests()).toEqual([]);
  }
});
test("仅打开单个本地文件，保留文件名中的空格和中文", () => {
  expect(fileFromDrop(["file:///a%20b/%E4%B9%A6.lectio"])).toBe("/a b/书.lectio");
  for (const bad of [
    [],
    ["file://host/a.lectio"],
    ["file:///a.lectio", "file:///b.lectio"],
    ["https://site/a.lectio"],
    ["file:///%00"],
  ]) {
    let refused = false;
    try {
      fileFromDrop(bad);
    } catch {
      refused = true;
    }
    expect(refused).toBe(true);
  }
});

import { describeError, editionHint, localPath, secondary, type Edition } from "../../src/desktop/model";
import { createSession, type Storage } from "../../src/learning/state";
import type { Book } from "../../src/learning/content";
import { catalog, search, chapterMatch, sectionNumber } from "../../src/learning/catalog";

test("识别文件管理器路径、同名版本和无效输入，不泄漏原始解析错误", () => {
  expect(localPath('"/home/reader/a b.lectio"')).toBe("/home/reader/a b.lectio");
  expect(localPath("file:///home/reader/a%20b.lectio")).toBe("/home/reader/a b.lectio");
  expect(localPath("~/a.lectio")).toBe("~/a.lectio");
  expect(describeError("JSON 第 1 行第 3 列无效: EOF")).not.toContain("EOF");
  const entry: Edition = {
    key: "a",
    id: "a",
    title: "图",
    author: "同学",
    subtitle: "",
    version: "1",
    archived: false,
    lectures: 1,
    concepts: 1,
    questions: 0,
    limited: 0,
  };
  const index = {
    root: "/isolated",
    selected: null,
    books: [{ ...entry, id: "b", key: "c" }, entry],
    preferences: null,
  };
  expect(editionHint(entry, index)).toContain("a");
  const twins = ["reading", "homework"].map((word, i) => ({
    ...entry,
    key: String(i),
    id: "example.campus." + word + ".class.vm-tests.term.end",
  }));
  expect(editionHint(twins[0], { ...index, books: twins }, true)).toContain("reading");
  expect(editionHint(twins[1], { ...index, books: twins }, true)).toContain("homework");
  expect(secondary("a", index)).not.toBe(secondary("c", index));
  const restored = { ...index, books: [...index.books].reverse() };
  expect(secondary("a", restored)).toBe(secondary("a", index));
  expect(secondary("c", restored)).toBe(secondary("c", index));
  expect(secondary("a2", { ...index, books: [{ ...entry, key: "a2", version: "2" }] })).toBe(
    secondary("a", index),
  );
});

test("同名概念多次教学，逐级回顾和重启保持主位置，完成讲解只留下所教概念", () => {
  const book: Book = {
    id: "leaf",
    title: "一棵树",
    author: "作者",
    subtitle: "",
    version: "1",
    concepts: ["a", "b", "c"].map((id) => ({
      id,
      title: "记录",
      definition: "记录 " + id,
      aliases: ["位置" + id, "地址8205" + id],
    })),
    lectures: ["a", "b", "c"].map((id) => ({
      id,
      title: id,
      headline: id,
      sections: [
        {
          anchor: "example",
          title: "例题",
          teaches: id === "b" ? ["a", "b"] : [id],
          references: id === "a" ? ["c"] : [],
          blocks: [],
        },
      ],
    })),
    path: [{ concept: "a" }, { concept: "b" }, { concept: "c" }],
    questions: [],
    plans: [],
  };
  const index = catalog(book);
  expect(search(index, "第2节").map((row) => row.id)).toEqual(["b", "a"]);
  expect(search(index, "位置c")[0].id).toBe("c");
  expect(search(index, "第 ２ 节 位置a")[0].lecture?.id).toBe("b");
  expect(search(index, "2 例题").map((r) => r.id)).toEqual(["b", "a"]);
  expect(search(index, "第3节 位置a")).toEqual([]);
  expect(search(index, "8205").length).toBe(3);
  expect(chapterMatch(index, "b")?.lecture.id).toBe("b");
  expect(chapterMatch(index, "第 2 节")?.lecture.id).toBe("b");
  expect(chapterMatch(index, "8205")).toBeUndefined();
  expect(sectionNumber("第六十四节")).toBe(64);
  expect(sectionNumber("第十章")).toBe(10);
  expect(sectionNumber("第一百零二节")).toBe(102);
  expect(sectionNumber("二进制")).toBeUndefined();
  expect(sectionNumber("第零二节")).toBeUndefined();
  expect(search(index, "第二节 位置a")[0].lecture?.id).toBe("b");
  expect(index.chapters[1].rows.map((r) => r.id)).toEqual(["b", "a"]);
  expect(index.runs.length).toBe(3);
  expect(index.rows.length).toBe(3);
  let state = "null";
  const storage: Storage = {
    load: () => JSON.stringify({ state: JSON.parse(state), evidence: [] }),
    save: (v) => {
      state = v;
    },
  };
  const s = createSession(storage, [book]);
  s.start("a");
  s.complete("a");
  s.explore("b", "example");
  s.rememberVisit({ lecture: "b", section: "example", offset: 123 });
  s.explore("c", "example");
  expect(s.reviewDepth()).toBe(2);
  s.jump("c");
  expect(s.route()).toBe("map");
  s.back();
  expect(s.reviewDepth()).toBe(2);
  expect(s.address()?.lecture).toBe("c");
  expect(createSession(storage, [book]).address()?.lecture).toBe("a");
  s.back();
  expect(s.address()?.offset).toBe(123);
  s.explore("c", "example");
  s.returnToSource();
  expect(s.address()?.lecture).toBe("a");
  expect(s.progress().footprints?.[0].teaches).toEqual(["a"]);
  s.unread("a");
  const reopened = createSession(storage, [book]);
  expect(reopened.progress().read.includes("a")).toBe(false);
  expect(reopened.progress().footprints?.[0].teaches).toEqual(["a"]);
  expect(s.events().length).toBe(0);
  s.update({}, { main: { lecture: "a", section: "example", offset: 649 } });
  s.start("c");
  s.update({}, { main: { lecture: "c", section: "example", offset: 230 } });
  const again = createSession(storage, [book]);
  again.start("a");
  expect(again.address()?.offset).toBe(649);
  again.start("c");
  expect(again.address()?.offset).toBe(230);
  again.start("a", "example");
  expect(again.address()?.offset).toBe(0);
});

test("代码制表位与公式单位在宿主文本层保留，复杂混排交还原式", () => {
  expect(codeLines("if x:\n\tfoo()\n\t\treturn 3")).toBe("if x:\n    foo()\n        return 3");
  expect(codeLines("a\tb\n末\tc")).toBe("a   b\n末  c");
  expect(linearMath("13\\,\\text{毫米} = 1.3\\,\\text{厘米}")).toBe("13\u00a0毫米 = 1.3\u00a0厘米");
  expect(linearMath("\\text{速度}=\\frac{\\text{路程}}{\\text{时间}}")).toBe("速度 = 路程 ÷ 时间");
  expect(linearMath("\\frac{1}{2}\\text{千米}")).toBe(undefined);
});

test("数学混排只在顶层拆出中文标签，分组和运算顺序不得改变", () => {
  expect(mixedFormula("\\frac{3+5}{2} = 4 \\text{米}")).toEqual([
    { type: "math", tex: "\\frac{3+5}{2} = 4" },
    { type: "text", text: "米" },
  ]);
  expect(mixedFormula("\\text{距离}=\\sqrt{3^2+4^2}")).toEqual([
    { type: "text", text: "距离" },
    { type: "math", tex: "=\\sqrt{3^2+4^2}" },
  ]);
  expect(mixedFormula("x^{\\text{米}}")).toBe(undefined);
  expect(mixedFormula("\\frac{3+5}{\\text{米}}")).toBe(undefined);
  expect(linearMath("\\frac{\\text{苹果}+\\text{香蕉}}{\\text{顾客}}")).toBe("(苹果+香蕉) ÷ 顾客");
});

test("中英单位与中文复合分式保留分母、指数、根号的范围", () => {
  expect(quantity("\\text{速度}=\\frac{12\\,\\text{千米}}{2\\,\\text{小时}}")?.text).toBe(
    "速度 = (12\u00a0千米) ÷ (2\u00a0小时)",
  );
  expect(quantity("\\frac{\\text{路程}}{2\\text{时间}}")?.text).toBe("路程 ÷ (2时间)");
  expect(linearMath("\\frac{\\text{路程}}{2\\text{时间}}")).toBe("路程 ÷ (2时间)");
  expect(quantity("\\frac{\\text{甲}}{10^{-2}}")?.text).toBe("甲 ÷ (10⁻²)");
  expect(quantity("\\sqrt{\\text{长}^2 + \\text{宽}^2}")?.text).toBe("√(长² + 宽²)");
  expect(quantity("\\frac{\\text{甲}}{\\frac{3}{4}}")?.text).toBe("甲 ÷ (3 ÷ 4)");
  expect(quantity("\\frac{甲}{2")?.text).toBe(undefined);
  expect(quantity("\\frac{甲}{\\unknown{y}}")?.text).toBe(undefined);
  expect(quantity("\\sqrt{".repeat(9) + "甲" + "}".repeat(9))).toBe(undefined);
});

test("相同行宽也要确认旧偏移仍落在原段落，保留章首、长段和相邻换行", () => {
  expect(canReuseOffset(8469, 8390, 9180, 146, 56)).toBe(false);
  expect(canReuseOffset(9100, 9021, 8080, 146, 56)).toBe(false);
  expect(canReuseOffset(0, -146, 35, 100, 56)).toBe(true);
  expect(canReuseOffset(82, -39, 35, 100, 56, true)).toBe(true);
  expect(canReuseOffset(82, -39, 35, 100, 56, false)).toBe(false);
  expect(canReuseOffset(500, 379, 35, 100, 56, true)).toBe(false);
  expect(canReuseOffset(2200, 2140, 2194, 210, 56)).toBe(true);
  expect(canReuseOffset(630, 572, 104, 800, 56)).toBe(true);
});
