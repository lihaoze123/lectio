#!/usr/bin/env bash
# 在 nix develop 里运行，跑一组检查。CI 每组开一台机器，本地也能单独跑。
set -euo pipefail
cd "$(dirname "$0")/.."
# 每台机器的字体不一样，这里只用固定的一套。不带调试信息，省磁盘。
export FONTCONFIG_FILE=${LECTIO_CI_FONTS:?请在 nix develop 里运行}
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_PROFILE_TEST_DEBUG=0
for folder in packages/compiler examples/lessons; do
  [[ -d $folder/node_modules ]] || npm ci --prefix $folder --ignore-scripts --no-audit --no-fund
done
scripts/native-lock.sh
tools() { cargo build -q --locked -p lectio -p lectio-lesson-vm -p lectio-notation; }
case "${1:-}" in
static)
  python3 scripts/check-links.py
  python3 scripts/check-design.py
  python3 scripts/design-tokens.py --check
  python3 scripts/test-design-tokens.py
  python3 scripts/build-licenses.py --check
  ;;
rust)
  for folder in . apps/reader/ext/lesson-native; do
    (cd "$folder"
      cargo fmt --all --check
      cargo clippy --locked --workspace --all-targets -- -D warnings
      cargo test --locked --workspace)
  done
  ;;
compiler)
  tools
  npm run -s check --prefix packages/compiler
  npm run -s test --prefix packages/compiler
  npm run -s playground --prefix packages/compiler -- --check
  scripts/build-starter.sh --check
  ;;
reader)
  cd apps/reader
  nsh check
  out=$(mktemp -d)
  trap 'rm -rf -- "$out"' EXIT
  for entry in App Playground playground/Flow; do nsh build "$entry.tsx" --out "$out/${entry##*/}"; done
  nsh test tests/reader/*.test.tsx tests/playground/{Content,Controls,Film,Fit,Found,Gap,Lines,Photo,Playground.focus,Playground.touch,Press,Slide,System,Tongue,Waiting,Walk}.test.tsx
  ../../scripts/native-lock.sh --check
  ;;
flow) cd apps/reader && nsh test tests/playground/Flow.test.tsx ;;
# 一份文件里开的讲义有上限，Compose 分成三份。
compose) cd apps/reader && nsh test tests/playground/Compose{,.drawn,.whole}.test.tsx ;;
samples) cd apps/reader && nsh test tests/playground/{Motion,Playground,Primitives}.test.tsx ;;
web)
  # 要 Chrome。
  tools
  scripts/check-press.sh
  export LECTIO_PAGE=$PWD/target/press/page.html
  scripts/check-vite.sh
  node scripts/check-look.mjs
  ;;
sdk)
  tools
  scripts/build-page.sh
  scripts/build-sdk.sh
  scripts/check-sdk.sh
  ;;
restart) scripts/restart-reader.sh ;;
linux)
  # Linux 图形环境，画在看不见的屏幕上。界面跟着系统语言走，按中文核对。
  # 要半小时，还没有全部通过，CI 先不跑。
  cd apps/reader
  env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET -u LC_ALL -u LC_MESSAGES LANG=zh_CN.UTF-8 LANGUAGE=zh_CN GDK_BACKEND=x11 GDK_SCALE=1 \
    nsh test --target linux --headless tests/playground/{Compose,Compose.drawn,Compose.whole,Content,Flow,Playground,Primitives,Motion}.test.tsx
  ;;
*) echo "用法：scripts/ci.sh static|rust|compiler|reader|flow|compose|samples|web|sdk|restart|linux" >&2; exit 2 ;;
esac
