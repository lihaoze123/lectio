#!/usr/bin/env bash
# 在 Windows 的 Git Bash 里试用打好的包：装上，双击一门课，再卸载。不要在自己用着 Lectio 的电脑上跑。
#   scripts/smoke-windows.sh 安装包所在目录 新证据目录
# 截图要自己看一眼。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 2 && ! -e $2 ]] || die '用法：scripts/smoke-windows.sh 安装包所在目录 新证据目录'
home=$(cygpath -u "$LOCALAPPDATA")/Programs/Lectio
[[ ! -e $home ]] || die "已经装了 Lectio：$home"
dist=$(cd "$1" && pwd -P)
mkdir -p "$2"
out=$(cd "$2" && pwd -P)
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
(cd "$dist" && sha256sum -c SHA256SUMS)
shot() {
  powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    \$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    \$i = New-Object Drawing.Bitmap \$b.Width, \$b.Height
    [Drawing.Graphics]::FromImage(\$i).CopyFromScreen(\$b.Location, [Drawing.Point]::Empty, \$b.Size)
    \$i.Save('$(cygpath -w "$out")\\$1.png')" || echo '截不了屏'
}
setup=$(echo "$dist"/Lectio-*-setup.exe)
MSYS_NO_PATHCONV=1 "$setup" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER
[[ -f $home/Lectio.exe ]] || die "没有装到 $home。"
cp apps/reader/ext/lesson-native/starter.lectio "$work/course.lectio"
kit=$home/print
LECTIO_PAGE=$(cygpath -w "$kit/page.html") "$kit/lectio.exe" export "$(cygpath -w "$work/course.lectio")" --to html -o "$(cygpath -w "$out/course.html")"
LECTIO_PRINT_FONTS=$(cygpath -w "$kit/fonts") "$kit/lectio.exe" export "$(cygpath -w "$work/course.lectio")" --to pdf -o "$(cygpath -w "$out/course.pdf")"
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
! reg query 'HKCU\Software\Classes\.lectio' >/dev/null 2>&1 || die '卸载后 .lectio 还登记着。'
[[ -f $kept ]] || die '卸载时把学习记录也删了。'
echo "请看 $out 里的 screen.png 和 course.pdf。"
