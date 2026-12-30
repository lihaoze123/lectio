#!/usr/bin/env bash
# 由 package-windows.sh 调用：在 NSH 写的安装脚本上补几样，再编译出安装程序。
#   scripts/windows-setup.sh NSH写的.iss 输出.exe　应用文件夹在 .iss 旁边
# NSH 的安装脚本管开始菜单和卸载，但不登记文件类型，刚装好时双击 .lectio 会问用什么打开。
# 登记用的名字和 NSH 启动时写的一样，见 nsh-platform-windows 的 linking.rs。
set -euo pipefail
iss=$1
out=$(cygpath -m "$2")
iscc='/c/Program Files (x86)/Inno Setup 6/ISCC.exe'
[[ -x $iscc ]] || { echo '需要 Inno Setup 6。' >&2; exit 1; }
curl -fsSL --retry 3 -o "${iss%/*}/zh.isl" https://raw.githubusercontent.com/jrsoftware/issrc/is-6_7_1/Files/Languages/Unofficial/ChineseSimplified.isl
echo "7d544b9bb1d142cfa11f2e5d3cc8abe2e55f8e066c5124e3772675aa236e1278 *${iss%/*}/zh.isl" | sha256sum -c
{
  cat <<'X'
[Setup]
ChangesAssociations=yes
[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "zh"; MessagesFile: "zh.isl"
[Registry]
Root: HKCU; Subkey: "Software\Classes\.lectio"; ValueType: string; ValueData: "dev.lectio.reader.1"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\dev.lectio.reader.1"; ValueType: string; ValueData: "Lectio"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\dev.lectio.reader.1\DefaultIcon"; ValueType: string; ValueData: "{app}\Lectio.exe,0"
Root: HKCU; Subkey: "Software\Classes\dev.lectio.reader.1\shell\open\command"; ValueType: string; ValueData: """{app}\Lectio.exe"" ""%1"""
X
  sed '1s/^\xEF\xBB\xBF//' "$iss"
} > "$iss.full.iss"
name=${out##*/}
MSYS_NO_PATHCONV=1 "$iscc" /Q "/O$(cygpath -w "${out%/*}")" "/F${name%.exe}" "$(cygpath -w "$iss.full.iss")"
