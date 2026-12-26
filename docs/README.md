# Lectio 文档索引

首次参与建议按愿景、产品需求、路线图的顺序阅读。实现范围以 [路线图](ROADMAP.md) 为准。当前可运行入口见[仓库首页](../README.md)。

| 领域 | 主要文档 | 决策边界 |
| --- | --- | --- |
| 产品 | [愿景](product/VISION.md) · [需求和验收](product/PRD.md) | 离线独立教材，个人资产开放，创作与学习助教解耦 |
| 体验 | [设计规范](design/DESIGN.md) | 出版物排版，原生工具导航，局部交互反馈 |
| 工程 | [架构](architecture/ARCHITECTURE.md) | Rust 核心、NSH Mixed 阅读器、TS 创作工具 |
| 内容 | [知识包协议](protocol/PROTOCOL.md) · [示例](../examples/virtual-memory/README.md) | 使用声明式正文，隔离扩展，分发单文件 |
| 学习记录 | [Vault](protocol/VAULT.md) | 证据可重放，掌握度可重算，文件由学习者管理 |

## 决策状态

**已确认**　讲义和概念多对多，目标可选，先修条件只提示。教学探索与正式测评分离。作者可定义评分，应用解释证据。跨包映射暂缓。Linux 先实现，移动端同步考虑设计。

**待实验**　动态代码的实例级隔离、扩展渲染开销、长文跨块选择、公式排版、热刷新状态恢复。验证标准见 M1。正式协议冻结前需同步修改示例、校验器和 Schema。

**暂定值**　文件后缀、目录和字段示例、命令名称、开发包标识、动效和排版数值。不得将其作为已发布的兼容性承诺。

## 设计依据

- [Eazy Learn 架构](https://github.com/nishuzumi/eazy-learn/blob/main/docs/architecture.md) 提供从素材到课程的对照。
- [OpenAI Intelligent UI](https://openai.com/zh-Hans-CN/index/how-we-built-intelligent-ui/) 用于思考原语粒度和组合边界。
- [H5P 文件规范](https://h5p.org/documentation/developers/h5p-specification) 与 [QTI](https://www.1edtech.org/standards/qti) 可供分发和测评设计参考。Lectio 未承诺格式兼容。
- [NSH 沙盒](https://nsh.dev/docs/sandbox-and-capabilities.md) 与 [0.11.0 发行说明](https://github.com/longbridge/nsh/releases/tag/v0.11.0) 用于运行时原型评审。
