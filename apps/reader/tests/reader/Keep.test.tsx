// What stays when the app is closed. The device is played by a few variables here; the
// files themselves are tested in ext/lesson-native/src/keep.rs.
import { expect, open, test, type App } from "nsh/test";
import { Books } from "lesson-native";
import { course } from "./pack";

type Call = [id: string | null, text: string | null, turn: number];
function device() {
  const files: Record<string, string> = {};
  const courses: Record<string, string> = {};
  const out: Record<string, string> = {};
  let full = false;
  // Bytes do not reach a stand-in, so it takes the file the reader picked.
  let file: Uint8Array = new Uint8Array();
  const write = (...[id, text]: Call) => {
    if (full) throw new Error("full");
    if (text === null) delete files[id ?? ""];
    else files[id ?? ""] = text;
  };
  const start = (size: { width: number; height: number; platform?: "android" } = { width: 390, height: 844, platform: "android" }) => {
    const { "": settings, ...records } = files;
    const kept = JSON.stringify({
      settings: settings ? JSON.parse(settings) : null,
      records: Object.values(records).map((r) => JSON.parse(r)),
      courses: Object.values(courses),
    });
    return open("../../Reader.tsx", {
      locale: "zh-CN",
      reducedMotion: true,
      ...size,
      modules: {
        "lesson-native": {
          "Keep.load": kept,
          "Keep.write": write,
          "Keep.writeNow": write,
          "Keep.add": async (id: string) => {
            if (full) throw new Error("full");
            courses[id] = await Books.open(file);
          },
          "Keep.remove": (id: string) => void delete courses[id],
          "Place.ask": async (name: string) => (full ? null : "content://" + name),
          "Export.write": async (id: string, to: string, place: string) => (id === "test.course" ? ((out[place] = to), "done") : "unmade"),
          "Place.write": async (place: string, text: string) => void (out[place] = text),
        },
      },
    });
  };
  return { files, courses, out, start, fill: () => (full = true), pick: (app: App, data: Uint8Array) => { file = data; app.onPick(() => [{ name: "课.lectio", data }]); }, record: (id: string) => files[id] && JSON.parse(files[id]).progress };
}
type Device = ReturnType<typeof device>;
const own = "dev.lectio.halving";
async function first(app: App) {
  for (let i = 0; i < 3; i++) await app.press("welcome-next");
  await app.waitFor("选择第一门课");
}
// Closed as the reader closes it: put away first.
async function again(app: App, on: Device) {
  await app.setLifecycle("background");
  return on.start();
}

test("首次启动没走完，下次还从头来，选过的留着。走完就不再出现", async () => {
  const on = device();
  let app = await on.start();
  await app.press("welcome-next");
  await app.press("scheme-2");
  app = await again(app, on);
  expect(app.shows("welcome")).toBe(true);
  await app.press("welcome-next");
  expect(app.accessibility("scheme-2")?.checked).toBe("true");
  await app.press("welcome-next");
  await app.press("welcome-next");
  await app.press("begin");
  await app.waitFor("paper");
  app = await again(app, on);
  await app.waitFor("learn");
  expect(app.shows("welcome")).toBe(false);
});

test("学过的、答过的、做到一半的，重开都在", async () => {
  const on = device();
  let app = await on.start();
  await first(app);
  on.pick(app, course(["paging", "demand"]));
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("tab-practice");
  await app.press("set-test");
  await app.press("set-start");
  await app.waitFor("proceed");
  await app.waitUntil(() => "set-test" in (on.record("test.course")?.rounds ?? {}));
  const round = on.record("test.course").rounds["set-test"];
  // Only which questions, not the questions.
  expect(Object.keys(round.questions[0])).toEqual(["id"]);
  app = await again(app, on);
  await app.waitFor("learn");
  await app.press("tab-shelf");
  expect(app.texts("shelf").join("")).toContain("测试课程");
  // Only a set was begun, and still it is something to clear.
  expect(app.accessibility("open-test.course")!.name).not.toContain("还没开始");
  await app.press("tab-practice");
  await app.press("set-test");
  await app.waitFor("proceed");
  expect(on.record("test.course").rounds["set-test"].questions).toEqual(round.questions);
});

test("移除的课重开也不在，记录还在；导回来接着学；清除才真的没了", async () => {
  const on = device();
  let app = await on.start();
  await first(app);
  const file = course(["paging", "demand"]);
  on.pick(app, file);
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("continue");
  await app.waitFor("paper");
  app = await again(app, on);
  await app.press("tab-shelf");
  await app.press("more-test.course");
  await app.press("remove");
  await app.press("ask-yes");
  expect("test.course" in on.courses).toBe(false);
  app = await again(app, on);
  await app.press("tab-shelf");
  expect(app.texts("shelf").join("")).not.toContain("测试课程");
  expect(!!on.record("test.course")).toBe(true);
  on.pick(app, file);
  await app.press("import");
  await app.waitFor("open-test.course");
  app = await again(app, on);
  await app.press("tab-shelf");
  await app.press("more-test.course");
  await app.press("clear");
  await app.press("ask-yes");
  await app.setLifecycle("background");
  expect(on.record("test.course")).toBe(undefined);
  expect("test.course" in on.courses).toBe(true);
});

