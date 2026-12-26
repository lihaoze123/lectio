# Lectio

Lectio 是一套离线交互式教材协议和原生阅读器工程。讲义维持叙事，图谱连接知识，测评为掌握度提供证据。首册为 [《虚拟内存》](examples/virtual-memory/README.md)。

**当前为最小可运行原型。** 默认入口可阅读《虚拟内存》第三节，操作 FIFO 推演，完成一道本地自测，重启后复盘。[原生阅读器样张](docs/design/REFERENCE.md#阅读器重构样张)展示当前桌面、窄窗与深色外观。

~~~sh
nix develop
cd apps/reader
nsh run
~~~

1. 在讲义内直接推演，或从顶栏打开“目录”，选择“FIFO 推演”。在第 7 步打开“同步对比”，再走一步。窄窗用推演区的展开图标。
2. 返回讲义，进入“课后自测”。选择“是”并提交，查看解释。可回到推演，或重试并选择“否”。
3. 关闭后重新运行，打开自测查看最近一次结果。只有提交答案会记录得分，推演只保存游标。

[原型说明](apps/reader/README.md)列出记录位置与测试方法。当前只内置一节，尚不支持外部包、书架、图谱或掌握度推断。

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
~~~

## [项目文档](docs/README.md)

| 任务 | 入口 |
| --- | --- |
| 理解产品取舍与首版验收 | [愿景](docs/product/VISION.md) · [产品需求](docs/product/PRD.md) · [路线图](docs/ROADMAP.md) |
| 设计阅读、图谱与练习 | [界面规则](DESIGN.md)、[前端设计 Skill](skills/frontend-design/SKILL.md)、[阅读器](apps/reader/README.md) |
| 开发原生壳与核心引擎 | [架构](docs/architecture/ARCHITECTURE.md) · [协作规范](AGENTS.md) |
| 编写教材、扩展与校验 | [知识包协议](docs/protocol/PROTOCOL.md) · [创作 Skill](skills/authoring/SKILL.md) |
| 理解个人资产与同步边界 | [Vault](docs/protocol/VAULT.md) |

用 nsh run M1.tsx 打开只读测评预览。M1 的[完整检查步骤](docs/experiments/M1.md#复现)包括编译器与原生宿主。协议示例仍为草案。
