#!/usr/bin/env bash
# 复测 package-reader.sh 打出的包：断网，在 Ubuntu 的运行库里，像装好的一样用。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 ]] || die '用法：scripts/linux/smoke-reader.sh Ubuntu测试根目录 安装包所在目录 新证据目录'
here=$(cd "$(dirname "$0")" && pwd -P)
root=$(realpath -e -- "$1")
dist=$(realpath -e -- "$2")
out=$(realpath -m -- "$3")
for tool in "${BWRAP:-bwrap}" Xvfb xdotool magick; do
    command -v "$tool" >/dev/null || die "缺少验收工具 $tool"
done
(cd "$dist" && sha256sum -c SHA256SUMS)
mkdir -m 700 -- "$out"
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
mkdir "$work"/{deb,home}
ar p "$dist"/Lectio-*.deb data.tar.gz | tar --no-same-owner -xz -C "$work/deb"
cp "$here/../../apps/reader/ext/lesson-native/starter.lectio" "$work/home/course.lectio"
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
# 前两行是装 deb 时系统自己会做的事。之后由系统决定用谁打开文件，和双击一样。
# shellcheck disable=SC2016  # 由沙箱内的 sh 展开。
"$here/run-isolated.sh" "$root" "$work/deb" "$work/home" '
    update-mime-database /usr/share/mime
    printf "[MIME Cache]\napplication/x-lectio=dev.lectio.reader.desktop;\n" > /usr/share/applications/mimeinfo.cache
    test ! -e /nix
    for tool in nix cargo rustc gcc nsh node; do
        if command -v "$tool"; then echo "发现开发工具 $tool" >&2; exit 1; fi
    done
    /lib64/ld-linux-x86-64.so.2 --list /usr/lib/dev.lectio.reader/Lectio
    kind=$(gio info -a standard::content-type course.lectio)
    echo "$kind"
    case $kind in *application/x-lectio*) ;; *) exit 1 ;; esac
    kit=/usr/lib/dev.lectio.reader/print
    LECTIO_PAGE=$kit/page.html $kit/lectio export course.lectio --to html
    LECTIO_PRINT_FONTS=$kit/fonts $kit/lectio export course.lectio --to pdf
    echo ready
    gio open course.lectio
    sleep 60
' >"$out/runtime.log" 2>&1 &
runner=$!
for _ in {1..300}; do
    kill -0 "$runner" 2>/dev/null || break
    if win=$(xdotool search --onlyvisible --name Lectio 2>/dev/null); then
        win=${win%%$'\n'*}
        sleep 3
        magick import -window "$win" "$out/window.png"
        [[ $(magick identify -format '%k' "$out/window.png") -gt 1 ]] || die '捕获到纯色窗口。'
        kill -0 "$runner"
        cp "$work/home"/course.{html,pdf} "$out/"
        [[ $(find "$work/home/.local/share/dev.lectio.reader/Learning" -name '*.json' | wc -l) -gt 0 ]] || die '没有存下任何东西。'
        printf '请看 %s/window.png、course.pdf 和 runtime.log。\n' "$out"
        exit 0
    fi
    sleep 0.1
done
tail -20 "$out/runtime.log" >&2
die '没有看到 Lectio 窗口。'
