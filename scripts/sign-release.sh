#!/usr/bin/env bash
# 给一个版本的安装包写更新清单并签名，应用靠它找到新版。
#   scripts/sign-release.sh 安装包所在目录 私钥文件
# 目录里要有 Linux 和 macOS 的 .tar.gz、Windows 的 .zip，清单写在旁边。私钥不进仓库，公钥在 apps/reader/nsh.json。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 2 && -d $1 && -s $2 ]] || die '用法：scripts/sign-release.sh 安装包所在目录 私钥文件'
dist=$(realpath -- "$1")
key=$(realpath -- "$2")
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json; print(json.load(open("apps/reader/nsh.json"))["version"])')
notes=docs/releases/$version
[[ -s $notes.md && -s $notes.en.md ]] || die "还没写 $notes.md 和 $notes.en.md。"
page=https://github.com/lihaoze123/lectio/releases
nsh update-manifest --entry apps/reader --key "$key" --notes "$notes.md" --notes "en=$notes.en.md" \
    --base-url "$page/download/v$version" --link "ios=$page/latest" --link "android=$page/latest" -o "$dist" \
    "$dist/Lectio-$version-linux-x86_64.tar.gz" "$dist/Lectio-$version-macos-aarch64.tar.gz" "$dist/Lectio-$version-windows-x86_64.zip"
python3 -I - "$dist/latest.json" "$version" <<'PY'
import json, sys
made = json.load(open(sys.argv[1]))
assert made["version"] == sys.argv[2], "版本不对"
missing = {"linux-x86_64", "windows-x86_64", "macos-aarch64", "ios", "android"} - set(made["platforms"])
assert not missing, f"清单里缺少 {missing}"
PY
[[ -s $dist/latest.json.sig ]] || die '没有签名。'
