#!/usr/bin/env bash
# 在调用者新建的 Xvfb 会话中启动已解包程序。第三个参数是专用测试目录。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 ]] || die '用法：scripts/linux/run-isolated.sh Ubuntu测试根目录 Lectio程序目录 临时个人目录'
root=$(realpath -e -- "$1")
app=$(realpath -e -- "$2")
profile=$(realpath -e -- "$3")
[[ "$root" != / && -x "$root/usr/bin/fc-match" ]] || die '请先准备 Ubuntu 测试根目录。'
[[ "$profile" != / && -d "$profile" ]] || die '请提供独立的临时个人目录。'
[[ -x "$app/Lectio" && -s "$app/nsh/bundle.nshc" ]] || die 'Lectio 目录不完整。'
[[ ${DISPLAY:-} =~ ^:([0-9]+)([.]0)?$ ]] || die '请提供独立的本机 Xvfb DISPLAY。'
socket="/tmp/.X11-unix/X${BASH_REMATCH[1]}"
[[ -S $socket ]] || die "X11 套接字不存在，检查 $DISPLAY。"
# 只挂载已解包应用、一次性个人目录和本次创建的 X11 套接字。
# shellcheck disable=SC2016  # 下方单引号中的变量由沙箱内的 sh 展开。
exec "${BWRAP:-bwrap}" --unshare-all --die-with-parent --clearenv \
    --ro-bind "$root" / --proc /proc --dev /dev --tmpfs /home --tmpfs /opt --tmpfs /tmp \
    --dir /tmp/.X11-unix --ro-bind "$socket" "$socket" \
    --ro-bind "$app" /opt/Lectio --bind "$profile" /home/reader --chdir /home/reader \
    --setenv PATH /usr/bin --setenv HOME /home/reader --setenv LANG C.UTF-8 --setenv DISPLAY "$DISPLAY" \
    --setenv GDK_BACKEND x11 --setenv GSK_RENDERER cairo --setenv GTK_A11Y none \
    --setenv LD_BIND_NOW 1 --setenv GSETTINGS_BACKEND memory \
    -- /bin/sh -euc '
        test ! -e /nix
        test "$(id -u)" -ne 0
        for tool in nix cargo rustc gcc nsh node; do
            if command -v "$tool"; then echo "发现开发工具 $tool" >&2; exit 1; fi
        done
        id; ls /; ls /opt/Lectio; cat /proc/net/dev
        fc-match "Noto Sans CJK SC"
        /lib/x86_64-linux-gnu/libc.so.6
        /lib64/ld-linux-x86-64.so.2 --list /opt/Lectio/Lectio
        exec /opt/Lectio/Lectio
    '
