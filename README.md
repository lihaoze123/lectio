# Lectio

Lectio 是离线交互式教材的创作工具和原生阅读器。用讲义连续阅读，在学习地图中查概念，做练习并回顾掌握依据。本次交接面向 Linux 桌面功能验证。UI/UX 选型和 MVP 终验另行进行。

## 从这里开始

- 读者解压[阅读器](docs/linux/RUN.md)，运行 `./Lectio/Lectio`。首次从空书库选择本地 `.lectio` 文件，核对书名和版本后添加。已导入的书和[学习记录](docs/protocol/VAULT.md)分开保存。
- 作者用[工程和命令行](docs/author/README.md)或[创作 Skill](skills/authoring/SKILL.md)，以[《虚拟内存》](examples/courses/virtual-memory)为完整示例。分享单个发行文件即可，源码可选。
- 开发者先读[工程交接](docs/execution/M4-HANDOFF.md)、[功能验收](docs/execution/M4-VERIFICATION.md)和[独立评审](docs/execution/M4-REVIEWS.md)。

## 从源码运行

在仓库根进入锁定 NSH 0.11.0 的 Nix 环境。下例从源码构建教材，启动隔离书库。首次准备工具链及依赖可能需要联网。

~~~sh
nix develop
export LECTIO_HOME="$(mktemp -d)"
cargo run -p lectio -- check examples/courses/virtual-memory
cargo run -p lectio -- test examples/courses/virtual-memory
cargo run -p lectio -- build examples/courses/virtual-memory -o "$LECTIO_HOME/memory.lectio"
echo "$LECTIO_HOME/memory.lectio"
cd apps/reader
nsh run App.tsx
~~~

在阅读器中选择上面输出的文件。进入第三节，选 FIFO 第七步，比较三框和四框，再从学习地图搜索“缺页”。随文探索与自由练习不计掌握度。明确标出的正式题、日常练习与已交卷考试产生学习证据。保留同一个 `LECTIO_HOME` 可以继续验证重启恢复。

## 历史原型

默认的 [App.tsx](apps/reader/App.tsx) 使用外部教材。对照实验保留在 `Learning.tsx`、`Prototype.tsx` 和 `M1.tsx`，见[入口说明](apps/reader/README.md)与[原型走查](docs/experiments/LEARNING.md)。

## Design Playground

在同一开发环境的 `apps/reader` 目录中运行 `nsh run Playground.tsx`。先读交互讲义，点“四个页框”，展开第 7、8、9 步就地比较，再到左栏调整字体样张、栅格与控件。样例不会写入学习记录。[运行与验收](docs/design/PLAYGROUND.md)

## Linux 开发

在仓库根进入 Nix 环境。首次运行会拉取工具链与 Rust 依赖。无需全局安装 NSH。

~~~sh
nix develop
nsh --version
cargo test --workspace
cargo run -p lectio -- inspect examples/virtual-memory/manifest.json
~~~

`inspect` 可读取工程和发行文件。显式检查发行物可用 `cargo run -p lectio -- inspect --package "$LECTIO_HOME/memory.lectio" --json`。格式及限制见[协议 0.1](docs/protocol/PACKAGE.md)。

阅读器使用 NSH 0.11.0。根工作区的 cargo test 不覆盖独立的原生扩展。在同一开发环境继续运行以下命令。

~~~sh
cd apps/reader
nsh check
nsh test
nsh build
~~~

## [项目文档](docs/README.md)

| 任务 | 入口 |
| --- | --- |
| 理解产品取舍与首版验收 | [愿景](docs/product/VISION.md) · [产品需求](docs/product/PRD.md) · [路线图](docs/ROADMAP.md) |
| 设计学习体验 | [导航](docs/design/NAVIGATION.md)、[学习地图](docs/product/MAP.md)、[练习与测评](docs/product/PRACTICE.md) |
| 评审界面与控件 | [界面规则](DESIGN.md)、[前端设计 Skill](skills/frontend-design/SKILL.md)、[阅读器](apps/reader/README.md) |
| 开发原生壳与核心引擎 | [架构](docs/architecture/ARCHITECTURE.md) · [协作规范](AGENTS.md) |
| 编写教材、扩展与校验 | [知识包协议](docs/protocol/PROTOCOL.md)、[教学原语](docs/protocol/TEACHING.md)、[创作 Skill](skills/authoring/SKILL.md) |
| 理解个人资产与同步边界 | [Vault](docs/protocol/VAULT.md) |

用 nsh run M1.tsx 打开只读测评预览。M1 的[完整检查步骤](docs/experiments/M1.md#复现)包括编译器与原生宿主。M1 的临时数据仅供实验使用。
