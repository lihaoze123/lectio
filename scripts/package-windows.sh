#!/usr/bin/env bash
# 在 Windows 的 Git Bash 里打包，再装上试一遍。GitHub 的 Windows 上跑的就是它，见 .github/workflows/release.yml。
#   scripts/package-windows.sh 新的输出目录　要先备好 target/print/{page.html,fonts}
# 需要 Rust、nsh 0.11.0、Inno Setup 6 和 7-Zip。会真的装上再卸载，不要在自己用着 Lectio 的电脑上跑。
# 包没有签名，第一次打开时 Windows 会提醒。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 && ! -e $1 ]] || die '用法：scripts/package-windows.sh 新的输出目录'
[[ ${OS:-} == Windows_NT ]] || die '要在 Windows 上运行。'
[[ $(nsh --version) == 'nsh 0.11.0 '* ]] || die '需要 nsh 0.11.0。'
iscc='/c/Program Files (x86)/Inno Setup 6/ISCC.exe'
[[ -x $iscc ]] || die '需要 Inno Setup 6。'
home=$(cygpath -u "$LOCALAPPDATA")/Programs/Lectio
[[ ! -e $home ]] || die "已经装了 Lectio：$home"
mkdir -p "$1/dist" "$1/startup"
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
for exe in "$app/Lectio.exe" "$app/print/lectio.exe"; do
  objdump -p "$exe" | grep 'DLL Name' | sort -u
  ! objdump -p "$exe" | grep -qiE 'DLL Name: (vcruntime|msvcp|api-ms-win-crt)' || die "${exe##*/} 要另装 VC++ 运行库。"
done
(cd "$work/stage" && 7z a -tzip -mx9 -bso0 "$(cygpath -w "$out/dist/$package.zip")" Lectio)
# NSH 写好的安装脚本管文件关联、开始菜单和卸载。放进了东西，要重新编译。
iss=$(find "$work/stage" -maxdepth 2 -name '*.iss')
[[ -f $iss ]] || { ls -l "$work/stage" >&2; die 'NSH 没有写出安装脚本。'; }
cp "$iss" "$out/startup/setup.iss"
MSYS_NO_PATHCONV=1 "$iscc" /Qp "/O$(cygpath -w "$work/setup")" "/F$package-setup" "$(cygpath -w "$iss")"
cp "$work/setup/$package-setup.exe" "$out/dist/"
(cd "$out/dist" && sha256sum --text "$package"* > SHA256SUMS)

# 装上，双击一门课，再卸载。
shot() {
  powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    \$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    \$i = New-Object Drawing.Bitmap \$b.Width, \$b.Height
    [Drawing.Graphics]::FromImage(\$i).CopyFromScreen(\$b.Location, [Drawing.Point]::Empty, \$b.Size)
    \$i.Save('$(cygpath -w "$out/startup")\\$1.png')" || echo '截不了屏'
}
MSYS_NO_PATHCONV=1 "$out/dist/$package-setup.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER
[[ -f $home/Lectio.exe ]] || die "没有装到 $home。"
cp ext/lesson-native/starter.lectio "$work/course.lectio"
kit=$home/print
LECTIO_PAGE=$(cygpath -w "$kit/page.html") "$kit/lectio.exe" export "$(cygpath -w "$work/course.lectio")" --to html -o "$(cygpath -w "$out/startup/course.html")"
LECTIO_PRINT_FONTS=$(cygpath -w "$kit/fonts") "$kit/lectio.exe" export "$(cygpath -w "$work/course.lectio")" --to pdf -o "$(cygpath -w "$out/startup/course.pdf")"
powershell -NoProfile -Command "Invoke-Item '$(cygpath -w "$work/course.lectio")'"
kept=
for _ in {1..60}; do
  kept=$(find "$(cygpath -u "$APPDATA")" "$(cygpath -u "$LOCALAPPDATA")" -path '*dev.lectio.reader*Learning*' -name '*.json' 2>/dev/null | head -1 || true)
  [[ -n $kept ]] && break
  sleep 1
done
sleep 5
shot screen
tasklist | grep -i '^Lectio.exe' || die '应用没有在运行。'
[[ -n $kept ]] || die '打开课程后没有存下任何东西。'
echo "学习记录在 $kept"
taskkill //IM Lectio.exe //F
sleep 2
MSYS_NO_PATHCONV=1 "$home/unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES
for _ in {1..30}; do [[ -e $home/Lectio.exe ]] || break; sleep 1; done
[[ ! -e $home/Lectio.exe ]] || die '没有卸载干净。'
[[ -f $kept ]] || die '卸载时把学习记录也删了。'
ls -l "$out/dist"
