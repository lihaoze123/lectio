#!/usr/bin/env bash
# 在 nix develop .#package 内运行。打出 Linux 的四种包，先跑 scripts/build-print.sh。
set -euo pipefail

die() { printf '%s\n' "$*" >&2; exit 1; }
cargo_options=(--offline)
export CARGO_NET_OFFLINE=true
if [[ ${1:-} == --fetch-deps ]]; then
    shift
    cargo_options=()
    export CARGO_NET_OFFLINE=false
fi
[[ $# == 2 ]] || die '用法：scripts/linux/package-reader.sh [--fetch-deps] Ubuntu测试根目录 输出目录'
[[ $(uname -sm) == 'Linux x86_64' ]] || die '目前只打包 Linux x86_64。'
[[ $(nsh --version) == 'nsh 0.11.0 '* ]] || die '请先进入本项目的 nix develop .#package。'

repo=$(cd "$(dirname "$0")/../.." && pwd -P)
libs=$(realpath -e -- "$1/usr/lib/x86_64-linux-gnu")
dest=$(realpath -m -- "$2")
print="$repo/target/print"
[[ -x "$print/lectio" && -s "$print/page.html" && -d "$print/fonts" ]] || die '请先运行 scripts/build-print.sh。'
version=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$repo/apps/reader/nsh.json")
# 更新时按这个名字找。
package="Lectio-$version-linux-x86_64"
kinds=(tar.gz deb pkg.tar.zst AppImage)
for file in "${kinds[@]/#/$package.}" SHA256SUMS; do
    [[ ! -e "$dest/$file" && ! -L "$dest/$file" ]] || die "请使用新输出目录，已存在 $file。"
done
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{src,abi,home,out}
tar -C "$repo" --exclude=target --exclude=.nsh --exclude=node_modules --exclude=dist \
    -cf - Cargo.toml Cargo.lock crates apps/reader | tar -C "$work/src" -xf -
# 从兼容基准取得开发链接名。混用本机 Graphene 会把新版本 libm 引回链接过程。
for name in libc.so.6 libm.so.6 libgtk-4.so.1 libgraphene-1.0.so.0 libvulkan.so.1 \
    libharfbuzz.so.0 libfontconfig.so.1 libpangoft2-1.0.so.0 libpangocairo-1.0.so.0 \
    libpango-1.0.so.0 libgobject-2.0.so.0 libglib-2.0.so.0 libgio-2.0.so.0 \
    libcairo.so.2 libgdk_pixbuf-2.0.so.0 libcairo-gobject.so.2; do
    [[ -f "$libs/$name" ]] || die "缺少 $name，请先运行 scripts/linux/ubuntu-runtime.py。"
    ln -s "$libs/$name" "$work/abi/${name%.*}"
done

# 由 nix develop 提供 lld。显式搜索兼容 ABI，以免绑定构建机较新的 libm 符号。
CARGO_HOME=$(realpath -m -- "${CARGO_HOME:-$HOME/.cargo}")
# NSH 0.11.0 的 --offline 只限制 Cargo。保留构建工具缓存，避免重复获取 TypeScript。
XDG_CACHE_HOME=$(realpath -m -- "${XDG_CACHE_HOME:-$HOME/.cache}")
export CARGO_HOME XDG_CACHE_HOME
if [[ $CARGO_NET_OFFLINE == true && ! -x "$XDG_CACHE_HOME/nsh/typescript-7.0.2-linux-x64/package/lib/tsc" ]]; then
    die '缺少 NSH 使用的 TypeScript 7.0.2 缓存，首次构建可用 --fetch-deps。'
fi
export HOME="$work/home" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config"
export CARGO_TARGET_DIR="$work/target" RUSTC_WRAPPER=''
# QuickJS 的 C 源码也会把 __FILE__ 写进断言。
export CFLAGS="${CFLAGS:-} -ffile-prefix-map=$work=/build"
flags=(-C link-arg=-fuse-ld=lld "-Lnative=$work/abi" "--remap-path-prefix=$work=/build"
       "--remap-path-prefix=$CARGO_HOME=/cargo" "--remap-path-prefix=/nix/store=/toolchain")
printf -v encoded '%s\037' "${flags[@]}"
export CARGO_ENCODED_RUSTFLAGS="${encoded%$'\037'}"
cd "$work/src/apps/reader"
# NSH 为 runner 建立独立工作区，先检查原生模块本身的锁文件。
cargo metadata --manifest-path ext/lesson-native/Cargo.toml --locked --format-version 1 \
    --filter-platform x86_64-unknown-linux-gnu "${cargo_options[@]}" > /dev/null
cp nsh.lock "$work/nsh.lock"
"$repo/scripts/native-lock.sh" "$PWD"
# NSH package 即使遇到类型错误也可能继续打包。
nsh check App.tsx "${cargo_options[@]}"
cmp -s nsh.lock "$work/nsh.lock" || die 'NSH 锁文件已过期，请先检查并更新依赖。'
nsh package App.tsx --target linux --format deb "${cargo_options[@]}" -o "$work/stage"

app="$work/stage/Lectio"
bin="$app/Lectio"
[[ -x "$bin" && -s "$app/nsh/bundle.nshc" && -s "$app/nsh/app.json" ]] || die 'NSH 交付目录不完整。'
# 先清空字符串再删除标签，避免 patchelf 0.15 把原路径留在 .dynstr。
patchelf --set-interpreter /lib64/ld-linux-x86-64.so.2 --set-rpath '' "$bin"
patchelf --remove-rpath "$bin"
if LC_ALL=C grep -aFq -e /nix/store/ -e "$work/" -e "$repo/" -e "$CARGO_HOME/" "$bin"; then
    die '可执行文件仍带有本机构建路径。'
fi
[[ $(patchelf --print-interpreter "$bin") == /lib64/ld-linux-x86-64.so.2 && -z $(patchelf --print-rpath "$bin") ]] || die 'ELF 路径检查失败。'
max=$(readelf --version-info "$bin" | grep -Eo 'GLIBC_[0-9.]+' | sort -Vu | tail -1)
[[ $(printf '%s\n' "$max" GLIBC_2.39 | sort -V | tail -1) == GLIBC_2.39 ]] || die "运行库版本过新：$max"
printf '所需 glibc 最高符号版本 %s\n' "$max"
install -Dm644 "$(dirname "$(command -v nsh)")/../share/licenses/nsh/LICENSE-APACHE" "$app/licenses/NSH-APACHE.txt"
install -Dm644 src/ui/design/fonts/OFL.txt "$app/licenses/Geist-OFL.txt"
install -m644 "$repo/LICENSE" "$app/licenses/Lectio.txt"
install -m644 "$repo/docs/linux/RUN.md" "$app/README.md"
install -m644 "$repo/docs/licenses/"*.txt "$app/licenses/"
cp -r --no-preserve=mode -- "$print" "$app/print"
chmod 755 "$app/print/lectio"
python3 "$repo/scripts/linux/pack.py" "$work/stage" "$app" "$work/out/$package" "$repo/apps/reader/nsh.json"
# AppImage 是同一个文件夹压成一个文件，前面接上官方的启动程序。
image="$work/image"
cp -r -- "$app" "$image"
ln -s Lectio "$image/AppRun"
ln -s dev.lectio.reader.png "$image/.DirIcon"
sed -i 's/^Categories=.*/Categories=Education;/' "$image/dev.lectio.reader.desktop"
install -m644 "$LECTIO_APPIMAGE/LICENSE" "$image/licenses/AppImage-runtime.txt"
SOURCE_DATE_EPOCH=0 mksquashfs "$image" "$work/image.squashfs" -quiet -no-progress -root-owned -comp zstd
cat "$LECTIO_APPIMAGE/runtime" "$work/image.squashfs" > "$work/out/$package.AppImage"
chmod 755 "$work/out/$package.AppImage"
cd "$work/out"
sha256sum "${kinds[@]/#/$package.}" > SHA256SUMS
mkdir -p "$dest"
cp --update=none-fail -- "${kinds[@]/#/$package.}" SHA256SUMS "$dest/"
ls -l "$dest"
