#!/usr/bin/env bash
# Additional checks for a graphical Linux session. Never attaches to a running project.
set -euo pipefail
cd "$(dirname "$0")/../apps/reader"
nsh test --target linux M1.tsx <<'JS'
async function jump(id){
  if(!app.shows(id)){
    await app.press("outline-toggle")
    await app.waitFor(id)
    await app.wait(360)
  }
  await app.press(id)
}
await jump("demo")
await app.wait(500)
await app.waitFor("figure-ready")
const before = app.layout("inline-panel")
if (!before || before.clipped) throw Error("演示未完整显示，请使用高度至少 600 点的测试窗口")
if(app.enabled("inline-reset")) await app.press("inline-reset")
await app.press("inline-next")
await app.press("inline-toggle")
await app.waitFor("full-next")
await app.press("full-next")
await app.press("full-toggle")
await app.wait(400)
if(!app.texts().includes("第 2 步")) throw Error("游标未保留")
if(Math.abs(app.layout("inline-panel").y-before.y)>1) throw Error("阅读位置已改变")
await app.press("inline-frames")
if(!app.texts().includes("第 2 步")) throw Error("比较容量时丢失了步骤")
await jump("compare")
await app.wait(500)
if(app.layout("pane-1").clipped) throw Error("未定位到对照栏")
await jump("quiz")
await app.wait(500)
if(app.layout("quiz-title").clipped) throw Error("未定位到测评预览")
await jump("top")
await app.wait(500)
if(app.layout("section-title").clipped) throw Error("未回到开头")
JS
