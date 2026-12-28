#!/usr/bin/env bash
# Run inside nix develop. --linux also runs the suite on the GTK host in Xvfb.
set -euo pipefail
case "${1:-}" in ""|--linux) ;; *) echo "usage: $0 [--linux]" >&2; exit 2 ;; esac
cd "$(dirname "$0")/.."
python3 scripts/design-tokens.py --check
python3 scripts/test-design-tokens.py
python3 scripts/check-motion.py
cargo test -q -p lectio-lesson-vm
cargo build -q -p lectio-lesson-vm
npm run -s playground --prefix packages/compiler -- --check
(cd packages/compiler && node --test test/lesson.test.ts test/page.test.ts)
cd apps/reader
nsh check
nsh test Compose.test.tsx Content.test.tsx Flow.test.tsx Playground.test.tsx Playground.focus.test.tsx Playground.touch.test.tsx Primitives.test.tsx Motion.test.tsx
out=$(mktemp -d)
trap 'rm -rf -- "$out"' EXIT
nsh build Playground.tsx --out "$out"
nsh build Flow.tsx --out "$out/flow"
if [[ ${1:-} == --linux ]]; then
  env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET GDK_BACKEND=x11 GDK_SCALE=1 \
    nsh test --target linux --headless Compose.test.tsx Content.test.tsx Flow.test.tsx Playground.test.tsx Primitives.test.tsx Motion.test.tsx
fi
