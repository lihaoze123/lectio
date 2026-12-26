#!/usr/bin/env bash
# 只测试自产、可信的完整归档。在外层 Xvfb 中观察无网络的纯运行环境。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 ]] || die '用法：scripts/linux/smoke-reader.sh Ubuntu测试根目录 阅读器归档 新证据目录'
root=$(realpath -e -- "$1")
archive=$(realpath -e -- "$2")
out=$(realpath -m -- "$3")
for tool in "${BWRAP:-bwrap}" Xvfb xdotool magick; do
    command -v "$tool" >/dev/null || die "缺少验收工具 $tool"
done
[[ "$root" != / && -x "$root/usr/bin/fc-match" ]] || die '请先准备 Ubuntu 测试根目录。'
[[ $(sha256sum < "$archive") == "$(cut -d' ' -f1 < "$archive.sha256")  -" ]] || die '归档 SHA-256 不匹配。'
mkdir -m 700 -- "$out"
sha256sum < "$archive" > "$out/sha256.txt"
work=$(mktemp -d)
# shellcheck disable=SC2329  # 由 EXIT trap 调用。
cleanup() {
    for pid in "${runner:-}" "${xserver:-}"; do
        if [[ -n "$pid" ]]; then
            kill "$pid" 2>/dev/null || true
            wait "$pid" 2>/dev/null || true
        fi
    done
    rm -rf -- "$work"
}
trap 'cleanup' EXIT
mkdir "$work/home"
tar --no-same-owner -xzf "$archive" -C "$work"
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY
Xvfb -displayfd 3 -screen 0 1280x960x24 -nolisten tcp -noreset \
    3>"$work/display" >"$out/xvfb.log" 2>&1 &
xserver=$!
for _ in {1..100}; do
    [[ -s "$work/display" ]] && break
    sleep 0.05
done
[[ -s "$work/display" ]] || die "Xvfb 未启动，详见 $out/xvfb.log。"
DISPLAY=":$(cat "$work/display")"
export DISPLAY
"$(dirname "$0")/run-isolated.sh" "$root" "$work/Lectio" "$work/home" >"$out/runtime.log" 2>&1 &
runner=$!
for _ in {1..150}; do
    kill -0 "$runner" 2>/dev/null || break
    if win=$(xdotool search --onlyvisible --name Lectio 2>/dev/null); then
        win=${win%%$'\n'*}
        sleep 1
        magick import -window "$win" "$out/window.png"
        {
            xdotool getwindowname "$win"
            xdotool getwindowgeometry "$win"
            magick identify -format '%wx%h %k colors\n' "$out/window.png"
        } | tee "$out/window.txt"
        [[ $(magick identify -format '%k' "$out/window.png") -gt 1 ]] || die '捕获到纯色窗口。'
        kill -0 "$runner"
        printf '请检查 %s/window.png 和 runtime.log 中的界面与诊断。\n' "$out"
        exit 0
    fi
    sleep 0.1
done
tail -20 "$out/runtime.log" >&2
die '未观察到 Lectio 窗口。'
