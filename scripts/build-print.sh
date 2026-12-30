#!/usr/bin/env bash
# 在 nix develop 里运行。备好桌面版导出网页和 PDF 要用的东西，放进 target/print。
# 开发时阅读器从这里找，打包时整个文件夹放在程序旁边，叫 print。
# lectio 是静态链接的，和 npm 包里的同一个。字体裁到两万多个常用汉字，见 flake.nix 的 print-fonts。
set -euo pipefail
cd "$(dirname "$0")/.."
nix develop .#release -c bash -c '
  export CARGO_TARGET_DIR=target/sdk-build
  export RUSTFLAGS="--remap-path-prefix=$PWD=/lectio --remap-path-prefix=$HOME=/home -C strip=symbols"
  export CFLAGS_x86_64_unknown_linux_musl="-ffile-prefix-map=$HOME=/home"
  cargo build -q --release -p lectio
'
[[ -s target/press/page.html ]] || scripts/build-page.sh
fonts=$(nix build --no-link --print-out-paths .#print-fonts)
mkdir -p target/print/fonts
cp -f target/sdk-build/x86_64-unknown-linux-musl/release/lectio target/press/page.html target/print/
install -m644 "$fonts"/* target/print/fonts/
