# 启动 Lectio 阅读器

供 x86_64 Linux 图形桌面使用。解压到个人目录即可运行，无需管理员权限、联网、Nix、NSH、Node.js、Rust 或项目源码。

## 启动

把 `Lectio-linux-x86_64.tar.gz` 及配套的 `.sha256` 文件放在同一个新目录，在该目录打开终端并运行下列命令。

```sh
sha256sum -c Lectio-linux-x86_64.tar.gz.sha256 &&
tar -xzf Lectio-linux-x86_64.tar.gz &&
./Lectio/Lectio
```

校验不通过时，请重新取得同一版本的完整文件。校验只能发现文件不一致，请从可信渠道获取程序。以后进入解压后的 `Lectio` 目录运行 `./Lectio` 即可。移动程序时保留整个目录，旁边的 `nsh/` 包含界面和图形资源。教材 `.lectio` 与应用分开提供。

## 运行环境

基准系统为 Ubuntu 24.04 amd64 桌面，提供标准动态加载器 `/lib64/ld-linux-x86-64.so.2`、glibc 2.39、GTK 4.14 和中文字体。离线使用前请确认系统已有这些运行组件。Ubuntu 对应软件包为 `libc6`、`libgcc-s1`、`libgtk-4-1` 及其依赖、`gsettings-desktop-schemas` 和 `fonts-noto-cjk`。无需安装开发包。
其他文字由系统字体补足。阅读泰米尔语或印地语教材时，请预先安装对应的 Noto Sans Tamil 或 Noto Sans Devanagari。Ubuntu 可使用 `fonts-noto-core`，彩色表情可使用 `fonts-noto-color-emoji`。遇到方框时先检查教材语言所需字体，安装后重新打开应用。

- NixOS 上若已安装带 GTK 4 的 `steam-run`，可从解压位置运行 `steam-run ./Lectio/Lectio`。
- 无法执行时，检查是否在 x86_64 图形桌面、执行位和磁盘挂载权限是否允许启动、目录是否解压完整。
- 提示缺少共享库或 `GLIBC` 版本时，检查系统依赖。请勿手动替换系统的 glibc。
- 看不到中文时，确认系统能找到 Noto Sans CJK SC 或思源黑体 SC。
- 教材使用天气等表情符号时，Ubuntu 可预装 `fonts-noto-color-emoji`。缺少覆盖相应字符的系统字体时，少数字符可能显示为空框。
- 图形驱动异常时，在解压后的 `Lectio` 目录尝试 `GSK_RENDERER=cairo ./Lectio` 使用软件渲染。 默认用 OpenGL（`GSK_RENDERER=gl`），在 Intel 显卡上每帧比 GTK 默认的 Vulkan 快数倍；想换回来可设 `GSK_RENDERER=vulkan`。

## 第一次添加教材

在空教材库点「选择教材文件」，选中本机的 `.lectio` 文件。核对标题、作者和版本，再点「添加并打开」。也可以把文件拖进窗口，或点「粘贴文件路径」输入绝对路径。若桌面文件选择器无法打开，请用后两种方式。应用会把教材复制到个人数据目录，原文件保持不变。

## 个人数据

默认学习目录是 `~/.local/share/dev.lectio.reader/Lectio`。若设置了 `XDG_DATA_HOME`，则其中的 `dev.lectio.reader/Lectio` 为默认位置。也可用环境变量 `LECTIO_HOME` 指定独立目录的绝对路径。退出程序后备份整个学习目录，保留 `Library` 下的教材副本和 `Vault` 下的个人记录。分享教材时只发送教材文件。

### 随附教材

发行人可以在程序同级的 `Books/` 目录里附带独立的 `.lectio` 文件。阅读器仅列出文件名。点选后会使用与手动添加相同的检查、预览和本地复制流程。删除外来文件不影响已导入的教材。没有随附教材时，向老师或作者取得 `.lectio` 后在首页选择文件，也可直接拖入窗口。

“教材库”里的“本机数据”可查看并复制当前目录。没有桌面文件管理器时，可用复制的路径定位到教材与个人记录。

若恢复备份后书目不齐，可在教材库点「找回未登记的本机教材」，再点「核对并补回」。此入口仅在发现额外本机副本时显示。核对不会从网络下载或改写学习证据。若程序提示索引本身损坏，请使用恢复入口或还原完整备份。
