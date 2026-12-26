#!/usr/bin/env bash
# Keep the prototype check out of the learner's actual data directory.
set -euo pipefail
cd "$(dirname "$0")/../apps/reader"
sandbox=$(mktemp -d)
stop_host() {
  if [[ -n ${host:-} ]]; then
    kill "$host" 2>/dev/null || true
    wait "$host" || true
    unset host
  fi
}
trap 'stop_host; rm -rf -- "$sandbox"' EXIT
export XDG_DATA_HOME="$sandbox"
# A standalone nsh test creates fresh data for every launch. For a restart
# test use two ordinary development hosts with the same temporary data root.
run_session() {
  local port
  port=$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
  nsh run Prototype.tsx --target linux --port "$port" >"$sandbox/host.log" 2>&1 </dev/null &
  host=$!
  for ((i=0; i<900; i++)); do
    kill -0 "$host" 2>/dev/null || break
    if grep -q ' connected, build' "$sandbox/host.log"; then
      nsh test --attach="$port"
      stop_host
      return
    fi
    sleep 0.2
  done
  cat "$sandbox/host.log" >&2
  return 1
}

run_session <<'JS'
// Wait for GTK to commit focus and the button state before the next activation.
async function press(id) {
  await app.waitUntil(() => app.layout(id)?.clipped === false && app.enabled(id))
  await app.wait(180)
  await app.press(id)
  await app.wait(280)
}
await press("outline-toggle")
await app.waitFor("demo")
await press("demo")
await app.wait(1250)
await press("inline-next")
await press("jump-quiz")
await app.wait(1250)
await app.waitFor("choice-0")
const prompt = app.layout("quiz-prompt")
const first = app.layout("choice-0"), second = app.layout("choice-1")
if (Math.abs(first.y - prompt.y - prompt.height - 8) > 1) throw Error("题干与选项间距不一致")
if (first.y !== second.y || first.width !== second.width || first.height !== second.height)
  throw Error("同级选项尺寸或对齐不一致")
if(app.enabled("submit")) throw Error("未选答案时应禁用提交")
await press("choice-0")
await app.waitUntil(() => app.enabled("submit"))
await press("submit")
await app.waitFor("回答有误")
await app.waitFor("explanation")
await app.waitUntil(() => app.layout("retry")?.clipped === false)
await app.wait(250)
if (Math.abs(app.layout("quiz-prompt").y - prompt.y) > 1 || app.layout("retry").clipped)
  throw Error("自测反馈未留出足够空间")
await press("review")
await app.wait(1250)
if(app.layout("inline-panel").clipped) throw Error("无法回到推演")
await press("jump-quiz")
await app.wait(1250)
await press("retry")
await app.waitFor("submit")
await app.waitUntil(() => app.layout("choice-1")?.clipped === false)
if(app.enabled("submit")) throw Error("重试未清空选择")
await press("choice-1")
await app.waitUntil(() => app.enabled("submit"))
await press("submit")
await app.waitFor("回答正确")
JS

run_session <<'JS'
await app.setViewport(390,840)
await app.setColorScheme("dark")
await app.wait(400)
await app.press("jump-quiz")
await app.wait(1250)
await app.waitFor("第 2 次作答，选择了“否”")
if (app.layout("last-answer").clipped || app.layout("retry").clipped)
  throw Error("恢复后首次跳转未显示答题记录和重试入口")
await app.press("settings-toggle")
await app.waitFor("size-1")
await app.wait(350)
await app.press("size-1")
await app.press("close-right")
await app.wait(450)
if (app.layout("retry").clipped) throw Error("调整字号后脱离页底")
await app.waitFor("回答正确")
JS

node --input-type=module <<'JS'
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const path=process.env.XDG_DATA_HOME+"/dev.lectio.reader/prototype/attempts.jsonl"
const events=readFileSync(path,"utf8").trimEnd().split("\n").map(line=>JSON.parse(line))
assert.deepEqual(events.map(e=>[e.attempt,e.response,e.earned]),[[1,0,0],[2,1,1]])
assert.equal(events[0].snapshot.target,"belady")
assert.notEqual(events[0].id,events[1].id)
JS
