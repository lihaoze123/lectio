// The pictures for whoever writes a lesson, and what is measured on them. Needs the
// page of scripts/build-page.sh, lectio-press and Chrome. See packages/compiler/src/look.ts.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { look } from "../packages/compiler/src/look.ts";

const home = mkdtempSync(join(tmpdir(), "lectio-check-look-"));
const samples = resolve(import.meta.dirname, "../examples/lessons");
const made = [];
let failed = 0;
const check = (what, ok, more = "") => {
  console.log((ok ? "✔ " : "✘ ") + what + (ok ? "" : "  " + more));
  if (!ok) failed++;
};
const see = async (path, only) => {
  const said = [];
  const odd = await look(path, only, (line) => said.push(line));
  const files = said.map((s) => s.split("  ")[1]);
  made.push(...files.map(dirname));
  return { said, odd, files };
};
const size = (png) => [readFileSync(png).readUInt32BE(16), readFileSync(png).readUInt32BE(20)];
const lesson = `import { Board, Box, Button, Drawing, Step, Steps, Text } from "lectio";

# 故意有错

一段正文。

<Drawing id="close" alt="两个字挨得太近">
  <svg viewBox="0 0 600 60">
    <text x="100" y="30">装入内存</text>
    <text x="180" y="30">换出磁盘</text>
  </svg>
</Drawing>

<Drawing id="over" alt="字写出去了">
  <svg viewBox="0 0 200 60"><text x="160" y="30">写到图的外面</text></svg>
</Drawing>

<Board name="wide">
  一格太宽。

  <Box width={700}><Text>这一格比手机还宽，后面的字读者看不到，也没有办法滑过去看见它在说什么</Text></Box>
</Board>

<Board name="later">
  往下走。

  <Steps>
    <Step show={<Drawing id="turn" alt="会变的图"><svg viewBox="0 0 300 40"><text x="20" y="20">甲</text></svg></Drawing>}>好的</Step>
    <Step show={<Drawing id="turn" alt="会变的图"><svg viewBox="0 0 300 40"><text x="20" y="20">甲乙</text><text x="30" y="20">丙丁</text></svg></Drawing>}>坏的</Step>
  </Steps>
</Board>

<Board name="high">
  点一样看看。

  <Box height={900}><Text>很高的一格</Text></Box>

  <Button onPress={() => {}}>按一下</Button>
</Board>
`;
try {
  const bad = join(home, "bad.mdx");
  writeFileSync(bad, lesson);
  await Promise.all([
    see(bad).then(({ odd, said, files }) => {
      const has = (re) => odd.some((o) => re.test(o));
      check("四样都有", ["桌面", "手机", "窄手机", "打印"].every((w) => said.some((s) => s.startsWith(w))) && files.every(existsSync), said.join("\n"));
      check("缩小后压在一起的字，指到那一行", has(/^bad\.mdx:7:1 .*“装入内存” 和 “换出磁盘” 压在一起（宽 390、320 时）/), odd.join("\n"));
      check("写到图外面的字", has(/^bad\.mdx:14:1 .*“写到图的外面” 超出了图的边（宽 1120、390、320 时）/), odd.join("\n"));
      check("比屏幕宽的", has(/^bad\.mdx:18:1 .*伸出了屏幕（宽 390、320 时）/), odd.join("\n"));
      check("比手机一屏高的教具", has(/^bad\.mdx:\d+:1 教具在手机上比一屏高 \d+/), odd.join("\n"));
      check("没有多报", odd.length === 4, odd.join("\n"));
    }),
    see(bad, ["later"]).then(({ odd, files }) => {
      check("后面的步骤也量", odd.some((o) => /“甲乙” 和 “丙丁” 压在一起/.test(o)), odd.join("\n"));
      check("每一步都截到", size(files[0])[0] > 1500, String(size(files[0])));
    }),
    see(join(samples, "replacement.practice.mdx")).then(({ odd, said }) => check("练习也能看，没有打印版，也没有误报", !odd.length && said.length >= 3 && !said.some((s) => s.startsWith("打印")), odd.join("\n"))),
    look(bad, ["none"], () => {}).then(
      () => check("没有的题板要说清楚", false),
      (e) => check("没有的题板要说清楚", /可用的有：wide、later、high/.test(e.message), e.message),
    ),
  ]);
} finally {
  for (const f of new Set([home, ...made])) rmSync(f, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
