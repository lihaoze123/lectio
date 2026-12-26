#!/usr/bin/env bash
# Run inside nix develop after npm ci --ignore-scripts in packages/compiler.
set -euo pipefail
cd "$(dirname "$0")/.."
# Call the Nix toolchain directly. Cargo subcommands may select ~/.cargo/bin first.
cargo-fmt fmt --all --check
cargo-clippy clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
(
  cd packages/compiler
  npm run check
  npm test
  npm run sample -- --check
)
cd apps/reader
(
  cd ext/reader-native
  cargo-fmt fmt --check
  cargo-clippy clippy --locked --all-targets -- -D warnings
  cargo test --locked
)
nsh check
nsh test
# NSH keeps unused assets in an existing output directory. Check each entry
# against an independent, clean bundle, even after illustration changes.
bundles=$(mktemp -d)
trap 'rm -rf -- "$bundles"' EXIT
for entry in Prototype M1; do
  nsh build "$entry.tsx" --out "$bundles/$entry"
  node --input-type=module - "$bundles/$entry" <<'JS'
import {readdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.argv[2]+'/'
const assets=readdirSync(out+'assets',{recursive:true,withFileTypes:true})
  .filter(d=>!d.isDirectory()).map(d=>d.parentPath+'/'+d.name)
const allowed=[
  'lab/arrow','lab/memory-pages','ui/mark','ui/cover',
  'ui/icons/back','ui/icons/collapse','ui/icons/demo','ui/icons/expand','ui/icons/check',
  'ui/icons/next','ui/icons/quiz','ui/icons/reset','ui/icons/swap','ui/icons/panel','ui/icons/panel-open',
  'ui/icons/close','ui/icons/type','ui/icons/right','ui/icons/stack','ui/icons/sun',
  'ui/icons/moon','ui/icons/monitor'
].map(path=>out+'assets/src/'+path+'.svg')
assert.deepEqual(assets.sort(),allowed.sort())
// Regression check for accidental inclusions, not a general-purpose secrets scanner.
for(const file of ['bundle.js','bundle.js.map','bundle.nshc']){
  const bytes=readFileSync(out+file)
  for(const marker of ['sources/','Vault/','apiKey','BEGIN PRIVATE KEY','Math.imul(seed','queue.shift()']){
    assert(!bytes.includes(marker),file+' contains '+marker)
  }
}
console.log('M1 asset and fixture boundary verified')
JS
done
