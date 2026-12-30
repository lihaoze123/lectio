#!/usr/bin/env bash
# 在 nix develop 里运行。备好桌面版导出网页和 PDF 要用的东西，放进 target/print。
# 开发时新阅读器从这里找，打包时整个文件夹放在程序旁边，叫 print。
# 字体不在里面，开发时用 LECTIO_PRINT_FONTS 指的那些；打包时要放进 print/fonts。
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build -q --release -p lectio-press
[[ -s target/press/page.html ]] || scripts/build-page.sh
mkdir -p target/print
cp -f target/release/lectio-press target/press/page.html target/print/
