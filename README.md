# Lectio

Lectio 是一套离线交互式教材协议和原生阅读器工程。讲义维持叙事，图谱连接知识，测评为掌握度提供证据。首册为 [《虚拟内存》](examples/virtual-memory/README.md)。

**当前阶段为 M0 工程骨架。** 可运行清单检查入口与官方 Mixed 计数器样例。阅读器还没有接入清单，尚不能打开讲义。示例 MDX 是设计样稿。后续 CLI、编译器、SDK 及界面均以里程碑验收为准。

## Linux 开发

在仓库根进入 Nix 环境。首次运行会拉取工具链与 Rust 依赖。无需全局安装 NSH。

~~~sh
nix develop
nsh --version
cargo test --workspace
cargo run -p lectio -- inspect examples/virtual-memory/manifest.json
~~~

inspect 目前只读取 [工程清单子集](schemas/manifest.schema.json)，成功向标准输出写 JSON，文件或内容错误向标准错误写 JSON 并返回 1，参数错误返回 2。它不处理发行物，也不会执行包内代码。

阅读器使用 NSH 0.11.0。根工作区的 cargo test 不覆盖独立的原生扩展。在同一开发环境继续运行以下命令。

~~~sh
cd apps/reader
nsh check
nsh test
nsh build
nsh run
~~~

## [项目文档](docs/README.md)

| 任务 | 入口 |
| --- | --- |
| 理解产品取舍与首版验收 | [愿景](docs/product/VISION.md) · [产品需求](docs/product/PRD.md) · [路线图](docs/ROADMAP.md) |
| 设计阅读、图谱与练习 | [设计规范](docs/design/DESIGN.md) · [阅读器](apps/reader/README.md) |
| 开发原生壳与核心引擎 | [架构](docs/architecture/ARCHITECTURE.md) · [协作规范](AGENTS.md) |
| 编写教材、扩展与校验 | [知识包协议](docs/protocol/PROTOCOL.md) · [创作 Skill](skills/authoring/SKILL.md) |
| 理解个人资产与同步边界 | [Vault](docs/protocol/VAULT.md) |

决策文档描述目标和约束，协议示例仍为草案。建议下一步从 M1 的扩展隔离实验开始。
