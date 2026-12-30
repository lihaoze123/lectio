#!/usr/bin/env bash
# Tries the packages of scripts/build-sdk.sh the way an author gets them: installed
# in an empty folder, with nothing around but Node. The samples have to come out
# as they do in the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
trial=$(mktemp -d)
trap 'rm -rf -- "$trial"' EXIT
mkdir "$trial"/{home,pkg}
for name in sdk sdk-linux-x64 create; do (cd "target/sdk/$name" && npm pack --silent --pack-destination "$trial/pkg" >/dev/null); done
version=$(node -p 'require("./target/sdk/sdk/package.json").version')
path=$(dirname "$(readlink -f "$(command -v env)")"):$(dirname "$(readlink -f "$(command -v bash)")"):$(dirname "$(command -v npm)")
clean() { env -i HOME="$trial/home" PATH="$trial/app/node_modules/.bin:$path" "$@"; }
cd "$trial"
create() { clean npm exec --yes --package="$trial/pkg/lectio-create-textbook-$version.tgz" -- create-textbook "$1" </dev/null >/dev/null; }
create app
cd app
# Not the published ones, the ones just built.
node - "$version" "$root/packages/compiler/package-lock.json" <<'JS'
const { readFileSync, writeFileSync } = require("node:fs");
const p = JSON.parse(readFileSync("package.json", "utf8")), v = process.argv[2];
if (p.devDependencies["@lectio/sdk"] !== v) throw Error("新项目要用同一版的 @lectio/sdk");
Object.assign(p.devDependencies, { "@lectio/sdk": `file:../pkg/lectio-sdk-${v}.tgz`, typescript: "^5.9.0" });
p.overrides = { "@lectio/sdk-linux-x64": `file:../pkg/lectio-sdk-linux-x64-${v}.tgz` };
// The versions the repository builds with. A newer one may name things its own way in what it makes.
const locked = JSON.parse(readFileSync(process.argv[3], "utf8")).packages;
for (const [at, { version }] of Object.entries(locked)) {
  const name = at.replace(/^node_modules\//, "");
  if (at && !name.includes("node_modules/") && !p.devDependencies[name]) p.overrides[name] = version;
}
writeFileSync("package.json", JSON.stringify(p));
JS
# The editor's settings are there while the lessons are built.
clean npm install --no-audit --no-fund --silent
clean npm run --silent build
[[ -s dist/app.lectio && ! -e dist/app.html ]]
clean lectio export dist/app.lectio
[[ -s dist/app.html ]]
mv dist/app.html "$trial/from-cli.html"
sed -i 's/lectio()/lectio({ html: true })/' vite.config.ts
clean npm run --silent build
cmp "$trial/from-cli.html" dist/app.html
# A second book in the same project brings no project of its own.
create second
[[ ! -e second/package.json ]]
clean vite build --config vite.config.ts second
cp -r node_modules/@lectio/sdk/examples/lessons book
echo '{ "extends": "../tsconfig.json" }' > book/tsconfig.json
clean tsc
clean vite build --config vite.config.ts book
books=(book/dist/*.lectio)
clean lectio export "${books[0]}" --to html --only 2.1 -o "$trial/单节 2.1.html"
"$root/target/debug/lectio" export "${books[0]}" --to html --only 2.1 -o "$trial/expected.html"
cmp "$trial/expected.html" "$trial/单节 2.1.html"
if clean lectio export "${books[0]}" --only 99.99 -o "$trial/单节 2.1.html"; then exit 1; fi
cmp "$trial/expected.html" "$trial/单节 2.1.html"
"$root/target/debug/lectio" build "$root/examples/lessons" -o "$trial/own.lectio" 2>/dev/null
# The C library works out the last digits of a sine its own way.
python3 -I - "$trial/own.lectio" book/dist/*.lectio <<'PY'
import re, sys, zipfile
a, b = (zipfile.ZipFile(p) for p in sys.argv[1:])
short = lambda x: re.sub(rb"-?\d+\.\d{7,}", lambda m: b"%.6f" % float(m[0]), x)
other = set(a.namelist()) ^ set(b.namelist()) or [n for n in a.namelist() if short(a.read(n)) != short(b.read(n))]
if other: sys.exit("和仓库里打出来的不一样：" + "、".join(other))
PY
echo "新建的项目和装好的包都能用，打出来的样张和仓库里的一样"
