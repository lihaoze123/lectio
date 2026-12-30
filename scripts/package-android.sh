#!/usr/bin/env bash
# 打安卓试用包，只含 arm64，用调试密钥签名。package-android.sh reader 或 playground。
# 新阅读器的试用包另有标识，不会盖掉手机上的旧阅读器，学习记录也各存各的。
# 在 nix develop 里运行。安卓工具不在开发环境里，用下面几个变量指明位置：
#   ANDROID_HOME、ANDROID_NDK_HOME、JAVA_HOME
#   NSH_ANDROID       带安卓运行时的 nsh 目录，里面有 bin/nsh
#   RUST_ANDROID_STD  与 rustc 同版本的 rust-std-aarch64-linux-android 目录
set -euo pipefail
: "${ANDROID_HOME:?}" "${ANDROID_NDK_HOME:?}" "${JAVA_HOME:?}" "${NSH_ANDROID:?}" "${RUST_ANDROID_STD:?}"
root=$(cd "$(dirname "$0")/.." && pwd)
stage=$root/target/android
case "${1:-}" in
reader) name="Lectio 试用" id=dev.lectio.trial ;;
playground) name="Lectio Playground" id=dev.lectio.playground ;;
*) echo "用法：package-android.sh reader|playground" >&2; exit 2 ;;
esac
mkdir -p "$stage/src/apps" "$stage/bin"

# 图标是 src/ui/mark.svg 缩到安卓不会裁掉的中间一块。启动时的底色就是页面的 canvas，免得深色下先闪白。
# 换掉入口和应用信息，在副本里打，不动仓库。
rsync -a --delete --exclude target --exclude .nsh "$root"/{Cargo.toml,Cargo.lock,crates} "$stage/src/"
rsync -a --delete --exclude target --exclude .nsh --exclude tests "$root/apps/reader" "$stage/src/apps/"
cd "$stage/src/apps/reader"
if [ "$1" = reader ]; then
  # 安卓按类型认文件，不认识 .lectio，交过来时都写作 octet-stream。
  types='"fileTypes": [{ "name": "Lectio", "extensions": ["lectio"], "mimeTypes": ["application/x-lectio", "application/octet-stream"] }],'
  cp Reader.tsx App.tsx
  rm -f Reader.tsx Playground.tsx playground/*.tsx
else
  types=
  rm -f Playground.tsx playground/Flow.tsx playground/Handheld.tsx
  cat > App.tsx <<'X'
import { mount } from "nsh";
import { installDesign } from "./src/ui/design/theme";
import { Playground } from "./playground/shell";

installDesign({ pilot: true });
mount(() => <Playground />);
X
fi
cat > nsh.json <<X
{
  "name": "$name",
  "id": "$id",
  "version": "0.2.0",
  "build": $(date +%y%m%d%H),
  $types
  "icon": { "android": { "foreground": "src/ui/icon-android.png", "background": "#FFFFFF", "monochrome": "src/ui/icon-android.png" } },
  "android": { "launchScreen": { "background": { "light": "#FFFFFF", "dark": "#161617" } } },
  "dependencies": {
    "reader-native": { "path": "ext/reader-native" },
    "lesson-native": { "path": "ext/lesson-native" }
  }
}
X

# 开发环境的 Rust 没有安卓的标准库，只在编译安卓目标时换过去。
cat > "$stage/bin/rustc-android" <<'X'
#!/usr/bin/env bash
case " $* " in
*" --target aarch64-linux-android "* | *" --target=aarch64-linux-android "*) exec rustc --sysroot="$RUST_ANDROID_STD" "$@" ;;
*) exec rustc "$@" ;;
esac
X
chmod +x "$stage/bin/rustc-android"
export RUSTC=$stage/bin/rustc-android RUSTC_WRAPPER=""
export PATH=$NSH_ANDROID/bin:$JAVA_HOME/bin:$PATH
tools=$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64
clang=$(echo "$tools"/lib/clang/*/include)
export CLANG_PATH=$tools/bin/clang
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_linux_android="--target=aarch64-linux-android26 --sysroot=$tools/sysroot -nostdinc -isystem $clang -isystem $tools/sysroot/usr/include/aarch64-linux-android -isystem $tools/sysroot/usr/include"
nsh package App.tsx --target android --abi arm64-v8a --out "$stage/out/$1"
