#!/usr/bin/env bash
# Run inside nix develop. --linux also runs the suite on the GTK host in Xvfb.
set -euo pipefail
case "${1:-}" in ""|--linux) ;; *) echo "usage: $0 [--linux]" >&2; exit 2 ;; esac
cd "$(dirname "$0")/.."
python3 scripts/design-tokens.py --check
python3 scripts/test-design-tokens.py
python3 scripts/check-design.py
cargo test -q -p lectio-lesson-vm
cargo build -q -p lectio-lesson-vm -p lectio-notation
npm run -s playground --prefix packages/compiler -- --check
scripts/build-starter.sh --check
(cd packages/compiler && node --test test/lesson.test.ts test/text.test.ts test/page.test.ts)
cd apps/reader
nsh check
nsh test tests/playground/*.test.tsx tests/reader/*.test.tsx
out=$(mktemp -d)
trap 'rm -rf -- "$out"' EXIT
nsh build Playground.tsx --out "$out"
nsh build Reader.tsx --out "$out/reader"
nsh build playground/Flow.tsx --out "$out/flow"
if [[ ${1:-} == --linux ]]; then
  env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET GDK_BACKEND=x11 GDK_SCALE=1 \
    nsh test --target linux --headless tests/playground/{Compose,Content,Flow,Playground,Primitives,Motion}.test.tsx
fi
