// Writes lessons the way an author does, saves them, and looks at the preview in a
// real Chrome. Usage: node check-vite.mjs [folder for pictures]
import { cpSync, symlinkSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync, mkdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { browser, wait } from "../packages/compiler/src/chrome.ts";
import { lectio } from "../packages/compiler/src/vite.ts";

const root = resolve(import.meta.dirname, "..");
const pictures = process.argv[2] && resolve(process.argv[2]);
const { createLogger, createServer } = await import(pathToFileURL(createRequire(join(root, "packages/compiler/package.json")).resolve("vite")).href);
const home = mkdtempSync(join(tmpdir(), "lectio-vite-"));
const other = mkdtempSync(join(tmpdir(), "lectio-vite-build-"));
const samples = join(root, "examples/lessons");
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed++;
  console.log((ok ? "✔ " : "✘ ") + name + (ok ? "" : "\n" + String(more).replace(/\s+/g, " ").slice(-900)));
  if (failed > 2) throw Error("错得太多，先停下");
};
const file = (name) => join(home, name);
const save = (name, text) => writeFileSync(file(name), text);
const edit = (name, from, to) => {
  const text = readFileSync(file(name), "utf8");
  if (!text.includes(from)) throw Error(name + " 里没有：" + from);
  save(name, text.replace(from, () => to));
};
for (const to of [home, other]) cpSync(samples, to, { recursive: true, filter: (f) => !/node_modules|dist|vite\.config|package/.test(f.slice(samples.length)) });
const tool = `import { Board, Button, Fill, Blank, Right, Show, Step, Steps, solved } from "lectio";
import { Count } from "./tool";

# 试一试

这一段会改。

<Board name="walk">
  往下走。

  <Steps name="way">
    <Step id="a">第一步</Step>
    <Step id="b">第二步</Step>
    <Step id="c">第三步</Step>
    <Step id="d">第四步</Step>
  </Steps>
</Board>

<Board name="count">
  数一数。

  <Count />
</Board>

<Fill name="sum">
  一加一等于几？

  | 算式 | 得数 |
  | --- | --- |
  | 1 + 1 | <Blank answer="2" /> |

  <Right>对了。</Right>
</Fill>

<Show when={solved("sum")}>答对才看得到。</Show>

${Array.from({ length: 30 }, (_, i) => "垫在下面的第 " + (i + 1) + " 段。").join("\n\n")}
`;
const counter = (by, most = "Infinity") => `import { Button, Text, useState } from "lectio";

export function Count() {
  const [n, set] = useState(0);
  const press = () => {
    if (n >= ${most}) throw Error("数不下去了");
    set(n + ${by});
  };
  return <><Text>{"数到 " + n}</Text><Button onPress={press}>加</Button></>;
}
`;
save("tool.tsx", counter(1));
save("try.mdx", tool);
// Stands in for the author's editor and writes down what it was asked to open.
const opened = file(".opened");
mkdirSync(file(".bin"));
writeFileSync(file(".bin/editor"), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${opened}'\n`);
chmodSync(file(".bin/editor"), 0o755);
process.env.LAUNCH_EDITOR = file(".bin/editor");

const said = [];
const logger = createLogger("info");
for (const kind of ["info", "warn", "error"]) logger[kind] = (text) => void said.push(text);
const config = { root: home, configFile: false, customLogger: logger, plugins: [lectio()], server: { open: false, port: 0, host: "127.0.0.1" } };
async function preview() {
  const server = await createServer(config);
  await server.listen();
  const address = "http://127.0.0.1:" + server.httpServer.address().port + "/";
  const chrome = await browser(pictures);
  const size = { width: 1280, height: 860, within: "/@lectio/page" };
  try {
    const p = await chrome.open(address + "#try", size);
    const shown = () => p.js("document.body.innerText");
    check("打开就是地址里那一节", await p.until("这一段会改。", 20_000), (await shown()) + said.join("\n") + p.errors.join("\n"));
    check("目录里有练习和没排进去的", (await p.until("练习")) && (await p.until("未排进目录")), await shown());
    await wait(500);
    await p.shot("vite");

    for (const label of ["下一步", "下一步", "加", "加"]) await p.press(label);
    await p.press("第 1 处空");
    await p.send("Input.insertText", { text: "2" });
    await p.press("检查答案");
    check("操作和答题都有反应", (await p.until("第三步")) && (await p.until("数到 2")) && (await p.until("答对才看得到。")), await shown());
    const place = () => p.js(`(() => { const e = [...document.querySelectorAll("#app *")].filter((e) => !e.childElementCount && e.textContent === "数到 " + (window.__n ?? 2)).at(-1); return e && Math.round(e.getBoundingClientRect().y); })()`);
    // Pressing scrolled the page. It has to stay there.
    await p.js(`(() => { const e = [...document.querySelectorAll("#app *")].filter((e) => !e.childElementCount && e.textContent === "垫在下面的第 9 段。").at(-1); e.scrollIntoView({ block: "center" }); })()`);
    await wait(400);
    const before = await place();
    let start = performance.now();
    edit("try.mdx", "这一段会改。", "这一段改过了。");
    check("保存后画面更新", await p.until("这一段改过了。"), await shown());
    console.log("  从保存到看见 " + Math.round(performance.now() - start) + " 毫秒");
    await wait(400);
    check("操作和答案都还在", (await p.until("第三步")) && (await p.until("数到 2")) && (await p.until("答对才看得到。")), await shown());
    check("停在原来的位置", Math.abs((await place()) - before) <= 1, before + " → " + (await place()));
    edit("try.mdx", "# 试一试\n", "# 试一试\n\n前面多一段。\n\n再多一段。\n");
    await p.until("再多一段。");
    await wait(300);
    check("前面加了段落，操作照样重做", (await p.until("第三步")) && (await p.until("数到 2")), await shown());
    save("tool.tsx", counter(10));
    check("教具的代码改了，用新代码重做", await p.until("数到 20"), await shown());

    edit("try.mdx", "再多一段。", "再多一段。<Nope />");
    check("报错在页面上", (await p.until("try.mdx 有 1 处要改")) && (await p.until("没有引入 <Nope>")) && (await p.until("第 8 行")), await shown());
    check("上一次能用的还在", await p.until("数到 20"));
    check("终端里也有", said.some((t) => t.startsWith("try.mdx:8:") && t.includes("没有引入 <Nope>")), said.join("\n"));
    await wait(400);
    await p.shot("vite-fault");
    await p.press(await p.js(`[...document.querySelectorAll("#app [aria-label]")].map((e) => e.getAttribute("aria-label")).find((l) => l.startsWith("第 8 行"))`));
    await wait(500);
    check("点一下在编辑器里打开", existsSync(opened) && readFileSync(opened, "utf8").includes("try.mdx"), existsSync(opened) ? readFileSync(opened, "utf8") : "没有打开");
    rmSync(opened);
  await p.js(`[...document.querySelectorAll("#app [aria-label]")].find((e) => e.getAttribute("aria-label").startsWith("第 8 行")).focus()`);
  await p.key("Enter");
  await wait(500);
  check("用键盘也能打开", existsSync(opened));
  await p.press("1 条提醒");
  check("提醒点开才显示", await p.until("收起提醒"));
  await wait(400);
  await p.shot("vite-notice");
  await p.press("收起提醒");
  edit("replacement.mdx", "\n# ", "\n<Nope />\n\n# ");
    edit("book.json", '"dev.lectio.samples",', '"dev.lectio.samples"');
    check("别的讲义和 book.json 的错也列出来", (await p.until("book.json 有 1 处要改")) && (await p.until("replacement.mdx 有 1 处要改")) && (await p.until("try.mdx 有 1 处要改")), await shown());
    await wait(400);
    await p.shot("vite-faults");
    edit("book.json", '"dev.lectio.samples"', '"dev.lectio.samples",');
    edit("replacement.mdx", "\n<Nope />\n\n# ", "\n# ");
    edit("try.mdx", "<Nope />", "");
    check("改好就消失", await gone("处要改"), await shown());
    check("操作还在", await p.until("数到 20"), await shown());

    save("tool.tsx", counter(10, 30));
    await wait(1200);
    await p.press("加");
    await p.until("数到 30");
    await p.press("加");
    check("点了才出错，也指到那一行", (await p.until("数不下去了")) && (await p.until("tool.tsx 有 1 处要改")) && (await p.until("在“count”里按按钮，第 4 次时")), await shown());
    await wait(400);
    await p.shot("vite-stopped");
    save("tool.tsx", counter(10));
    check("改好以后接着刚才那一步", await p.until("数到 40"), await shown());

    edit("try.mdx", '    <Step id="c">第三步</Step>\n    <Step id="d">第四步</Step>\n', "");
    check("步骤少了，停在最后一步", (await gone("第三步")) && (await p.until("第二步")), await shown());
    edit("try.mdx", '<Board name="count">\n  数一数。\n\n  <Count />\n</Board>\n', "");
    check("按钮没了，从头开始", (await gone("数一数。")) && (await p.until("第一步")), await shown());
    check("答案不受影响", await p.until("答对才看得到。"));
    edit("try.mdx", 'answer="2"', 'answer="3"');
    check("题目改了就清空", await gone("答对才看得到。"), await shown());
    await p.press("下一步");
    await p.until("第二步");
    await p.press("重新开始这一节");
    check("能重新开始", (await p.until("第一步")) && (await gone("第二步")), await shown());

    save("fresh.mdx", "# 刚新建的一节\n\n写了一句。\n");
    check("新文件马上出现在目录里", await p.until("刚新建的一节"), await shown());
    check("还停在原来那一节", await p.until("这一段改过了。"));
    rmSync(file("fresh.mdx"));
    check("删掉就没有了", await gone("刚新建的一节"));
    save("broken.mdx", "# 坏的\n\n<Nope />\n");
    await p.until("broken.mdx 有 1 处要改");
    await p.press("broken.mdx");
    check("从没编译过的说清楚", await p.until("这一节还没有编译通过"), await shown());
    save("broken.mdx", "# 好了\n\n现在能看。\n");
    check("改好就能看", await p.until("现在能看。"), await shown());
    check("页面没有报错", !p.errors.length, p.errors.join("\n"));
    async function gone(words) {
      for (let i = 0; i < 200; i++, await wait(50)) if (!(await shown())?.replace(/\s/g, "").includes(words.replace(/\s/g, ""))) return true;
      return false;
    }
    await p.close();
    for (const [name, more] of [["vite-phone", { width: 390, height: 844 }], ["vite-dark", { dark: true }]]) {
      save("broken.mdx", "# 坏的\n\n<Nope />\n\n[^x]\n");
      const q = await chrome.open(address + "#try", { ...size, ...more });
      check(name + "：能打开", (await q.until("这一段改过了。", 20_000)) && (await q.until("要改")), q.errors.join("\n"));
      await wait(500);
      await q.shot(name);
      await q.close();
    }
  } finally {
    await Promise.all([chrome.close(), server.close()]);
  }
}

async function building() {
  const at = (name) => join(other, name);
  const press = join(root, "target/debug/lectio-press");
  const made = at("dist/虚拟内存讲义样张.lectio");
  const start = (command, args) => new Promise((yes) => execFile(command, args, { cwd: other }, (error, stdout, stderr) => yes({ status: error ? 1 : 0, stdout, stderr })));
  const cli = () => start(process.execPath, [join(root, "packages/compiler/node_modules/vite/bin/vite.js"), "build"]);
  // The way an author has it.
  cpSync(join(samples, "vite.config.ts"), at("vite.config.ts"));
  mkdirSync(at("node_modules/@lectio"), { recursive: true });
  symlinkSync(join(root, "packages/compiler"), at("node_modules/@lectio/compiler"));
  let run = await cli();
  check("vite build 做出 .lectio", run.status === 0 && existsSync(made), run.stdout + run.stderr);
  check("提到没写进 book.json 的", (run.stdout + run.stderr).includes("没有写进 book.json") && (run.stdout + run.stderr).includes("cost-fill.mdx"), run.stdout + run.stderr);
  await start(press, ["build", other, "-o", at("own.lectio")]);
  check("和 lectio-press build 一模一样", readFileSync(made).equals(readFileSync(at("own.lectio"))));
  const whole = readFileSync(made);
  writeFileSync(at("replacement.mdx"), readFileSync(at("replacement.mdx"), "utf8")+ "\n<Nope />\n");
  run = await cli();
  check("有错就失败，说清楚在哪", run.status !== 0 && /replacement\.mdx:\d+:\d+ /.test(run.stdout + run.stderr), run.stdout + run.stderr);
  check("上一次打好的没有动", readFileSync(made).equals(whole));
}

try {
  await Promise.all([preview(), building()]);
} finally {
  for (const f of [home, other]) rmSync(f, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
