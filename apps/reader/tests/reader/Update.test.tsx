// Updates in the app itself. The updater of NSH is played by a few functions; how it all
// looks and reads is tested in the specimen.
import { expect, open, test, type App } from "nsh/test";

const url = "https://github.com/lihaoze123/lectio/releases/download/v0.2.0/Lectio-0.2.0-linux-x86_64.tar.gz";
type Now = { settings: string | null; asked: number; put: string[]; one: object | null; fails?: "check" | "load" | "put" };
const world = (more: Partial<Now> = {}): Now => ({ settings: null, asked: 0, put: [], one: { version: "0.2.0", notes: "- 修了一处\n\n## 注意事项\n- 先备份", url, canInstall: true, shell: false }, ...more });
const start = (now: Now) =>
  open("../../App.tsx", {
    locale: "zh-CN",
    reducedMotion: true,
    width: 1280,
    height: 2000,
    platform: "linux",
    modules: {
      "lesson-native": {
        "Keep.load": JSON.stringify({ settings: now.settings && JSON.parse(now.settings), records: [], courses: [] }),
        "Keep.write": (id: string | null, text: string) => void (id === null && (now.settings = text)),
        "Keep.writeNow": (id: string | null, text: string) => void (id === null && (now.settings = text)),
      },
      "nsh/updater": {
        checkForUpdate: async () => {
          now.asked++;
          if (now.fails === "check") throw Error("offline");
          return now.one;
        },
        downloadUpdate: async () => {
          if (now.fails === "load") throw Error("cut off");
        },
        installOnQuit: async () => void now.put.push("later"),
        installAndRestart: async () => {
          if (now.fails === "put") throw Error("no room");
          now.put.push("now");
        },
      },
    },
  });
async function first(app: App) {
  for (let i = 0; i < 3; i++) await app.press("welcome-next");
  await app.press("begin");
  await app.waitFor("paper");
  await app.press("point-back");
  await app.waitFor("settings");
}
const again = async (app: App, now: Now) => {
  await app.setLifecycle("background");
  return start(now);
};
const row = (app: App) => app.accessibility("update")?.name ?? "";

test("更新：启动时自己找到，看过就不再提，下好后退出时装", async () => {
  const now = world();
  const app = await start(now);
  await first(app);
  await app.press("settings");
  await app.press("update-news");
  await app.waitFor("修了一处");
  await app.waitFor("先备份");
  await app.press("update-load");
  await app.waitFor("update-later");
  await app.press("update-later");
  await app.waitUntil(() => row(app).includes("退出时安装"));
  expect(now.put).toEqual(["later"]);
  // At the next start it is known already, and the line does not come back.
  const next = await again(app, now);
  await next.waitFor("settings");
  await next.press("settings");
  await next.waitUntil(() => row(next).includes("有新版本 0.2.0"));
  expect(next.shows("update-news")).toBe(false);
});

test("更新：一天只自己找一次，没网不算找过，关掉就不找", async () => {
  const now = world({ one: null, fails: "check" });
  let app = await start(now);
  await first(app);
  expect(now.asked).toBe(1);
  now.fails = undefined;
  app = await again(app, now);
  await app.waitFor("settings");
  await app.waitUntil(() => now.asked === 2);
  app = await again(app, now);
  await app.waitFor("settings");
  expect(now.asked).toBe(2);
  // By hand it always looks.
  await app.press("settings");
  await app.press("update");
  await app.waitUntil(() => row(app).includes("已是最新"));
  expect(now.asked).toBe(3);
  await app.press("auto-1");
  now.settings = JSON.stringify({ ...JSON.parse(now.settings!), updates: { auto: false } });
  app = await start(now);
  await app.waitFor("settings");
  expect(now.asked).toBe(3);
});

test("更新：没下载完能接着下，装不上就去下载页", async () => {
  const now = world({ fails: "load" });
  const app = await start(now);
  await first(app);
  await app.press("settings");
  await app.press("update-news");
  await app.press("update-load");
  await app.waitFor("update-on");
  now.fails = "put";
  await app.press("update-on");
  await app.press("update-now");
  await app.waitFor("没有装上");
  await app.press("update-page");
  await app.waitUntil(() => app.openedUrls().length === 1);
});
