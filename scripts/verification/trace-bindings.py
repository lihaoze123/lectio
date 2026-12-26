"""Replay a real FIFO course on Linux using ephemeral NSH ports and a fresh Vault."""
import argparse
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import time

ROOT = Path(__file__).resolve().parents[2]
READER = ROOT / "apps/reader"
COURSE = ROOT / "examples/courses/fifo-pair"


def launch(out, name, commands):
    env = dict(os.environ, GDK_BACKEND="x11", GDK_SCALE="1", LECTIO_HOME=str(out / "user"),
               XDG_DATA_HOME=str(out / "data"))
    for key in ["WAYLAND_DISPLAY", "WAYLAND_SOCKET", "LECTIO_PREVIEW"]:
        env.pop(key, None)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    log = out / (name + ".log")
    with log.open("w") as f:
        host = subprocess.Popen(
            ["nsh", "run", "App.tsx", "--target", "linux", "--offline", "--headless",
             "--window-size", "1120x850", "--port", port],
            cwd=READER, stdout=f, stderr=subprocess.STDOUT, env=env,
            start_new_session=True, stdin=subprocess.DEVNULL,
        )
        try:
            deadline = time.monotonic() + 900
            while " connected, build" not in log.read_text(errors="replace"):
                if host.poll() is not None or time.monotonic() > deadline:
                    raise RuntimeError(f"原生窗口未启动，查看 {log}")
                time.sleep(0.2)
            source = "const directory = " + json.dumps(str(out)) + "\n" + commands
            subprocess.run(["nsh", "test", "--attach=" + port], cwd=READER, input=source,
                           text=True, check=True, timeout=90, env=env)
        finally:
            for sig in [signal.SIGTERM, signal.SIGKILL]:
                try:
                    os.killpg(host.pid, sig)
                except ProcessLookupError:
                    break
                try:
                    host.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    pass
            host.wait()


def check(out, submitted, prediction=False):
    [file] = list((out / "user/Vault/packages").glob("*/state.json"))
    snapshot = json.loads(file.read_text())
    assert snapshot["pending"] == []
    assert len(snapshot["evidence_ids"]) == int(submitted)
    progress = snapshot["state"]["progress"]["lectio.fifo-pair"]
    for name in ["pair:original", "pair:reorder"]:
        assert progress["traces"][name] == {"frames": 4, "step": 7, "compare": False}
    assert "pair:control" not in progress["traces"]
    attempt = progress["activities"]["first"]
    assert attempt["checked"] is submitted and attempt["work"]["values"] == ["4"]
    assert attempt["frozen"]["captured"] == {"frames": 3, "queue": [4, 1, 2], "next": 5}
    if prediction:
        other = progress["activities"]["second"]
        assert other["checked"] and other["work"]["values"] == ["2"]
        assert other["id"] != attempt["id"]
        assert other["frozen"]["captured"] == {"frames": 4, "queue": [2, 1, 3, 4], "next": 5}
    else:
        assert "second" not in progress["activities"]
    journal = file.with_name("evidence.jsonl")
    if submitted:
        [event] = [json.loads(s) for s in journal.read_text().splitlines()]
        assert event["question"] == attempt["frozen"]
        assert event["correct"] and event["session"] == attempt["id"]
    else:
        assert not journal.exists() or not journal.read_bytes()
    return attempt["id"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="构建、导入、改动推演并重启后提交。请在项目 Nix 环境运行。")
    parser.add_argument("directory", type=Path, help="新建的隔离证据目录")
    args = parser.parse_args()
    out = args.directory.resolve()
    out.mkdir(exist_ok=False, parents=True)
    build = subprocess.run(
        ["cargo", "build", "--locked", "--offline", "-p", "lectio", "--message-format=json"],
        cwd=ROOT, check=True, stdout=subprocess.PIPE, text=True,
    )
    [cli] = [obj["executable"] for obj in map(json.loads, build.stdout.splitlines())
             if obj.get("executable") and obj["target"]["name"] == "lectio"]
    package = out / "fifo.lectio"
    for cmd in [["test", COURSE], ["build", COURSE, "-o", package], ["inspect", "--package", package]]:
        subprocess.run([cli, *cmd], check=True)

    launch(out, "draft", """
await app.waitFor("path-import")
await app.press("path-import")
await app.type("file-path", directory + "/fifo.lectio")
await app.press("inspect-path")
await app.waitFor("confirm-import")
await app.press("confirm-import")
await app.waitFor("learning")
if (app.shows("learn-now")) await app.press("learn-now")
if (app.shows("lecture-pair")) await app.press("lecture-pair")
if (!app.shows("experiment-original") && app.shows("rail-pair")) await app.press("rail-pair")
const start = "activity-first-start"
await app.waitFor(start)
await app.scroll("reading", app.layout(start).y - 440)
await app.press(start)
await app.press(start)
const input = "activity-first-part-0-input"
await app.waitFor(input)
await app.type(input, "4")
await app.scroll("reading", app.layout("expand-reorder").y - 550)
await app.press("expand-reorder")
await app.waitFor("full-trace")
await app.press("fifo-capacity-4")
await app.press("fifo-next")
await app.press("collapse-trace")
await app.waitFor(input)
await app.scroll("reading", app.layout(input).y - 430)
await app.screenshot(directory + "/before.png")
""")
    original = check(out, False)
    launch(out, "submit", """
const input = "activity-first-part-0-input"
await app.waitFor(input)
if (app.value(input) !== "4") throw Error("草稿未恢复")
await app.scroll("reading", app.layout(input).y - 380)
await app.press("activity-first-submit")
await app.waitFor("activity-first-replay")
await app.screenshot(directory + "/after.png")
""")
    assert check(out, True) == original
    launch(out, "resume", """
await app.waitFor("activity-first-replay")
if (app.shows("store-error")) throw Error("证据恢复失败")
await app.screenshot(directory + "/resume.png")
await app.press("to-shelf")
await app.waitFor("to-settings")
await app.press("to-settings")
await app.waitFor("theme-2")
await app.press("theme-2")
await app.press("motion-1")
await app.press("experiment-1")
await app.press("scale-2")
await app.press("to-shelf")
await app.waitFor("learn-now")
await app.press("learn-now")
if (app.shows("lecture-pair")) await app.press("lecture-pair")
const start = "activity-second-start"
await app.waitFor("activity-first-replay")
await app.scroll("reading", 720)
await app.waitFor(start)
if (app.shows("experiment-reorder")) throw Error("未切换到静态讲解")
await app.scroll("reading", app.layout(start).y - 470)
await app.press(start)
const input = "activity-second-part-0-input"
await app.waitFor(input)
await app.type(input, "2")
await app.press("activity-second-submit")
await app.waitFor("activity-second-replay")
await app.scroll("reading", app.layout("activity-second-replay").y - 670)
await app.screenshot(directory + "/static.png")
""")
    assert check(out, True, True) == original
    launch(out, "static", """
await app.waitFor("activity-second-replay")
if (app.shows("store-error")) throw Error("第二题未恢复")
if (!app.texts().join("").includes("换出第 2 页")) throw Error("回放不符")
""")
    assert check(out, True, True) == original
    print("草稿、联动、冻结、静态自查和唯一提交已从独立进程复核。证据保存在", out)
