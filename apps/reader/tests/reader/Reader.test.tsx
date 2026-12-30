// The new reader on real packages.
import { expect, open, test, type App } from "nsh/test";
import { Books } from "lesson-native";
import { bookFrom } from "../../src/flow/book";
import { lessons } from "../../playground/compose/lessons.generated";
import { course, zip } from "./pack";
import { sectionsOf, stepsOf, teaches } from "../../src/flow/outline";

const samples = () => course(["paging", "demand", "replacement"]);
const phone = { width: 390, height: 844, platform: "android" } as const;
const desk = { width: 1280, height: 860 } as const;
const start = (size: typeof phone | typeof desk) => open("../../App.tsx", { locale: "zh-CN", reducedMotion: true, ...size });
async function first(app: App) {
  for (let i = 0; i < 3; i++) await app.press("welcome-next");
  await app.waitFor("选择第一门课");
}
const give = (app: App, name: string, data: Uint8Array) => app.onPick(() => [{ name, data }]);

test("包里的目录、讲义和题目都接得上，题名按讲义分开", async () => {
  const book = bookFrom(await Books.open(samples()))!;
  expect([book.id, book.version, book.chapters.length]).toEqual(["test.course", "1.0.0", 1]);
  const steps = stepsOf(book);
  expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  for (const s of steps) {
    if (s.kind === "point") expect(!!book.lessons[s.lesson!]?.program).toBe(true);
    else for (const q of s.questions) expect(q in book.quizzes).toBe(true);
  }
  for (const q of Object.values(book.quizzes)) expect([q.id, steps.filter((s) => teaches(s, q)).length]).toEqual([q.id, 1]);
  for (const set of book.sets) for (const q of set.questions) expect(q in book.quizzes).toBe(true);
  expect(sectionsOf(book).every((s) => s.steps.length > 0)).toBe(true);
  expect(bookFrom(Books.starter())!.cover as string).toContain("data:image/png;base64,");
});

test("不是课程的文件打不开，说得出原因", async () => {
  for (const data of [new Uint8Array([1, 2, 3]), (samples()).slice(0, 5000)]) {
    let why = "";
    await Books.open(data).catch((e: Error) => (why = e.message));
    expect(why.length > 0).toBe(true);
  }
});

for (const [name, size] of [["手机", phone], ["电脑", desk]] as const) {
  test(name + "第一次打开就能学自带的课：讲义、小节练习、回地图", async () => {
    const app = await start(size);
    await first(app);
    await app.press("begin");
    await app.waitFor("怎样最快猜中一个数？");
    for (const n of [8, 12, 10, 11]) await app.press("guess-" + n);
    await app.waitFor("猜中了，用了 4 次");
    await app.press("point-back");
    await app.waitFor("learn");
    expect(app.texts("learn").join("")).toContain("每次猜中间");
    // The steps come a frame after the map.
    await app.waitFor("step-halving/drill");
    await app.press("step-halving/drill");
    await app.press("bubble-start");
    await app.waitFor("12");
    await app.press("12");
    await app.press("proceed");
    await app.waitFor("还剩 1 到 24，猜 12，最多只剩 12 个。");
    await app.press("proceed");
    await app.type("ask-blank-0", "8");
    await app.press("proceed");
    await app.press("proceed");
    await app.waitFor("result-next");
    // Known by its questions, with the lesson unread.
    await app.press("result-next");
    await app.waitFor("learn");
    expect(app.accessibility("step-halving")?.name).toContain("已完成");
  });

  test(name + "导入真的课程，接着学它，做题集", async () => {
    const app = await start(size);
    await first(app);
    give(app, "样张.lectio", samples());
    await app.press("import-first");
    await app.waitFor("learn");
    expect(app.picks()[0].filters).toEqual([{ name: "Lectio", extensions: ["lectio"] }]);
    await app.press("tab-shelf");
    expect(app.texts("shelf").join("")).toContain("测试课程");
    expect(app.texts("shelf").join("")).toContain("二分查找");
    // Nothing that cannot be done yet, and nothing of the specimen.
    const said = app.texts().join("");
    for (const word of ["样张专用", "检查更新"]) expect(said).not.toContain(word);
    // The same file again changes nothing.
    await app.press("import");
    await app.waitFor("已经是这一版，不用再导入");
    await app.press("tab-practice");
    await app.press("set-test");
    await app.press("set-start");
    await app.waitFor("proceed");
  });
}

const text = (s: string) => new TextEncoder().encode(s);
const made = (format: string, sdk: string) => zip({ "manifest.json": JSON.stringify({ format, sdk }) });
for (const [says, name, data] of [
  ["这门课程打不开", "没下载完.lectio", samples().slice(0, 5000)],
  ["这不是课程文件", "课堂笔记.pdf", text("%PDF-1.7")],
  ["这不是课程文件", "别的压缩包.zip", zip({ "a.txt": "a" })],
  ["需要更新 Lectio", "新工具打的.lectio", made("lectio-2", "0.1")],
  ["这个文件太旧了", "旧格式.lectio", text('{"format":"lectio"}')],
] as const)
  test("坏文件说清原因，书架不变：" + name, async () => {
    const app = await start(phone);
    await first(app);
    give(app, name, data);
    await app.press("import-first");
    await app.waitFor(says);
    expect(app.shows("welcome")).toBe(true);
  });

