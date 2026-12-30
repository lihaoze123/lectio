# 验收记录

列出怎样检查、检查到什么程度、什么还没验证。通过自动测试不等于看过界面，也不等于真机可用。

## 怎样检查

首次在仓库根进入 `nix develop`，执行 `npm ci --prefix packages/compiler --ignore-scripts`。

`scripts/ci.sh 组名` 跑一组，组名见脚本。CI 跑除 linux 以外的每一组，本地按下表只跑有关的。

| 改了什么 | 跑什么 |
| --- | --- |
| Rust | `cargo fmt --all --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace`。`apps/reader/ext/lesson-native` 是独立工作区，另跑一遍 |
| 阅读器 | 在 `apps/reader` 下 `nsh check`、`nsh test`、`nsh build` |
| 样张、讲义写法 | `scripts/ci.sh` 的 compiler、reader、flow、compose、samples 五组，linux 组另在 Linux 图形环境里跑 |
| 课程、进度和导出 | `apps/reader` 下 `nsh test tests/reader/*.test.tsx`，测试自己拼 `.lectio`。改了保存或导出，再跑 `scripts/restart-reader.sh`，四次独立启动，中间直接杀进程，最后真的导出一门课。改了 `examples/halving` 先运行 `scripts/build-starter.sh` |
| 导出网页和 PDF | `scripts/check-press.sh`，用真 Chrome 打开导出的网页 |
| 作者的预览和 `vite build` | `scripts/check-vite.sh`，在真 Chrome 里边改讲义边看。改了网页壳，两个都要跑 |
| 发布到 npm 的包 | `scripts/build-page.sh`、`scripts/build-sdk.sh`，再跑 `scripts/check-sdk.sh`，在空文件夹里试装，打出来的样张要和仓库里的相同 |
| 给模型看的截图 | `scripts/check-look.mjs`，拿一份故意有错的讲义，看截得全不全、量得准不准。要先有网页壳和 `lectio` |
| Rust 或应用的依赖 | 编译阅读器后 `scripts/native-lock.sh --save` 记下版本，再跑 `scripts/build-licenses.py` 更新开源许可 |
| 安卓试用包 | `scripts/package-android.sh reader` 或 `playground`，要的几个环境变量写在脚本开头。包在 `target/android/out` 下各自的文件夹，用调试密钥签名 |
| 文档 | `python3 scripts/check-links.py`，查本地链接和标题 |
| Linux 安装包 | [打包与复测](linux/README.md) |

只在隔离目录使用合成的个人数据。损坏、删缓存、恢复和重启只针对副本。Linux 图形测试可以按文件拆开同时跑。

## 最近一次结果

2026-12-30，换成新阅读器、删掉旧代码之后。

| 检查 | 结果 |
| --- | --- |
| Rust 工作区和 `lesson-native` 的 fmt、clippy、测试 | 通过 |
| 编译器的类型检查和 57 项测试 | 通过 |
| 阅读器 `nsh check`，应用的 24 项测试，样张的测试 | 通过 |
| 四次独立启动，保存、恢复和导出 | 通过 |
| 导出、作者预览、截图和 npm 包的真浏览器测试 | 通过 |
| Linux 安装包，在断网的 Ubuntu 24.04 环境里当作装好的 deb 用 | 系统认得 `.lectio`，打开就进那门课，导出的网页和 PDF 正常。没有在真的桌面上用 apt 装过 |

有两项测试在机器忙时偶尔失败：地图先画出来，节点晚一帧，测试没等就按了。改成先等节点，各同时跑四遍都通过。

CI 的十组 2026-12-30 在 GitHub 上同一次运行里全部通过，有缓存时每组 3 到 10 分钟。前三次运行查出的多是抢跑和依赖当天发新版，另有一处真问题：截图工具在机器忙时会漏报，已改成等排版停稳再量。

Linux 图形环境里的样张测试没有全部通过，见下面“还没验证”。

## 产品验收

对应[产品需求](product/PRD.md#验收)的 R1–R7。

| 编号 | 查到什么程度 |
| --- | --- |
| R1–R6 | 自动测试走通。新阅读器分步做的时候，用户在 Linux 上逐步试过，没有照这张表逐条走 |
| R7 | 备份和恢复在安卓真机上试过，自动测试走通。没有真的跨两台设备试 |

## 键盘与读屏

2026-12-27 在 Linux GTK 上，用键盘事件和系统无障碍接口（AT-SPI）走查了学习原型，代码已删。**现在的阅读器还没有重走**，下面是当时达到的程度，重走时照着比。

- 只用 Tab、回车和 Esc，能从书架经地图进入讲义、回顾、练习再返回，宽窄窗都走通，焦点始终可见。
- 面板打开后焦点留在面板内，关闭后回到发起处。回顾返回后焦点回到原来的词。
- 名称、角色、选中状态和数值都能读出，例如滑块报 1–12，队列报从队首到队尾的页号。答错时选中项保留并禁用，正确答案单独标注。

## 还没验证

- 平板真机。安卓手机上试过触屏、返回、导入导出和滑动，没试手感和震动。iOS 从左边缘滑回没有做，因为页面不是系统的页面栈。
- 读屏软件的实际播报。只核对过无障碍树，没有听过。
- 动效的实际手感，除用户在 Linux 上试过的部分。
- Linux 图形环境里的整套样张测试，`scripts/ci.sh linux`。2026-12-30 固定成中文、按文件分头跑，176 项过了 161 项。没过的里 4 项用了图形宿主不支持的测试功能（软键盘、冒充别的系统、打不开浏览器），4 项超过 30 秒时限，另外 7 项还没查：指着数据图看数、改访问序列、可以先不做小节练习、手机引导、快点一下的按压。
- Arch 包和 AppImage，2026-12-30 在 Arch 容器里试过：`pacman` 装上，系统认得 `.lectio`，两种都能打开课程、画出界面、存下记录，`pacman` 能卸载干净。没有在真的 Arch 桌面上用过，AppImage 只试了解开运行，没试 FUSE。
- Windows 包，2026-12-30 在 GitHub 的 Windows Server 2025 上试过：安装程序装上，双击 `.lectio` 直接打开课程，存下记录，导出网页和 PDF，卸载干净并留下学习记录。没有在 Windows 10、11 的真机上用过，没有签名。第一次试时“查”“间”等字比旁边的细，是没有指定 Windows 上的中文字体，已加上微软雅黑。雅黑没有 500 这一档，标题和重点会和正文一样细，0.1.1 起在 Windows 上用 600。
- 发布流程 2026-12-30 从标签到草稿跑通一次，更新清单由 GitHub 里的私钥签名。
- macOS 和 iOS 包，`scripts/package-apple.sh`，2026-12-30 在 GitHub 的 Mac 上打成。macOS 版在那里打开课程、导出网页和 PDF 都正常。iOS 版只在 iPhone 模拟器里启动到欢迎页，iPad、真机、导入、从“文件”打开和重启后的保存都没试。iOS 上选项卡片的内圆角边缘发虚。两边都没有正式签名。
- Wayland、不同显卡、物理断电、跨设备同步。
- 导出的网页在 Firefox、Safari、手机浏览器和微信里的表现，PDF 的实际打印。浏览器里无法限制讲义占用的内存。
