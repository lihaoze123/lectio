#!/usr/bin/env bash
# 打 Playground 的安卓试用包，只含 arm64，用调试密钥签名。
# 在 nix develop 里运行。安卓工具不在开发环境里，用下面几个变量指明位置：
#   ANDROID_HOME、ANDROID_NDK_HOME、JAVA_HOME
#   NSH_ANDROID       带安卓运行时的 nsh 目录，里面有 bin/nsh
#   RUST_ANDROID_STD  与 rustc 同版本的 rust-std-aarch64-linux-android 目录
set -euo pipefail
: "${ANDROID_HOME:?}" "${ANDROID_NDK_HOME:?}" "${JAVA_HOME:?}" "${NSH_ANDROID:?}" "${RUST_ANDROID_STD:?}"
root=$(cd "$(dirname "$0")/.." && pwd)
stage=$root/target/android
mkdir -p "$stage/src/apps" "$stage/bin"

# 换掉入口和应用信息，在副本里打，不动仓库。
rsync -a --delete --exclude target --exclude .nsh "$root"/{Cargo.toml,Cargo.lock,crates} "$stage/src/"
rsync -a --delete --exclude target --exclude .nsh --exclude tests "$root/apps/reader" "$stage/src/apps/"
cd "$stage/src/apps/reader"
rm -f Playground.tsx playground/Flow.tsx playground/Handheld.tsx
cat > App.tsx <<'X'
import { mount } from "nsh";
import { installDesign } from "./src/ui/design/theme";
import { Playground } from "./playground/shell";

installDesign({ pilot: true });
mount(() => <Playground />);
X
cat > nsh.json <<X
{
  "name": "Lectio Playground",
  "id": "dev.lectio.playground",
  "version": "0.2.0",
  "build": $(date +%y%m%d%H),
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
nsh package App.tsx --target android --abi arm64-v8a --out "$stage/out"
