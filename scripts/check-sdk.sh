#!/usr/bin/env bash
# Tries the packages of scripts/build-sdk.sh the way an author gets them: installed
# in an empty folder, with nothing around but Node. The samples have to come out
# as they do in the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
trial=$(mktemp -d)
trap 'rm -rf -- "$trial"' EXIT
mkdir "$trial"/{app,home,pkg}
for name in sdk sdk-linux-x64; do (cd "target/sdk/$name" && npm pack --silent --pack-destination "$trial/pkg" >/dev/null); done
version=$(node -p 'require("./target/sdk/sdk/package.json").version')
path=$(dirname "$(readlink -f "$(command -v env)")"):$(dirname "$(readlink -f "$(command -v bash)")"):$(dirname "$(command -v npm)")
clean() { env -i HOME="$trial/home" PATH="$trial/app/node_modules/.bin:$path" "$@"; }
cd "$trial/app"
cat > package.json <<JSON
{ "private": true, "type": "module",
  "devDependencies": { "@lectio/sdk": "file:../pkg/lectio-sdk-$version.tgz", "vite": "^8.4.6", "typescript": "^5.9.0" },
  "overrides": { "@lectio/sdk-linux-x64": "file:../pkg/lectio-sdk-linux-x64-$version.tgz" } }
JSON
cat > vite.config.ts <<'TS'
import { lectio } from "@lectio/sdk/vite";
export default { plugins: [lectio()] };
TS
# The editor's settings are there while the lessons are built.
echo '{ "extends": "@lectio/sdk/tsconfig.json", "include": ["book/*.tsx"] }' > tsconfig.json
clean npm install --no-audit --no-fund --silent
cp -r node_modules/@lectio/sdk/examples/lessons book
echo '{ "extends": "../tsconfig.json" }' > book/tsconfig.json
clean tsc
clean vite build --config vite.config.ts book
"$root/target/debug/lectio-press" build "$root/examples/lessons" -o "$trial/own.lectio" 2>/dev/null
# The C library works out the last digits of a sine its own way.
python3 -I - "$trial/own.lectio" book/dist/*.lectio <<'PY'
import re, sys, zipfile
a, b = (zipfile.ZipFile(p) for p in sys.argv[1:])
short = lambda x: re.sub(rb"-?\d+\.\d{7,}", lambda m: b"%.6f" % float(m[0]), x)
other = set(a.namelist()) ^ set(b.namelist()) or [n for n in a.namelist() if short(a.read(n)) != short(b.read(n))]
if other: sys.exit("和仓库里打出来的不一样：" + "、".join(other))
PY
echo "装好的包能用，打出来的样张和仓库里的一样"
