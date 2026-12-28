#!/usr/bin/env bash
# Run inside nix develop. Opens the preview for authors in a real Chrome (CHROME
# names another one), edits lessons under it, and builds them with Vite.
# With a folder, the pictures are kept there.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build -q -p lectio-press -p lectio-lesson-vm -p lectio-notation
[[ -n ${LECTIO_PAGE:-} ]] || scripts/build-page.sh
node scripts/check-vite.mjs "$@"
