#!/usr/bin/env bash
# 新阅读器真的写文件、真的重启。在仓库根目录执行 nix develop -c bash scripts/restart-reader.sh。
# 数据放在临时目录，不碰这台机器上的学习记录。
set -euo pipefail
cd "$(dirname "$0")/../apps/reader"
export GDK_BACKEND=x11 GDK_SCALE=1
unset WAYLAND_DISPLAY WAYLAND_SOCKET

exec python3 -u - <<'PY'
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
from pathlib import Path

OWN = "dev.lectio.halving"

def launch(root, title, steps, until=lambda: True):
    # 每次都是新进程，做完直接杀掉，不给它收尾的机会。
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    print(title)
    log = root / "host.log"
    env = dict(os.environ, XDG_DATA_HOME=str(root / "data"))
    with log.open("w") as output:
        host = subprocess.Popen(
            ["nsh", "run", "Reader.tsx", "--target", "linux", "--headless", "--offline",
             "--window-size", "1280x700", "--port", port],
            env=env, start_new_session=True, stdin=subprocess.DEVNULL, stdout=output, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 180
            while " connected, build" not in log.read_text(errors="replace"):
                if host.poll() is not None or time.monotonic() > deadline:
                    raise RuntimeError("Linux 宿主未就绪")
                time.sleep(0.1)
            subprocess.run(["nsh", "test", "--attach=" + port], input=steps, text=True, check=True, timeout=60, env=env)
            deadline = time.monotonic() + 5
            while not until():
                if time.monotonic() > deadline:
                    raise RuntimeError("没有存下来")
                time.sleep(0.05)
        except Exception:
            print(log.read_text(errors="replace"))
            raise
        finally:
            for sig in (signal.SIGKILL,):
                try:
                    os.killpg(host.pid, sig)
                except ProcessLookupError:
                    pass
            host.wait()

with tempfile.TemporaryDirectory(prefix="lectio-reader-") as temp:
    root = Path(temp).resolve()
    folder = lambda: next(iter((root / "data").glob("*/Learning")), None)
    name = lambda id: hashlib.sha256(id.encode()).hexdigest()
    def read(path):
        file = folder() and folder() / path
        return json.loads(file.read_text()) if file and file.exists() else {}
    record = lambda: read(f"records/{name(OWN)}.json").get("progress", {})

    launch(root, "1/3　第一次打开，选深色，读自带的课", """
await app.waitFor("welcome")
await app.press("welcome-next")
await app.press("scheme-2")
await app.press("welcome-next")
await app.press("welcome-next")
await app.press("begin")
await app.waitFor("paper")
""", lambda: record().get("last") == "halving" and read("settings.json").get("welcomed"))
    assert read("settings.json")["choices"]["scheme"] == "dark"

    # 一门课的文件已经放好，书架还没来得及写。
    (folder() / "courses").mkdir()
    shutil.copy("ext/lesson-native/starter.lectio", folder() / "courses" / (name(OWN) + ".lectio"))
    launch(root, "2/3　被杀掉后重开，不再引导，接着读", """
await app.waitFor("learn")
if (app.shows("welcome")) throw Error("又走了一遍引导")
await app.press("settings")
await app.waitFor("scheme-2")
if (app.accessibility("scheme-2")?.checked !== "true") throw Error("深色没有留住")
await app.press("size-1")
""", lambda: read("settings.json")["choices"]["size"] == 1.15)

    # 写到一半断电的样子。
    path = folder() / "settings.json"
    path.write_text(path.read_text()[:20])
    before = record()
    launch(root, "3/3　设置坏了用上一份，学习记录不动", """
await app.waitFor("learn")
if (app.shows("welcome")) throw Error("上一份没有用上")
""")
    assert record() == before
print("新阅读器三次独立启动通过。")
PY
