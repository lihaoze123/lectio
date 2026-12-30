#!/usr/bin/env bash
# Run inside nix develop. Builds the empty page that `lectio-press export --to html`
# fills in. The page has no Rust, so it is a project of its own, put together here.
set -euo pipefail
cd "$(dirname "$0")/.."
out=target/press
rm -rf -- "$out/app" "$out/site"
mkdir -p "$out/app"
cp -r apps/reader/{src,playground,page,locales} "$out/app/"
mv "$out"/app/page/{nsh.json,host.js} "$out/app/"
echo '{ "extends": "./.nsh/tsconfig.json", "include": ["page/Page.tsx"] }' > "$out/app/tsconfig.json"
(cd "$out/app" && nsh package --target web -o ../site)
node scripts/build-page.mjs "$(dirname "$(find "$out/site" -name index.html)")" "$out/page.html"
