#!/usr/bin/env bash
# 在仓库根的 nix develop 中构建 Linux 作者工具。输出目录必须尚不存在。
set -euo pipefail
out=$(realpath -m -- "${1:?用法: scripts/author/package.sh 输出目录}")
cd "$(dirname "$0")/../.."
case $(uname -sm) in
  'Linux x86_64') target=x86_64-unknown-linux-gnu; loader=/lib64/ld-linux-x86-64.so.2 ;;
  'Linux aarch64') target=aarch64-unknown-linux-gnu; loader=/lib/ld-linux-aarch64.so.1 ;;
  *) echo '需要 Linux x86_64 或 aarch64 主机。' >&2; exit 1 ;;
esac
[[ ! -e "$out" ]] || { echo "目录已存在，请另选路径 $out" >&2; exit 1; }
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}/author"
export RUSTFLAGS="${RUSTFLAGS:-} -C link-arg=-fuse-ld=lld -C strip=symbols --remap-path-prefix=$HOME=home --remap-path-prefix=/nix/store=toolchain --remap-path-prefix=$PWD=lectio"
cargo build --release --locked --offline -p lectio
mkdir -p -- "$(dirname "$out")"
stage=$(mktemp -d "$(dirname "$out")/lectio-author.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
install -m 755 "$CARGO_TARGET_DIR/release/lectio" "$stage/lectio"
# Clear old string-table bytes too. Merely dropping DT_RUNPATH leaves build paths in the binary.
patchelf --set-rpath "" --set-interpreter "$loader" "$stage/lectio"
patchelf --remove-rpath "$stage/lectio"
if grep -aqF -e /nix/store/ -e "$PWD/" -e "$HOME/" "$stage/lectio"; then
    echo "生成物仍包含构建路径，请检查链接参数。" >&2
    exit 1
fi
readelf -d "$stage/lectio" | grep NEEDED
readelf -V "$stage/lectio" | grep 'Name: GLIBC_' | sort -V
install -m 644 docs/author/README.md docs/author/PREVIEW.md "$stage/"
mkdir -p "$stage/skills/lectio-authoring"
cp -R skills/authoring/SKILL.md skills/authoring/references "$stage/skills/lectio-authoring/"
python3 scripts/author/protocol.py "$stage"
cargo metadata --locked --offline --filter-platform "$target" --format-version 1 |
    python3 scripts/author/notices.py > "$stage/THIRD-PARTY.txt"
(cd "$stage" && sha256sum lectio README.md PREVIEW.md THIRD-PARTY.txt skills/lectio-authoring/SKILL.md skills/lectio-authoring/references/*.md protocol/*.* protocol/fixtures/* > SHA256SUMS)
mv -T -- "$stage" "$out"
echo "已生成 Linux 作者工具 $out"
