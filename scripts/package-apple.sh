#!/usr/bin/env bash
# 在 Mac 上打包，再启动一遍看看。GitHub 的 Mac 上跑的就是它，见 .github/workflows/release.yml。
#   scripts/package-apple.sh macos 新的输出目录　.dmg 和 .tar.gz，要先备好 target/print/{page.html,fonts}
#   scripts/package-apple.sh ios 新的输出目录　　没有签名的 .ipa，另外在模拟器里启动一遍
# 需要 Xcode、Rust 和 nsh 0.11.0。没有开发者证书，macOS 版只有临时签名。
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 2 && $1 =~ ^(macos|ios)$ && ! -e $2 ]] || die '用法：scripts/package-apple.sh macos|ios 新的输出目录'
[[ $(uname -sm) == 'Darwin arm64' ]] || die '要在 Apple 芯片的 Mac 上运行。'
[[ $(nsh --version) == 'nsh 0.11.0 '* ]] || die '需要 nsh 0.11.0。'
mkdir -p "$2/dist" "$2/startup"
out=$(cd "$2" && pwd -P)
cd "$(dirname "$0")/.."
repo=$PWD
version=$(jq -r .version apps/reader/nsh.json)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
scripts/native-lock.sh
cd apps/reader
nsh check App.tsx

if [[ $1 == macos ]]; then
  [[ -s $repo/target/print/page.html && -d $repo/target/print/fonts ]] || die '缺少 target/print 里的 page.html 和 fonts。'
  MACOSX_DEPLOYMENT_TARGET=14.0 cargo build --release --manifest-path "$repo/Cargo.toml" -p lectio
  nsh package App.tsx --target macos --arch arm64 --sign - -o "$work/stage"
  app=$work/stage/Lectio.app
  mkdir -p "$app/Contents/Resources/licenses"
  cp -R "$repo/target/print" "$app/Contents/Resources/print"
  cp "$repo/target/release/lectio" "$app/Contents/Resources/print/lectio"
  cp "$repo/LICENSE" "$app/Contents/Resources/licenses/Lectio.txt"
  cp "$repo"/docs/licenses/*.txt src/ui/design/fonts/OFL.txt "$app/Contents/Resources/licenses/"
  # 放进了东西，要重新签。
  codesign --force --sign - "$app/Contents/Resources/print/lectio"
  codesign --force --sign - --preserve-metadata=entitlements,flags "$app"
  codesign --verify --deep --strict "$app"
  package=Lectio-$version-macos-aarch64
  COPYFILE_DISABLE=1 tar -C "$work/stage" -czf "$out/dist/$package.tar.gz" Lectio.app
  mkdir "$work/dmg"
  ditto "$app" "$work/dmg/Lectio.app"
  ln -s /Applications "$work/dmg/Applications"
  # GitHub 的 Mac 上偶尔会说磁盘正忙。
  for try in 1 2 3 4 5; do
    hdiutil create -volname Lectio -srcfolder "$work/dmg" -ov -format UDZO "$out/dist/$package.dmg" && break
    [[ $try != 5 ]] || die '没有做出 .dmg。'
    sleep $((try * 5))
  done
  (cd "$out/dist" && shasum -a 256 "$package".* > SHA256SUMS)

  # 从打好的包里取出来，像读者那样打开一门课。
  mkdir "$work/try"
  tar -C "$work/try" -xzf "$out/dist/$package.tar.gz"
  app=$work/try/Lectio.app
  kit=$app/Contents/Resources/print
  cp ext/lesson-native/starter.lectio "$work/try/course.lectio"
  LECTIO_PAGE=$kit/page.html "$kit/lectio" export "$work/try/course.lectio" --to html -o "$out/startup/course.html"
  LECTIO_PRINT_FONTS=$kit/fonts "$kit/lectio" export "$work/try/course.lectio" --to pdf -o "$out/startup/course.pdf"
  open -a "$app" "$work/try/course.lectio"
  for _ in {1..60}; do
    kept=$(find "$HOME/Library" -path '*Learning*' -name '*.json' 2>/dev/null | head -1)
    [[ -n $kept ]] && break
    sleep 1
  done
  sleep 3
  screencapture -x "$out/startup/screen.png" || echo '截不了屏'
  pgrep -x Lectio >/dev/null || die '应用没有在运行。'
  [[ -n $kept ]] || die '打开课程后没有存下任何东西。'
  pkill -x Lectio
else
  nsh package App.tsx --target ios -o "$work/device"
  mkdir "$work/Payload"
  cp -R "$work"/device/*.app "$work/Payload/"
  (cd "$work" && zip -qry "$out/dist/Lectio-$version-ios-arm64-unsigned.ipa" Payload)

  nsh package App.tsx --target ios-simulator -o "$work/simulator"
  phone=$(xcrun simctl list devices available -j | jq -r '[.devices[][] | select(.name | startswith("iPhone"))][0].udid')
  [[ $phone != null ]] || die '没有可用的 iPhone 模拟器。'
  xcrun simctl bootstatus "$phone" -b
  xcrun simctl install "$phone" "$work"/simulator/*.app
  pid=$(xcrun simctl launch "$phone" dev.lectio.reader | awk '{print $2}')
  sleep 15
  xcrun simctl io "$phone" screenshot "$out/startup/screen.png"
  kill -0 "$pid" || die '应用启动后退出了。'
  xcrun simctl shutdown "$phone"
fi
ls -l "$out/dist"
