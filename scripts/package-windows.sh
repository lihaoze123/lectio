#!/usr/bin/env bash
# 在 Windows 的 Git Bash 里打包。GitHub 的 Windows 上跑的就是它，见 .github/workflows/release.yml。
# 打好以后用 scripts/smoke-windows.sh 装上试一遍。
#   scripts/package-windows.sh 新的输出目录　要先备好 target/print/{page.html,fonts}
# 需要 Rust、nsh 0.11.0、Inno Setup 6 和 7-Zip。
# 包没有签名，第一次打开时 Windows 会提醒。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 && ! -e $1 ]] || die '用法：scripts/package-windows.sh 新的输出目录'
[[ ${OS:-} == Windows_NT ]] || die '要在 Windows 上运行。'
[[ $(nsh --version) == 'nsh 0.11.0 '* ]] || die '需要 nsh 0.11.0。'
mkdir -p "$1/dist"
out=$(cd "$1" && pwd -P)
cd "$(dirname "$0")/.."
repo=$PWD
[[ -s target/print/page.html && -d target/print/fonts ]] || die '缺少 target/print 里的 page.html 和 fonts。'
version=$(jq -r .version apps/reader/nsh.json | tr -d '\r')
package=Lectio-$version-windows-x86_64
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
# 不靠读者电脑上有没有 VC++ 运行库。
export RUSTFLAGS='-C target-feature=+crt-static'
cargo build --release -p lectio
scripts/native-lock.sh
cd apps/reader
nsh check App.tsx
nsh package App.tsx --target windows -o "$(cygpath -w "$work/stage")"
app=$work/stage/Lectio
[[ -f $app/Lectio.exe ]] || { ls -R "$work/stage" | head -40 >&2; die 'NSH 交付目录不完整。'; }
mkdir -p "$app/licenses"
cp -R "$repo/target/print" "$app/print"
cp "$repo/target/release/lectio.exe" "$app/print/"
cp "$repo/LICENSE" "$app/licenses/Lectio.txt"
cp src/ui/design/fonts/OFL.txt "$app/licenses/Geist-OFL.txt"
cp "$repo"/docs/licenses/*.txt "$app/licenses/"
objdump=$(command -v objdump || echo "/c/Program Files/LLVM/bin/llvm-objdump.exe")
for exe in "$app/Lectio.exe" "$app/print/lectio.exe"; do
  "$objdump" -p "$exe" | grep 'DLL Name' | sort -u
  ! "$objdump" -p "$exe" | grep -qiE 'DLL Name: (vcruntime|msvcp|api-ms-win-crt)' || die "${exe##*/} 要另装 VC++ 运行库。"
done
(cd "$work/stage" && 7z a -tzip -mx9 -bso0 "$(cygpath -w "$out/dist/$package.zip")" Lectio)
iss=$(find "$work/stage" -maxdepth 2 -name '*.iss')
[[ -f $iss ]] || { ls -l "$work/stage" >&2; die 'NSH 没有写出安装脚本。'; }
"$repo/scripts/windows-setup.sh" "$iss" "$out/dist/$package-setup.exe"
(cd "$out/dist" && sha256sum --text "$package"* > SHA256SUMS)
ls -l "$out/dist"
