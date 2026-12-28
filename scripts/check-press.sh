#!/usr/bin/env bash
# Run inside nix develop. Packs the sample lessons, exports them, and opens the
# pages in a real Chrome (CHROME names another one) without a network.
# With a folder, the results are kept there.
set -euo pipefail
cd "$(dirname "$0")/.."
out=${1:-$(mktemp -d)}
[[ $# -gt 0 ]] || trap 'rm -rf -- "$out"' EXIT
mkdir -p "$out"
cargo test -q -p lectio-press
cargo build -q -p lectio-press -p lectio-lesson-vm -p lectio-notation
scripts/build-page.sh
press=target/debug/lectio-press
$press build examples/lessons -o "$out/samples.lectio"
$press build examples/lessons -o "$out/again.lectio"
cmp "$out/samples.lectio" "$out/again.lectio"
rm "$out/again.lectio"
for to in html pdf; do
  $press export "$out/samples.lectio" --to $to
  $press export "$out/samples.lectio" --to $to --only 2.1
done
node scripts/check-page.mjs "$out/samples.html" "$out/samples-2.1.html" "$out"
