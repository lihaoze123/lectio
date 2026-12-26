#!/usr/bin/env bash
# Run inside nix develop. UI tests use an in-memory native module.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run check --prefix packages/compiler
npm test --prefix packages/compiler
npm run sample --prefix packages/compiler -- --check
npm run learning --prefix packages/compiler -- --check
python3 scripts/design-tokens.py --check
cd apps/reader
nsh check
nsh test Learning.test.tsx Drill.test.tsx
out=$(mktemp -d)
trap 'rm -rf -- "$out"' EXIT
nsh build Learning.tsx --out "$out"
