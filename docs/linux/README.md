# Linux 安装包

打出 `Lectio-版本-linux-x86_64` 的 `.deb`、`.tar.gz`、Arch 的 `.pkg.tar.zst` 和 AppImage，[给读者的说明](RUN.md)随包附带。目标是 x86_64、使用标准加载器的 Linux 桌面，以 Ubuntu 24.04 为准。GTK、glibc 和中文字体用系统的。

## 打包

一条命令打包并复测，发布流程跑的也是它。会联网取依赖，全部从头编译：

```bash
nix develop .#package -c scripts/linux/release.sh target/release-linux
```

推 `v0.1.0` 这样的标签，`.github/workflows/release.yml` 就跑它，把包放进 GitHub 的草稿 Release，看过再手动公开。标签要和 `apps/reader/nsh.json` 的版本一致。

分开做时，在仓库根进入 `nix develop .#package`：

```bash
lab=$(mktemp -d)
scripts/build-print.sh
scripts/linux/ubuntu-runtime.py --download "$lab/cache" "$lab/ubuntu"   # 第一次约下载 107 MB
scripts/linux/package-reader.sh "$lab/ubuntu" "$lab/dist"
```

默认离线构建，用 Cargo 和 NSH 的缓存。新机器第一次加 `--fetch-deps`。同名文件已经在就停下，不覆盖。开发环境的临时目录可能在退出时清掉，要留的包先复制走。

- 在一份干净的副本里构建，不带 `.nsh` 和 `target`，先跑 `nsh check` 再打包。
- 链接时用 Ubuntu 那套库的符号。Nix 里直接打包会把构建机的加载器和库路径写进程序，还会用到太新的 glibc 函数，换到别的机器上打不开。脚本最后检查这两样。
- `print/` 是导出网页和 PDF 用的程序、网页壳和字体，由 `scripts/build-print.sh` 备好。字体约 14 MB。
- NSH 打的 deb 没有定义 `.lectio` 是什么文件，系统会当成 zip。`scripts/linux/pack.py` 在它的基础上补上类型定义，换进处理过的程序和 `print/`。
- Arch 包和 deb 装的是同样的文件，由 `pack.py` 直接写成，不经过 `makepkg`。
- AppImage 和 `.tar.gz` 是同一个文件夹，里面没有带 GTK，要求和别的包一样。它不能自己更新，应用里会带读者去下载页。
- 包没有签名。

## 复测

另外要有 `xdotool` 和 ImageMagick 7。测试在断网的隔离环境里进行，看不到 `/nix` 和开发工具。

```bash
scripts/linux/smoke-reader.sh "$lab/ubuntu" "$lab/dist" "$lab/startup"
```

它核对校验和，把 deb 解开当作装好的样子，依次检查：系统认得 `.lectio` 并且会交给 Lectio 打开，自带的程序能导出网页和 PDF，应用能启动并画出窗口。截图和日志留在 `$lab/startup`，要自己看一眼 `window.png`。

要自己动手试，在另开的 Xvfb 里运行 `scripts/linux/run-isolated.sh`，个人目录用同一个文件夹，就能检查重启后的恢复。只用合成的数据。

`scripts/linux/smoke-arch.sh` 在 Arch 容器里用 `pacman` 装上再打开一门课，也试 AppImage，用法写在脚本开头。

这样测不到真实桌面的会话总线、读屏、Wayland、显卡驱动和其他发行版。
