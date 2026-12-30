#!/usr/bin/env bash
# 在调用者新建的 Xvfb 里，像装好的一样运行解开的 deb。断网，看不到开发工具。
# 默认直接打开应用。后面给一段 sh 脚本就运行它。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 || $# == 4 ]] || die '用法：scripts/linux/run-isolated.sh Ubuntu测试根目录 解开的deb 临时个人目录 [脚本]'
root=$(realpath -e -- "$1")
deb=$(realpath -e -- "$2")
profile=$(realpath -e -- "$3")
[[ "$root" != / && -x "$root/usr/bin/fc-match" ]] || die '请先准备 Ubuntu 测试根目录。'
[[ "$profile" != / && -d "$profile" ]] || die '请提供独立的临时个人目录。'
[[ -x "$deb/usr/lib/dev.lectio.reader/Lectio" ]] || die 'deb 没有解开完整。'
[[ ${DISPLAY:-} =~ ^:([0-9]+)([.]0)?$ ]] || die '请提供独立的本机 Xvfb DISPLAY。'
socket="/tmp/.X11-unix/X${BASH_REMATCH[1]}"
[[ -S $socket ]] || die "X11 套接字不存在，检查 $DISPLAY。"
# 改动只写在内存里，不碰 Ubuntu 目录和解开的 deb。
exec "${BWRAP:-bwrap}" --unshare-all --die-with-parent --clearenv \
    --overlay-src "$root" --overlay-src "$deb" --tmp-overlay / \
    --proc /proc --dev /dev --tmpfs /home --tmpfs /tmp \
    --dir /tmp/.X11-unix --ro-bind "$socket" "$socket" --bind "$profile" /home/reader --chdir /home/reader \
    --setenv PATH /usr/bin --setenv HOME /home/reader --setenv LANG C.UTF-8 --setenv DISPLAY "$DISPLAY" \
    --setenv GDK_BACKEND x11 --setenv GSK_RENDERER cairo --setenv GTK_A11Y none \
    --setenv LD_BIND_NOW 1 --setenv GSETTINGS_BACKEND memory \
    -- /bin/sh -euc "${4:-exec Lectio}"