test("自带的课移除后，重开也不会自己回来", async () => {
  const on = device();
  let app = await on.start();
  await first(app);
  await app.press("begin");
  await app.waitFor("paper");
  await app.press("point-back");
  await app.press("tab-shelf");
  await app.press("more-" + own);
  await app.press("remove");
  await app.press("ask-yes");
  app = await again(app, on);
  await app.press("tab-shelf");
  await app.waitFor("no-books");
});

test("存不下的课说清楚，不上书架", async () => {
  const on = device();
  const app = await on.start();
  await first(app);
  on.fill();
  on.pick(app, course(["paging"]));
  await app.press("import-first");
  await app.waitFor("设备空间不够");
  expect(app.shows("welcome")).toBe(true);
});

test("读到哪里，重开接着那里读", async () => {
  const on = device();
  let app = await on.start();
  await first(app);
  on.pick(app, course(["paging"]));
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("continue");
  await app.waitFor("paper");
  await app.scroll("reading", 300);
  const y = app.layout("paper")!.y;
  await app.waitUntil(() => Object.values(on.record("test.course")?.visits ?? {}).some((v) => (v as { y: number }).y > 0));
  app = await again(app, on);
  await app.press("continue");
  await app.waitFor("paper");
  await app.waitUntil(() => app.layout("paper")!.y === y);
});

test("备份存成文件，在另一台设备上恢复；课后来才导入，也接着学；没选位置就什么都不说", async () => {
  const on = device();
  let app = await on.start();
  await first(app);
  const file = course(["paging", "demand"]);
  on.pick(app, file);
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("tab-practice");
  await app.press("set-test");
  await app.press("set-start");
  await app.waitFor("proceed");
  await app.press("drill-close");
  await app.press("tab-shelf");
  await app.press("more-test.course");
  await app.press("remove");
  await app.press("ask-yes");
  // The course is not at hand at the next start, and is still called by its name.
  app = await again(app, on);
  await app.press("tab-shelf");
  await app.scroll("shelf", 500);
  await app.press("backup");
  await app.waitFor("已备份《测试课程》的记录");
  const [[place, text]] = Object.entries(on.out);
  expect(/^content:\/\/Lectio 学习记录 \d{4}-\d\d-\d\d\.lectio-backup$/.test(place)).toBe(true);

  const other = device();
  app = await other.start();
  await first(app);
  await app.press("begin");
  await app.waitFor("paper");
  await app.press("point-back");
  await app.press("tab-shelf");
  app.onPick(() => [{ name: "x.lectio-backup", data: new TextEncoder().encode(text) }]);
  await app.scroll("shelf", 500);
  await app.press("restore");
  await app.waitFor("已恢复《测试课程》的记录。导入《测试课程》后就能接着学");
  app = await again(app, other);
  await app.press("tab-shelf");
  other.pick(app, file);
  await app.press("import");
  await app.waitFor("open-test.course");
  await app.press("open-test.course");
  await app.press("tab-practice");
  await app.press("set-test");
  await app.waitFor("proceed");

  other.fill();
  await app.press("drill-close");
  await app.press("tab-shelf");
  await app.scroll("shelf", 500);
  await app.press("backup");
  expect(app.accessibility("backup")!.name).not.toContain("已备份");
  expect(app.shows("ask-no")).toBe(false);
});

test("手机只能导出 .lectio，结果写在那门课自己的那一行", async () => {
  const on = device();
  const app = await on.start();
  await first(app);
  on.pick(app, course(["paging"], { title: "一/二" }));
  await app.press("import-first");
  await app.waitFor("learn");
  await app.press("tab-shelf");
  await app.press("more-test.course");
  expect(app.shows("export-pdf") || app.shows("export-html")).toBe(false);
  await app.press("export-lectio");
  await app.waitUntil(() => app.accessibility("open-test.course")!.name.includes("已导出 .lectio"));
  // No name of a file has a slash.
  expect(on.out).toEqual({ "content://一 二.lectio": "lectio" });
  await app.press("more-" + own);
  await app.press("export-lectio");
  await app.waitFor("这门课里有内容导不出来，请告诉课程作者。");
  expect(app.shows("ask-yes")).toBe(false);
});
