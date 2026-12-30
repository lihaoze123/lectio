#!/usr/bin/env bash
# 在新的 Arch 容器里以 root 运行：用 pacman 装上打好的包，再打开一门课。AppImage 也在这里试。
#   docker run --rm -v "$PWD:/src:ro" -v 安装包所在目录:/dist:ro -v 证据目录:/out archlinux:base \
#     /src/scripts/linux/smoke-arch.sh /dist /out
# 证据目录里的截图要自己看一眼。NixOS 开了 AppImage 的 binfmt 时，容器里的 AppImage 会起不来。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 2 && -e /etc/arch-release && $EUID == 0 ]] || die '用法：在 Arch 容器里 scripts/linux/smoke-arch.sh 安装包所在目录 证据目录'
here=$(cd "$(dirname "$0")" && pwd -P)
dist=$(realpath -e -- "$1")
mkdir -p "$2"
out=$(realpath -e -- "$2")
(cd "$dist" && sha256sum -c SHA256SUMS)
# 下载站有时太慢，断开了就再来。已经下好的不会重下。
get() {
    for _ in 1 2 3 4; do
        pacman "$@" --noconfirm --disable-download-timeout >>"$out/pacman.log" && return
    done
    die 'pacman 没有装上，见 pacman.log。'
}
get -Syu --needed xorg-server-xvfb xdotool imagemagick noto-fonts-cjk
get -U "$dist"/Lectio-*.pkg.tar.zst
[[ -z $(pacman -Qk lectio | grep -v ' 0 missing') ]] || die '装好的文件不全。'
useradd -m reader
work=/home/reader
cp "$here/../../apps/reader/ext/lesson-native/starter.lectio" "$work/course.lectio"
install -m755 "$dist"/Lectio-*.AppImage "$work/Lectio.AppImage"
chown -R reader: "$work"
Xvfb :7 -screen 0 1280x960x24 -nolisten tcp >"$out/xvfb.log" 2>&1 &
sleep 2
export DISPLAY=:7
as() { runuser -u reader -- env HOME="$work" LANG=C.UTF-8 GDK_BACKEND=x11 GSK_RENDERER=cairo GTK_A11Y=none "$@"; }
cd "$work"
[[ $(as gio info -a standard::content-type course.lectio) == *application/x-lectio* ]] || die '系统不认得 .lectio。'
[[ $(as gio mime application/x-lectio) == *dev.lectio.reader.desktop* ]] || die '.lectio 没有交给 Lectio。'
kit=/usr/lib/dev.lectio.reader/print
as LECTIO_PRINT_FONTS="$kit/fonts" "$kit/lectio" export course.lectio --to pdf

# 开着、画得出来、存得下东西，才算数。
try() {
    local name=$1 win=
    shift
    rm -rf "$work/.local"
    as "$@" >"$out/$name.log" 2>&1 &
    for _ in {1..300}; do
        win=$(xdotool search --onlyvisible --name Lectio 2>/dev/null | head -1) && [[ -n $win ]] && break
        sleep 0.1
    done
    [[ -n $win ]] || { tail -20 "$out/$name.log" >&2; die "$name 没有打开窗口。"; }
    sleep 4
    magick import -window "$win" "$out/$name.png"
    [[ $(magick identify -format '%k' "$out/$name.png") -gt 1 ]] || die "$name 是纯色窗口。"
    [[ -n $(find "$work/.local/share/dev.lectio.reader/Learning" -name '*.json') ]] || die "$name 没有存下任何东西。"
    pkill -u reader
    sleep 1
}
try package gio open course.lectio
# 容器里没有 FUSE，让它解开再运行。
try appimage APPIMAGE_EXTRACT_AND_RUN=1 ./Lectio.AppImage course.lectio
pacman -R --noconfirm lectio >>"$out/pacman.log"
[[ ! -e /usr/lib/dev.lectio.reader ]] || die '没有卸载干净。'
printf '请看 %s 里的 package.png 和 appimage.png。\n' "$out"
