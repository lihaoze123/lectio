# 验收记录

列出怎样检查、检查到什么程度、什么还没验证。通过自动测试不等于看过界面，也不等于真机可用。

## 怎样检查

首次在仓库根进入 `nix develop`，执行 `npm ci --prefix packages/compiler --ignore-scripts`。

| 改了什么 | 跑什么 |
| --- | --- |
| Rust | `cargo fmt --all --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace`。`apps/reader/ext/reader-native` 是独立工作区，另跑一遍 |
| 阅读器 | 在 `apps/reader` 下 `nsh check`、`nsh test`、`nsh build` |
| 样张、讲义写法 | `scripts/check-playground.sh`，加 `--linux` 另跑 Linux 图形环境 |
| 新阅读器 | `apps/reader` 下 `nsh test tests/reader/*.test.tsx`，测试自己拼 `.lectio`。`apps/reader/ext/lesson-native` 是独立工作区，另跑 clippy 和 test。改了保存或导出，再跑 `scripts/restart-reader.sh`，四次独立启动，中间直接杀进程，最后真的导出一门课。改了 `examples/halving` 先运行 `scripts/build-starter.sh` |
| 导出网页和 PDF | `scripts/check-press.sh`，用真 Chrome 打开导出的网页 |
| 作者的预览和 `vite build` | `scripts/check-vite.sh`，在真 Chrome 里边改讲义边看。改了网页壳，两个都要跑 |
| 发布到 npm 的包 | `scripts/build-page.sh`、`scripts/build-sdk.sh`，再跑 `scripts/check-sdk.sh`，在空文件夹里试装，打出来的样张要和仓库里的相同 |
| 给模型看的截图 | `scripts/check-look.mjs`，拿一份故意有错的讲义，看截得全不全、量得准不准。要先有网页壳和 `lectio-press` |
| 学习记录的保存和恢复 | `scripts/restart-linux.sh`，从添加教材开始，五次独立启动正式阅读器 |
| 教具联动 | `python3 scripts/verification/trace-bindings.py 新目录` |
| 测试用的教材 | `python3 scripts/test-books.py --check`，改了 `examples/courses` 后去掉 `--check` 重新生成 |
| 安卓试用包 | `scripts/package-android.sh reader` 或 `playground`，要的几个环境变量写在脚本开头。包在 `target/android/out` 下各自的文件夹，用调试密钥签名 |
| 文档 | `python3 scripts/check-links.py`，查本地链接和标题 |
| Linux 安装包 | [打包与复测](linux/README.md) |

只在隔离目录使用合成的个人数据。损坏、删缓存、恢复和重启只针对副本。Linux 图形测试可以按文件拆开同时跑。

## 最近一次结果

2026-12-28，整理目录之后。

| 检查 | 结果 |
| --- | --- |
| Rust 工作区的 fmt、clippy 和测试，`reader-native` 57 项 | 通过 |
| 编译器的类型检查、测试和生成物核对 | 通过 |
| 阅读器 `nsh check`，`App.tsx` 与 `Playground.tsx` 构建 | 通过 |
| 无头测试 | 222 项通过，正式应用 121，样张 101 |
| Linux 图形环境里的样张测试 | 95 项通过 |
| 导出网页和 PDF | 25 项通过 |
| 五次独立启动，保存和恢复 | 通过 |

教具联动和 Linux 安装包这次没有重跑。

有一处没有查实：几份测试同时跑时，无头测试曾有两次各失败一项，每次不同，单独连跑两遍都通过，像是机器忙时的时序问题。

## 正式阅读器的功能

对应[产品需求](product/PRD.md)的 R1–R7。以下结论来自 2026-12-27 的打包版 `batch30-return`，在断网的 Ubuntu 24.04 用户态里走查，分步截图和日志见[交接](HANDOFF.md#旧记录在哪)。

| 关口 | 看到的结果 |
| --- | --- |
| R1 | 没有开发环境、账号和网络，从空书库预览并导入教材。重复、损坏、缺失或不兼容的包不影响其他书。换书和重启后各书状态都在 |
| R2 | 跳过第二节进入 FIFO，原位解释缺页，看出处，跨节回顾后一键回到原段。讲授、提及和足迹分开，阅读不写掌握度 |
| R3 | 正文与图双向选步、调整页框、对照、展开和收起用的是同一个教具。三框和四框末步分别缺页 9、10 次 |
| R4 | 切视图后位置不变，从正文能定向到 FIFO。先修只是建议，不锁内容。大书不用顺次翻页 |
| R5 | 区分普通随文、自由、日常、正式随文和独立考试。交卷前没有正式记录，确认后写入 7 条。退出或崩溃不代交 |
| R6 | 按节、知识点、错题组题。暂停恢复、重做、变体、有限巩固，纠错后能看下一步和依据 |
| R7 | 只留教材和个人文件，离线重建。重放不重复记分，冲突和截断保留原件。没检测过不等于不会 |
| 作者 | 另一位作者只凭公开文档、Skill 和发行工具做出第二册，两册重建逐字节相同 |
| 压力 | 64 节、384 个概念的教材，含同名检索、切视图、重启和跨宽恢复 |
| 长期 | 10,001 项合成记录，提示后答对、短时重复、隔日变体和偶发失误都按目标区分。没有真人长期数据 |

界面看过 320×640 到 1440×900 共 8 个窗口尺寸，含浅深色、135% 字号和减少动态，共 256 张截图。这些看的是旧外观，重构后要重看。

## 键盘与读屏

2026-12-27 在 Linux GTK 上，用键盘事件和系统无障碍接口（AT-SPI）分开走查了学习原型的完整路径，当时的学习界面代码与正式阅读器共用。正式阅读器没有单独重走。

- 只用 Tab、回车和 Esc，能从书架经地图进入讲义、回顾、练习再返回，宽窄窗都走通，焦点始终可见。
- 面板打开后焦点留在面板内，关闭后回到发起处。回顾返回后焦点回到原来的词。
- 名称、角色、选中状态和数值都能读出，例如滑块报 1–12，队列报从队首到队尾的页号。答错时选中项保留并禁用，正确答案单独标注。

## 还没验证

- 手机和平板真机的触屏、系统返回、安全区和软键盘。窄窗和模拟手势只能说明排版和事件处理。iOS 从左边缘滑回没有做，因为页面不是系统的页面栈。
- 读屏软件的实际播报。只核对过无障碍树，没有听过。
- 动效的实际手感，除用户在 Linux 上试过的部分。
- Wayland、不同显卡、物理断电、跨设备同步。
- 导出的网页在 Firefox、Safari、手机浏览器和微信里的表现，PDF 的实际打印。浏览器里无法限制讲义占用的内存。

已知的两处体验问题，重构时处理：窄窗定位末节时会露出上一节的同名子标题。Esc 从关联概念返回父节点时，面板内的滚动位置回到顶部。
