#!/usr/bin/env python3
"""由 package-reader.sh 调用：把处理好的应用文件夹打成 .tar.gz、.deb 和 Arch 的 .pkg.tar.zst。

.deb 以 NSH 打的那份为底，换进处理过的程序，补上 .lectio 的类型定义和依赖。Arch 包装的是同样的文件。
同样的内容打出同样的字节。
"""

from compression import zstd
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

stage, app, out, config = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], json.load(open(sys.argv[4]))
[kind] = config["fileTypes"]
[mime] = kind["mimeTypes"]
SUMMARY = "Offline interactive courses"
# 系统里要有的。中文字体不是必需，但没有它界面全是方框。
DEPENDS = "libc6 (>= 2.39), libgcc-s1, libgtk-4-1 (>= 4.14), gsettings-desktop-schemas, fonts-noto-cjk"
TYPE = f"""<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="{mime}">
    <comment>Lectio course</comment>
    <comment xml:lang="zh_CN">Lectio 课程</comment>
    <sub-class-of type="application/zip"/>
{"".join(f'    <glob pattern="*.{end}"/>' for end in kind["extensions"])}
  </mime-type>
</mime-info>
"""


def tar(files):
    """路径 → 内容和权限；内容是字符串时是符号链接。上级文件夹自动补齐。"""
    done, made = io.BytesIO(), set()
    with tarfile.open(fileobj=done, mode="w", format=tarfile.GNU_FORMAT) as t:
        for name, (data, mode) in sorted(files.items()):
            for up in reversed(Path(name).parents[:-1]):
                if up not in made:
                    made.add(up)
                    info = tarfile.TarInfo(f"{up}/")
                    info.type, info.mode = tarfile.DIRTYPE, 0o755
                    t.addfile(info)
            info = tarfile.TarInfo(name)
            info.mode = mode
            if isinstance(data, str):
                info.type, info.linkname = tarfile.SYMTYPE, data
                t.addfile(info)
            else:
                info.size = len(data)
                t.addfile(info, io.BytesIO(data))
    return done.getvalue()


def gz(data):
    return gzip.compress(data, mtime=0)


def ar(parts):
    done = b"!<arch>\n"
    for name, data in parts:
        done += f"{name:<16}{0:<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}`\n".encode() + data + b"\n" * (len(data) % 2)
    return done


def unar(data):
    at, parts = 8, {}
    while at < len(data):
        name, size = data[at : at + 16].decode().strip().rstrip("/"), int(data[at + 48 : at + 58])
        parts[name] = data[at + 60 : at + 60 + size]
        at += 60 + size + size % 2
    return parts


own = {
    str(path.relative_to(app)): (path.read_bytes(), 0o755 if path.stat().st_mode & 0o100 else 0o644)
    for path in app.rglob("*")
    if path.is_file()
}
Path(out + ".tar.gz").write_bytes(gz(tar({f"{app.name}/{name}": file for name, file in own.items()})))

[deb] = stage.glob("*.deb")
parts = unar(deb.read_bytes())
home = f"usr/lib/{config['id']}/"
files = {}
with tarfile.open(fileobj=io.BytesIO(parts["data.tar.gz"])) as t:
    for info in t:
        if info.issym():
            files[info.name] = (info.linkname, 0o777)
        elif info.isfile() and not info.name.startswith(home):
            files[info.name] = (t.extractfile(info).read(), info.mode)
for name, file in own.items():
    # 桌面入口和图标在 usr/share 里已经有一份。
    if not name.startswith(config["id"]):
        files[home + name] = file
files[f"usr/share/mime/packages/{config['id']}.xml"] = (TYPE.encode(), 0o644)
for name, (data, mode) in files.items():
    if name.endswith(".desktop"):
        data = data.replace(b"Categories=Utility;", b"Categories=Education;")
        assert b"Categories=Education;" in data and mime.encode() in data
        files[name] = (data, mode)

with tarfile.open(fileobj=io.BytesIO(parts["control.tar.gz"])) as t:
    control = t.extractfile("control").read().decode()
fields = dict(line.split(": ", 1) for line in control.splitlines() if ": " in line and not line.startswith(" "))
size = sum(len(data) for data, _ in files.values() if isinstance(data, bytes))
fields |= {"Installed-Size": str(size // 1024), "Depends": DEPENDS, "Section": "education", "Description": SUMMARY}
control = "".join(f"{key}: {value}\n" for key, value in fields.items())
sums = "".join(f"{hashlib.md5(data).hexdigest()}  {name}\n" for name, (data, _) in sorted(files.items()) if isinstance(data, bytes))
Path(out + ".deb").write_bytes(
    ar(
        [
            ("debian-binary", b"2.0\n"),
            ("control.tar.gz", gz(tar({"control": (control.encode(), 0o644), "md5sums": (sums.encode(), 0o644)}))),
            ("data.tar.gz", gz(tar(files))),
        ]
    )
)

# pacman 先读 .PKGINFO，它要排在最前面，按名字排正好如此。版本里不能有连字符。
files["usr/share/licenses/lectio/LICENSE"] = own["licenses/Lectio.txt"]
info = f"""pkgname = lectio
pkgbase = lectio
pkgver = {config["version"].replace("-", "")}-1
pkgdesc = {SUMMARY}
url = https://github.com/lihaoze123/lectio
builddate = 0
packager = Lectio
size = {sum(len(data) for data, _ in files.values() if isinstance(data, bytes))}
arch = x86_64
license = Apache-2.0
depend = glibc
depend = libgcc
depend = gtk4
depend = gsettings-desktop-schemas
optdepend = noto-fonts-cjk: 显示中文，已有别的中文字体就不用装
"""
Path(out + ".pkg.tar.zst").write_bytes(zstd.compress(tar({".PKGINFO": (info.encode(), 0o644), **files}), 15))