test("同一门课：新版直接换，同号不同内容也换，旧版先问，换了接着学", async () => {
  const app = await start(phone);
  await first(app);
  const bring = async (names: string[], version: string) => {
    give(app, "课.lectio", course(names, { version }));
    await app.press("tab-shelf");
    await app.press("import");
  };
  give(app, "课.lectio", course(["paging", "demand"], { version: "1.9.0" }));
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("continue");
  await app.waitFor("paper");
  await app.press("point-back");
  await app.press("tab-shelf");
  const line = () => app.accessibility("open-test.course")!.name!;
  const place = line();
  expect(place).not.toContain("还没开始");
  await bring(["paging", "demand"], "1.10.0");
  await app.waitFor("已更新到 1.10.0，学习记录还在");
  await bring(["paging", "demand", "replacement"], "1.10.0");
  await app.waitFor("已更新到 1.10.0，学习记录还在");
  await bring(["paging", "demand"], "1.9.0");
  await app.waitFor("现在用的是 1.10.0，这个文件是 1.9.0。学习记录会留着。");
  await app.press("ask-yes");
  await app.waitFor("已换回 1.9.0，学习记录还在");
  // The result has been read; the place is as it was.
  await app.press("tab-learn");
  await app.press("tab-shelf");
  expect(line()).toBe(place);
});

test("移除自带的课，再从文件导回来", async () => {
  const app = await start(phone);
  await first(app);
  await app.press("begin");
  await app.waitFor("paper");
  await app.press("point-back");
  await app.press("tab-shelf");
  await app.press("more-dev.lectio.halving");
  await app.press("remove");
  await app.press("ask-yes");
  await app.waitFor("no-books");
  give(app, "二分查找.lectio", course(["halving"], { id: "dev.lectio.halving", title: "二分查找" }));
  await app.press("import");
  await app.waitFor("open-dev.lectio.halving");
});

test("拖进来的课直接打开，一次几门也行；不是课程的说清楚", async () => {
  const files: Record<string, string> = {
    "/课 程/一.lectio": await Books.open(course(["paging"], { id: "one", title: "第一门" })),
    "/课 程/二.lectio": await Books.open(course(["demand"], { id: "two", title: "第二门" })),
  };
  // Bytes do not come from a stand-in, so the path goes in their place.
  const app = await open("../../App.tsx", {
    ...desk,
    platform: "linux",
    locale: "zh-CN",
    reducedMotion: true,
    modules: {
      "lesson-native": {
        "Place.read": async (path: string) => (path in files ? { path } : Promise.reject(Error("gone"))),
        "Books.open": async ({ path }: { path: string }) => files[path],
      },
    },
  });
  await app.waitFor("welcome");
  const uri = (path: string) => "file://" + encodeURI(path);
  await app.dropFiles("flow", [uri("/x.pdf")]);
  await app.waitFor("这不是课程文件");
  await app.press("ask-no");
  await app.waitUntil(() => !app.shows("ask-no"));
  await app.dropFiles("flow", ["/x.pdf", ...Object.keys(files)].map(uri));
  await app.waitFor("learn");
  expect(app.shows("welcome")).toBe(false);
  await app.waitUntil(() => app.texts("learn").join("").includes("第二门"));
  await app.press("tab-shelf");
  const shelf = app.texts("shelf").join("");
  expect(shelf).toContain("第一门");
  expect(shelf).not.toContain("x.pdf");
});

test("讲义真的停住或打不开：画面留着，能重新开始，原因在里面，照样能去下一个", async () => {
  const stuck = `
const { jsx } = require("lectio/jsx-runtime");
const { Board, Button, Text, useState } = require("lectio");
const Count = () => {
  const [n, set] = useState(0);
  return [
    jsx(Text, { children: "数到 " + n }),
    jsx(Button, { onPress: () => set(n + 1), children: "加一" }),
    jsx(Button, { onPress: () => { for (;;); }, children: "停不下来" }),
  ];
};
module.exports.default = () => [
  jsx("h2", { children: ${JSON.stringify(lessons.paging.manifest.points![0].under)} }),
  jsx(Board, { children: [jsx("p", { children: "试一下" }), jsx(Count, {})] }),
];`;
  const app = await start(desk);
  await first(app);
  give(app, "坏.lectio", course(["paging", "demand"], {}, { paging: stuck, demand: "module.exports.default = () => null.page;" }));
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("continue");
  await app.waitFor("加一");
  await app.press("加一");
  await app.waitFor("数到 1");
  await app.press("停不下来");
  await app.waitFor("paper-broken");
  await app.waitFor("数到 1");
  await app.press("paper-reason");
  expect(app.texts("paper-why").join("").length > 0).toBe(true);
  await app.press("paper-restart");
  await app.waitFor("数到 0");
  expect(app.shows("paper-broken")).toBe(false);
  // The next lesson does not open at all.
  await app.press("point-back");
  await app.waitFor("learn");
  await app.press("step-" + lessons.demand.manifest.points![0].id);
  await app.press("bubble-start");
  await app.waitFor("这份讲义打不开");
  await app.press("paper-restart");
  await app.waitFor("这份讲义打不开");
  await app.press("proceed");
  await app.waitUntil(() => app.texts().join("").includes(lessons.demand.manifest.points![1].title));
});
