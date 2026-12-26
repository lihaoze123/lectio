#!/usr/bin/env python3
"""用 Ubuntu 24.04 发布日的 amd64 运行库组装一次性兼容性测试环境。"""

import argparse
import concurrent.futures
import hashlib
import lzma
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


# 来自 noble/InRelease 的 SHA-256，固定发布日的索引，不随更新源滚动。
INDEX = "dists/noble/main/binary-amd64/Packages.xz"
DIGEST = "2a6a199e1031a5c279cb346646d594993f35b1c03dd4a82aaa0323980dd92451"
MIRROR = "https://archive.ubuntu.com/ubuntu/"
# 图形运行库、字体、设置和桌面资源。特意排除开发工具、用户会话及网络服务。
PACKAGES = """
adwaita-icon-theme coreutils dash dconf-gsettings-backend fontconfig fontconfig-config fonts-dejavu-core fonts-dejavu-mono
fonts-noto-cjk fonts-noto-color-emoji fonts-noto-core gcc-14-base gsettings-desktop-schemas hicolor-icon-theme humanity-icon-theme libavahi-client3 libavahi-common-data libavahi-common3
libblkid1 libbrotli1 libbsd0 libbz2-1.0 libc-bin libc6 libcairo-gobject2 libcairo-script-interpreter2 libcairo2
libcap2 libcolord2 libcom-err2 libcups2t64 libdatrie1 libdbus-1-3 libdconf1 libdeflate0
libelf1t64 libepoxy0 libexpat1 libffi8 libfontconfig1 libfreetype6 libfribidi0 libgcc-s1
libgcrypt20 libgdk-pixbuf-2.0-0 libgdk-pixbuf2.0-bin libgdk-pixbuf2.0-common libglib2.0-0t64 libglib2.0-bin libglib2.0-data libgmp10
libgnutls30t64 libgpg-error0 libgraphene-1.0-0 libgraphite2-3 libgssapi-krb5-2 libgtk-4-1 libgtk-4-common libharfbuzz0b
libhogweed6t64 libicu74 libidn2-0 libjbig0 libjpeg-turbo8 libjpeg8 libk5crypto3 libkeyutils1
libkrb5-3 libkrb5support0 liblcms2-2 liblerc4 liblz4-1 liblzma5 liblzo2-2 libmd0
libmount1 libncursesw6 libnettle8t64 libp11-kit0 libpango-1.0-0 libpangocairo-1.0-0 libpangoft2-1.0-0 libpcre2-8-0
libpixman-1-0 libpng16-16t64 libproc2-0 librsvg2-2 librsvg2-common libselinux1 libsharpyuv0 libssl3t64
libstdc++6 libsystemd0 libtasn1-6 libthai-data libthai0 libtiff6 libtinfo6 libudev1
libunistring5 libvulkan1 libwayland-client0 libwayland-egl1 libwebp7 libx11-6 libx11-data libxau6
libxcb-render0 libxcb-shm0 libxcb1 libxcursor1 libxdamage1 libxdmcp6 libxext6 libxfixes3
libxi6 libxinerama1 libxkbcommon0 libxml2 libxrandr2 libxrender1 libzstd1 shared-mime-info
ubuntu-mono xkb-data zlib1g
""".split()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Ubuntu 软件包缓存目录")
    parser.add_argument("root", type=Path, help="尚不存在的测试根目录")
    parser.add_argument("--download", action="store_true", help="联网补全缓存，默认离线")
    args = parser.parse_args()
    if args.root.exists() or args.root.is_symlink():
        parser.error("为防覆盖，请指定新的根目录")
    args.cache.mkdir(parents=True, exist_ok=True)
    args.root.parent.mkdir(parents=True, exist_ok=True)

    def fetch(path, digest):
        file = args.cache / Path(path).name
        if not file.is_file():
            if not args.download:
                raise SystemExit(f"缓存缺少 {file}，可加 --download 获取")
            with tempfile.NamedTemporaryFile(dir=args.cache) as tmp:
                subprocess.run(
                    ["curl", "-fsS", "--retry", "2", "--max-time", "240", MIRROR + path],
                    check=True, stdout=tmp,
                )
                tmp.seek(0)
                if hashlib.sha256(tmp.read()).hexdigest() != digest:
                    raise SystemExit(f"{path} 的 SHA-256 不匹配，停止下载")
                os.link(tmp.name, file)
        elif hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"{file} 的 SHA-256 不匹配，请核对并清除该缓存文件")
        return file

    with lzma.open(fetch(INDEX, DIGEST), "rt") as f:
        records = f.read().strip().split("\n\n")
    index = {}
    for record in records:
        fields = dict(re.findall(r"^(Package|Filename|SHA256): (.+)$", record, re.M))
        index[fields["Package"]] = fields["Filename"], fields["SHA256"]
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        files = list(pool.map(lambda name: fetch(*index[name]), PACKAGES))

    with tempfile.TemporaryDirectory(dir=args.root.parent) as tmp:
        root = Path(tmp) / "runtime"
        root.mkdir()
        for package in files:
            # 仅读取 data.tar，不运行软件包安装脚本。
            subprocess.run(["bash", "-euo", "pipefail", "-c", """
                payload=$(ar t "$1" | grep -E '^data[.]tar[.](xz|zst)$')
                if [[ $payload == *.zst ]]; then opt=--zstd; else opt=--xz; fi
                ar p "$1" "$payload" | tar "$opt" --no-same-owner --no-same-permissions -C "$2" -xf -
            """, "extract", package, root], check=True)
        for name in ["lib", "lib64", "bin", "sbin"]:
            old = root / name
            if old.is_dir():
                shutil.copytree(old, root / "usr" / name, symlinks=True, dirs_exist_ok=True)
                shutil.rmtree(old)
            old.symlink_to(f"usr/{name}")
        for name in ["dev", "proc", "home", "opt", "run", "tmp", "var/cache/fontconfig"]:
            (root / name).mkdir(exist_ok=True, parents=True)
        uid, gid = os.getuid(), os.getgid()
        (root / "etc/passwd").write_text(f"reader:x:{uid}:{gid}:reader:/home/reader:/bin/sh\n")
        (root / "etc/group").write_text(f"reader:x:{gid}:\n")
        subprocess.run([
            os.getenv("BWRAP", "bwrap"), "--unshare-all", "--clearenv",
            "--setenv", "PATH", "/usr/bin", "--setenv", "LANG", "C.UTF-8",
            "--bind", root, "/", "--proc", "/proc", "--dev", "/dev", "--chdir", "/",
            "--", "/bin/sh", "-euc", """
                test ! -e /nix || { echo '请用标准 bubblewrap，当前版本自动挂载 /nix' >&2; exit 1; }
                glib-compile-schemas /usr/share/glib-2.0/schemas
                /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders --update-cache
                update-mime-database /usr/share/mime
                fc-cache -f
                fc-match 'Noto Sans CJK SC'
            """,
        ], check=True)
        root.rename(args.root)
    print(f"{args.root} 已准备好，来自 {len(files)} 个已校验的软件包。")


if __name__ == "__main__":
    main()
