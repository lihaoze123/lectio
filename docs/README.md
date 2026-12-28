# Lectio 文档索引

Lectio 让读者用同一份教材连续阅读、沿知识点探索和主动练习。作者用声明式内容表达教学意图，读者可以离线学习，独立保管自己的数据。

**设计交接**　[Playground 对齐到哪、下一步谈什么](execution/PLAYGROUND-HANDOFF.md)。

**工程交接**　[从本地提交接手](execution/M4-HANDOFF.md)，查看[功能矩阵](execution/M4-VERIFICATION.md)、[分组证据](execution/M4-REVIEWS.md)和[教学原语专项](execution/M3-PRIMITIVES.md)。工程完成后的设计选择和最终验收留给后续对话。

[Linux 阅读器](linux/RUN.md)　[制作教材](author/README.md)　[边写边预览](author/PREVIEW.md)　[打包格式](protocol/PACKAGE.md)　[个人文件](protocol/VAULT.md)

[执行范围](execution/M4-GOAL.md)　[进度](execution/M4-PROGRESS.md)　[决策](execution/M4-DECISIONS.md)　[历史原型](execution/PLAN.md)

## 按任务阅读

| 需要解决的问题 | 主要依据 |
| --- | --- |
| 产品的用户、取舍和交付范围 | [愿景](product/VISION.md)、[产品需求与 R1–R7 验收](product/PRD.md) |
| 手机和桌面分别如何进入教材、切换任务、恢复上下文 | [信息架构与导航](design/NAVIGATION.md) |
| 如何组织路径、跨讲义学习、显示当前位置与足迹 | [学习地图](product/MAP.md) |
| 如何组题、判定、反馈、复盘，哪些作答会留下证据 | [练习与测评](product/PRACTICE.md)、[个人数据与恢复](protocol/VAULT.md) |
| 知识包包含什么，如何发布和校验 | [知识包协议](protocol/PROTOCOL.md)、[《虚拟内存》样例](../examples/courses/virtual-memory)、[创作 Skill](../skills/authoring/SKILL.md) |
| 如何选用原语、组合配方、关联轨迹、扩展或降级 | [教学内容与交互契约](protocol/TEACHING.md) |
| 实现中哪些职责属于编译器、共享核心和宿主 | [工程架构](architecture/ARCHITECTURE.md)、[仓库协作约定](../AGENTS.md) |
| 调整视觉和交互细节 | [硬性规则](../DESIGN.md)、[前端设计 Skill](../skills/frontend-design/SKILL.md)、[令牌](design/lectio.tokens.json)、[设计参考](design/REFERENCE.md) |

## 已确认的决策

- **入口与恢复**　学习首页为根页面，书架负责换教材，教材内有阅读、地图、练习。三视图独立保留状态，内容内的明确操作负责定位。主阅读位置、临时探索历史、学习记录分开管理。
- **学习地图**　知识图谱表达关系，地图展示推荐路径。知识点为主，允许局部并行、支线和活动。读者可随时跳读。学习足迹、当前位置和掌握情况分开表达。
- **练习**　阅读和随文探索默认不计入掌握度。独立练习默认日常模式，进入前明示。允许自由练习和独立考试。作者定义评分，宿主保留证据、解释掌握度。
- **内容与扩展**　先写完整讲义，再按需加入关系、原语和编排。配方在创作期展开，统一输出语义 IR。领域交互、生成和判定可以独立扩展。设备受限时保留可读内容。
- **交付**　桌面与移动端共用语义，各自设计导航、任务空间和输入。Linux 先验证，移动端正式交付另行排期。真实学习体验优先，协议和组件用真实教材验证。

## 如何使用这些文档

产品与协议文档记录目标行为，实际能力以入口、代码和可复跑测试为准。设计评审图和[早期原型记录](design/PROTOTYPE.md)只用于追溯。

返回次序、手势阈值、面板高度、节点材质、自动编排细节及类似选择按实现默认推进。发现更好的处理方式时，直接修改对应页面的规则、样例和测试，保留可复核的理由。无需逐项重新确认。涉及用户数据所有权、证据含义、第三方执行权限或已发布兼容性的变更，应先写清影响范围。

可用语法和命令以创作指南、0.1 发行协议和对应 Schema 为准。候选术语、草案字段和外部扩展 ABI 不代表可执行接口。现行界面仍遵守根目录设计规则。

## 设计依据

- [Eazy Learn 架构](https://github.com/nishuzumi/eazy-learn/blob/main/docs/architecture.md) 提供从素材到课程的对照。
- [OpenAI Intelligent UI](https://openai.com/zh-Hans-CN/index/how-we-built-intelligent-ui/) 用于思考原语粒度和组合边界。
- [H5P 文件规范](https://h5p.org/documentation/developers/h5p-specification) 与 [QTI](https://www.1edtech.org/standards/qti) 可供分发和测评设计参考。Lectio 未承诺格式兼容。
- [NSH 沙盒](https://nsh.dev/docs/sandbox-and-capabilities.md) 与 [0.11.0 发行说明](https://github.com/longbridge/nsh/releases/tag/v0.11.0) 用于运行时原型评审。
