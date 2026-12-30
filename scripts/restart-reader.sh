#!/usr/bin/env bash
# 阅读器真的写文件、真的重启。在仓库根目录执行 nix develop -c bash scripts/restart-reader.sh。
# 数据放在临时目录，不碰这台机器上的学习记录。
set -euo pipefail
cd "$(dirname "$0")/../apps/reader"
# 界面跟着系统语言走，下面按中文核对。
export GDK_BACKEND=x11 GDK_SCALE=1 LANG=zh_CN.UTF-8 LANGUAGE=zh_CN
unset LC_ALL LC_MESSAGES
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

def launch(root, title, steps, until=lambda: True, entry="App.tsx"):
    # 每次都是新进程，做完直接杀掉，不给它收尾的机会。
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    print(title)
    log = root / "host.log"
    # 第一次要从头编译宿主，慢的机器上要很久。
    env = dict(os.environ, XDG_DATA_HOME=str(root / "data"))
    with log.open("w") as output:
        host = subprocess.Popen(
            ["nsh", "run", entry, "--target", "linux", "--headless",
             "--window-size", "1280x700", "--port", port],
            env=env, start_new_session=True, stdin=subprocess.DEVNULL, stdout=output, stderr=subprocess.STDOUT)
        try:
            deadline = time.monotonic() + 1800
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

    launch(root, "1/4　第一次打开，选深色，读自带的课", """
await app.waitFor("welcome")
await app.press("welcome-next")
await app.waitFor("scheme-2")
await app.press("scheme-2")
await app.press("welcome-next")
await app.waitFor("size-1")
await app.press("welcome-next")
await app.waitFor("begin")
await app.press("begin")
await app.waitFor("paper")
""", lambda: record().get("last") == "halving" and read("settings.json").get("welcomed"))
    assert read("settings.json")["choices"]["scheme"] == "dark"

    # 一门课的文件已经放好，书架还没来得及写。
    (folder() / "courses").mkdir()
    shutil.copy("ext/lesson-native/starter.lectio", folder() / "courses" / (name(OWN) + ".lectio"))
    launch(root, "2/4　被杀掉后重开，不再引导，接着读", """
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
    launch(root, "3/4　设置坏了用上一份，学习记录不动", """
await app.waitFor("learn")
if (app.shows("welcome")) throw Error("上一份没有用上")
""")
    assert record() == before

    # 系统的保存窗口没法自动点，由这个临时入口替它回答，其余都是真的。
    out = root / "导出.lectio"
    probe = Path(f"ExportProbe{os.getpid()}.tsx")
    try:
        probe.write_text(f"""import {{ FileDialog }} from "nsh/desktop";
import "./App";
(FileDialog as any).saveFile = async () => {json.dumps(str(out))};
""")
        launch(root, "4/4　导出课程，和放进去的一样", f"""
await app.waitFor("learn")
await app.press("tab-shelf")
await app.press("more-{OWN}")
await app.press("export-lectio")
await app.waitFor("已导出 .lectio")
""", entry=str(probe))
    finally:
        probe.unlink(missing_ok=True)
    assert out.read_bytes() == Path("ext/lesson-native/starter.lectio").read_bytes()
print("阅读器四次独立启动通过。")
PY
