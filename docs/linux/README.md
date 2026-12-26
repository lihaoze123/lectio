# Linux 阅读器交付与复测

[给读者的启动说明](RUN.md)随归档交付。目标是 x86_64、使用标准 FHS 加载器的 Linux 桌面，以 Ubuntu 24.04 amd64 为兼容基准。发布件是独立的 NSH Linux 应用，运行时从发行版取得 GTK、glibc 和中文字体，无需 Nix、开发工具或联网。教材和创作工具单独交付。

## 从当前默认入口打包

在仓库根目录进入 `nix develop`，使用项目锁定的 NSH 0.11.0。构建机需要允许普通用户创建用户及网络命名空间，并额外提供标准 `bwrap`。若宿主的 `bwrap` 自动注入 Nix 加载器，可设置环境变量 `BWRAP` 指向未加包装的 bubblewrap 绝对路径。运行根目录中若能访问 `/nix`，测试会失败。

```bash
lab=$(mktemp -d)
# 首次准备链接和验收基准约需下载 107 MB。后续可复用 ubuntu 目录。
scripts/linux/ubuntu-runtime.py --download "$lab/cache" "$lab/ubuntu"
scripts/linux/package-reader.sh "$lab/ubuntu" "$lab/dist"
```

默认离线构建，复用 Cargo 依赖和 NSH 的 TypeScript 7.0.2 缓存。首次准备新机器时可在脚本名后加 `--fetch-deps` 允许 NSH 和 Cargo 下载缺项。脚本拒绝覆盖同名归档。需要长期保存时，将整个 `$lab/dist` 复制到交付目录。开发环境的 `TMPDIR` 可能在退出时清理。

- 脚本复制当前 `apps/reader`、`crates` 和工作区清单，保留原生模块对 `crates/protocol` 的相对依赖。它排除已有 `.nsh`、`target` 等目录，在副本中核对原生模块锁文件和 `nsh.lock`，先跑 `nsh check` 再运行 `nsh package App.tsx --target linux`，使用新的构建目录及隔离的 HOME。
- 链接时让程序使用同一套 Ubuntu GTK、Graphene 和 glibc 的符号。Nix 下直接打包会把构建机的动态加载器和库路径写入 ELF。构建机使用 glibc 2.44 时，仅换加载器仍会引用 GLIBC_2.43 和 GLIBC_2.44 的数学函数。随应用携带另一套 glibc 需要维护私有加载器，还可能影响区域设置的查找。
- 仅在发布副本上设置系统加载器，清空并移除 RPATH，检查构建路径和最高 glibc 符号版本。归档只取 `Lectio` 可执行文件、`nsh/` 资源、启动说明、NSH 与 Geist 的许可文本。解压后不依赖当前工作目录或系统 PATH 中的同名程序。
- 归档为 `Lectio-linux-x86_64.tar.gz`，旁边的 `.sha256` 用于传输校验。压缩包未签名。该脚本不发布软件，也不替代工程测试、许可核对或正式应用流程验收。

## 复现无网络启动

额外提供 `xdotool`、ImageMagick 7 的 `magick`。Xvfb 由本项目的 Nix 环境提供。沿用上一节的 `lab`，测试阶段不需要联网。若已有完整软件包缓存，可省略准备步骤的 `--download`，指定新根目录即可离线重建基准。

```bash
archive="$lab/dist/Lectio-linux-x86_64.tar.gz"
scripts/linux/smoke-reader.sh "$lab/ubuntu" "$archive" "$lab/startup"
```

`ubuntu-runtime.py` 固定 Ubuntu noble 发布日 main/amd64 的索引摘要，再逐包校验 SHA-256。它从运行库、桌面资源、字体和基础命令软件包解出数据文件，不运行软件包安装脚本，不向宿主系统安装软件。保留这套旧基准仅用于隔离的兼容性测试。日常使用应使用已更新的桌面系统。

`smoke-reader.sh` 会验证完整归档与校验文件，启用独立 Xvfb，只读挂载应用和 Ubuntu 运行环境，用空白的临时个人目录从另一个工作目录启动。沙箱清空环境变量，隔离网络和进程，检查普通用户身份与开发工具缺失，以 `LD_BIND_NOW=1` 预先解析动态符号。测试保存归档摘要、库解析与环境日志 `runtime.log`、窗口信息 `window.txt`、截图 `window.png`。窗口不存在或捕获到纯色画面即失败，仍须手工核对文案、字体、资源和错误日志。

### 带教材重启

要走查导入和恢复，可用已有的独立 Xvfb，指定该服务的 `DISPLAY`。把自己的测试教材放进新建的 `profile`，例如 `profile/first.lectio`。同一目录可跨进程复用。

```bash
mkdir "$lab/unpacked" "$lab/profile"
tar -xzf "$archive" -C "$lab/unpacked"
scripts/linux/run-isolated.sh "$lab/ubuntu" "$lab/unpacked/Lectio" "$lab/profile"
```

沙箱内的个人目录为 `/home/reader`，对应文件绝对路径为 `/home/reader/first.lectio`。只使用专用测试目录。关闭窗口后重跑最后一行，可检查导入副本和学习记录的恢复。

测试共用宿主内核和单独的 X11 套接字，无真实桌面会话总线。固定使用 Cairo、内存设置后端，停用本次测试中的 GTK 辅助技术总线。此检查覆盖离线原生启动，不能证明完整桌面集成、读屏、Wayland、GPU 驱动、其他发行版或移动设备的兼容性。
