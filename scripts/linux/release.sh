#!/usr/bin/env bash
# 从头打出 Linux 安装包，再在隔离环境里试用一遍。发布流程和本机跑同一份：
#   nix develop .#package -c scripts/linux/release.sh 新的输出目录
# 安装包在输出目录的 dist，截图和日志在 startup。
set -euo pipefail
[[ $# == 1 && ! -e $1 ]] || { echo '用法：scripts/linux/release.sh 新的输出目录' >&2; exit 1; }
mkdir -p -- "$1"
out=$(realpath -- "$1")
cd "$(dirname "$0")/../.."
[[ -d packages/compiler/node_modules ]] || npm --prefix packages/compiler ci
work=$(mktemp -d)
trap 'chmod -R u+w -- "$work"; rm -rf -- "$work"' EXIT
# 网页壳总是重新做，免得带上旧的。
scripts/build-page.sh
scripts/build-print.sh
python3 -I scripts/linux/ubuntu-runtime.py --download "${XDG_CACHE_HOME:-$HOME/.cache}/lectio/ubuntu" "$work/ubuntu"
scripts/linux/package-reader.sh --fetch-deps "$work/ubuntu" "$out/dist"
scripts/linux/smoke-reader.sh "$work/ubuntu" "$out/dist" "$out/startup"
