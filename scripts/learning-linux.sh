#!/usr/bin/env bash
# 在仓库根目录执行 nix develop -c bash scripts/learning-linux.sh。
# Linux GTK 宿主由 nsh run --headless 在 Xvfb 上启动，只连接本脚本的新端口。
set -euo pipefail
cd "$(dirname "$0")/../apps/reader"
export GDK_BACKEND=x11 GDK_SCALE=1
unset WAYLAND_DISPLAY WAYLAND_SOCKET

exec python3 -u - <<'PY'
import json
import os
import signal
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

if not Path("Learning.tsx").exists() or not Path("src/learning/content.generated.ts").exists():
    sys.exit("缺少 Learning.tsx 或编译后的教材，无法启动恢复走查。")

def launch(root, records, title, steps):
    # A fresh process group owns this dev server and all its display/host children.
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    print(title)
    log = root / "host.log"
    env = dict(os.environ, LECTIO_LEARNING_DIR=str(records), XDG_DATA_HOME=str(root / ("data-" + port)))
    with log.open("w") as output:
        host = subprocess.Popen(
            ["nsh", "run", "Learning.tsx", "--target", "linux", "--headless", "--offline",
             "--window-size", "1280x900", "--port", port],
            env=env, start_new_session=True, stdin=subprocess.DEVNULL,
            stdout=output, stderr=subprocess.STDOUT,
        )
        try:
            deadline = time.monotonic() + 180
            while " connected, build" not in log.read_text(errors="replace"):
                if host.poll() is not None or time.monotonic() > deadline:
                    raise RuntimeError("Linux 宿主未就绪")
                time.sleep(0.2)
            subprocess.run(["nsh", "test", "--attach=" + port], input=steps, text=True,
                           check=True, timeout=60, env=env)
        except Exception:
            print(log.read_text(errors="replace"), file=sys.stderr)
            raise
        finally:
            for sig in (signal.SIGTERM, signal.SIGKILL):
                try:
                    os.killpg(host.pid, sig)
                except ProcessLookupError:
                    break
                try:
                    host.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    pass
            host.wait()

def read_drill(records, count):
    saved = json.loads((records / "state.json").read_text())
    assert saved["pending"] == [] and len(saved["evidence_ids"]) == count
    state = saved["state"]
    assert state["route"] == "drill" and state["active"] == "lectio.virtual-memory"
    drill = state["progress"][state["active"]]["drafts"][0]["drill"]
    assert drill["mode"] == "daily" and drill["index"] == 0 and drill["choice"] == 0
    assert len(drill["answers"]) == count and not drill["summary"]
    assert saved["evidence_ids"] == [a["id"] for a in drill["answers"]]
    return drill

draft_ui = """
await app.waitFor("drill-choice-0")
await app.waitUntil(() => app.accessibility("drill-choice-0")?.checked === "true")
if (!app.enabled("drill-commit") || app.shows("drill-feedback") || app.shows("store-error"))
  throw Error("草稿应已选中、可检查且尚未判题")
"""

with tempfile.TemporaryDirectory(prefix="lectio-learning-") as temp:
    root = Path(temp).resolve()
    live = root / "original"
    evidence = live / "evidence.jsonl"
    launch(root, live, "1/5　初次选择，不提交", """
for (const id of ["book-0", "tab-practice", "practice-daily", "drill-choice-0"]) {
  await app.waitFor(id)
  await app.press(id)
}
""" + draft_ui)
    draft = read_drill(live, 0)
    assert not evidence.exists() or not evidence.read_bytes()
    question = draft["questions"][0]
    assert question["id"] == "fifo-victim" and question["correct"] != 0
    feedback_ui = """
await app.waitFor("drill-feedback")
await app.waitFor("drill-reason")
const expected = %s
if (app.texts("drill-reason").join("") !== expected.feedback[0] ||
    !app.texts().includes("正确答案　" + expected.options[expected.correct]) ||
    app.shows("store-error"))
  throw Error("反馈与原题快照不符，或保存失败")
if (app.accessibility("drill-choice-0")?.checked !== "true" || app.enabled("drill-choice-0"))
  throw Error("判题后未锁定原始选择")
if (!app.shows("drill-explanation")) await app.press("drill-why")
await app.waitFor("drill-explanation")
if (app.texts("drill-explanation").join("") !== expected.explanation)
  throw Error("完整解析与原题快照不符")
await app.press("drill-why")
await app.waitUntil(() => !app.shows("drill-explanation"))
""" % json.dumps(question)

    launch(root, live, "2/5　恢复草稿，检查一次", draft_ui + """
await app.press("drill-commit")
""" + feedback_ui)
    checked = read_drill(live, 1)
    assert checked["id"] == draft["id"] and checked["questions"] == draft["questions"]
    original = evidence.read_bytes()
    assert original.endswith(b"\n") and len(original.splitlines()) == 1
    event = json.loads(original)
    assert event["session"] == draft["id"] and event["question"] == question
    assert event["id"] == checked["answers"][0]["id"] and event["mode"] == "daily"
    assert event["choice"] == 0 and event["correct"] is False

    launch(root, live, "3/5　重启恢复同一次反馈，不重复提交", feedback_ui)
    assert read_drill(live, 1) == checked and evidence.read_bytes() == original

    restored = root / "restored"
    restored.mkdir()
    for name in ("state.json", "evidence.jsonl"):
        (restored / name).write_bytes((live / name).read_bytes())
    launch(root, restored, "4/5　仅用两份个人文件恢复，验证错题列表重建", feedback_ui + """
await app.press("drill-pause")
await app.waitFor("practice-resume")
await app.waitFor("重练独立练习错题")
""")
    assert (restored / "evidence.jsonl").read_bytes() == original

    damaged = original + b'{"id":'
    (restored / "evidence.jsonl").write_bytes(damaged)
    before = (restored / "state.json").read_bytes()
    launch(root, restored, "5/5　截断副本末行，提示错误并保留现场", """
await app.waitFor("store-error")
""")
    assert (restored / "state.json").read_bytes() == before
    assert (restored / "evidence.jsonl").read_bytes() == damaged
    assert evidence.read_bytes() == original
    print("Linux 五次独立启动通过。正式提交共一条，原始记录保持一致。")
PY
