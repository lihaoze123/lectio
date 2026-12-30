#!/usr/bin/env bash
# 阅读器的原生依赖用提交好的版本，也就是 apps/reader/native.lock。NSH 把锁放在不提交的
# .nsh 里，干净的环境会重新挑版本。编译前运行一次，已有的锁不动。
# --check 在编译后运行，看用的是不是那一份。--save 换了依赖以后重新记下。
# 另一处阅读器的副本写在最后。
set -euo pipefail
cd "$(dirname "$0")/.."
mode=
case "${1:-}" in --check|--save) mode=$1; shift ;; esac
app=${1:-apps/reader}
used=$app/.nsh/rust/Cargo.lock
case "$mode" in
--check) cmp "$used" apps/reader/native.lock || { echo "原生依赖和 apps/reader/native.lock 不一样，确认后运行 scripts/native-lock.sh --save" >&2; exit 1; } ;;
--save) cp "$used" apps/reader/native.lock ;;
*) mkdir -p "${used%/*}"; [[ -e $used ]] || cp apps/reader/native.lock "$used" ;;
esac
