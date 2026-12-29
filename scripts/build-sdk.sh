#!/usr/bin/env bash
# Run inside nix develop. Puts the two npm packages together in target/sdk, publishes nothing.
# Needs scripts/build-page.sh and npm ci in packages/compiler first.
set -euo pipefail
cd "$(dirname "$0")/.."
nix develop .#release -c bash -c '
  export CARGO_TARGET_DIR=target/sdk-build
  # No path of this computer goes along.
  export RUSTFLAGS="--remap-path-prefix=$PWD=/lectio --remap-path-prefix=$HOME=/home -C strip=symbols"
  export CFLAGS_x86_64_unknown_linux_musl="-ffile-prefix-map=$HOME=/home"
  cargo build --release -p lectio-lesson-vm -p lectio-notation -p lectio-press
  node scripts/build-sdk.mjs
'
