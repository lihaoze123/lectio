#!/usr/bin/env bash
# Run inside nix develop. Packs the course that comes with the app and puts it where
# the app takes it from. With --check it only tells whether that one is up to date.
set -euo pipefail
cd "$(dirname "$0")/.."
into=apps/reader/ext/lesson-native/starter.lectio
cargo build -q -p lectio-press -p lectio-lesson-vm -p lectio-notation
[[ ${1:-} == --check ]] || exec target/debug/lectio-press build examples/halving -o "$into"
out=$(mktemp -d)
trap 'rm -rf -- "$out"' EXIT
target/debug/lectio-press build examples/halving -o "$out/starter.lectio" > /dev/null 2>&1
cmp "$out/starter.lectio" "$into" || { echo "随应用带的课程和讲义不一致，请运行 scripts/build-starter.sh" >&2; exit 1; }
