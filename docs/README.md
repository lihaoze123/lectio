# Lectio 文档索引

先读[交接](HANDOFF.md)，看现在做到哪、下一步是什么。怎样检查、哪些没验证见[验收记录](VERIFICATION.md)，之后的安排见[路线图](ROADMAP.md)。

| 想知道什么 | 看哪里 |
| --- | --- |
| 给谁做、做什么、不做什么 | [愿景](product/VISION.md)、[产品需求](product/PRD.md) |
| 页面、流程和手机平板的差别 | [学习流程](design/PLAYGROUND.md#学习流程) |
| 地图、练习、导航为什么这样做 | [地图](product/MAP.md)、[练习](product/PRACTICE.md)、[导航](design/NAVIGATION.md) |
| 界面规则 | [DESIGN.md](../DESIGN.md)、[前端设计 Skill](../skills/frontend-design/SKILL.md)、[设计参考](design/REFERENCE.md)、[令牌](design/lectio.tokens.json) |
| 写课程 | [写讲义 Skill](../skills/lesson/SKILL.md)、[作者工具](../packages/compiler/publish/README.md)、[教学约定](protocol/TEACHING.md) |
| 课程文件里有什么，各样东西什么关系 | [格式](protocol/FORMAT.md)、[语义约定](protocol/PROTOCOL.md) |
| 代码怎么分工，存了什么，沙盒的边界 | [架构](architecture/ARCHITECTURE.md)、[阅读器说明](../apps/reader/README.md) |
| 打 Linux 安装包 | [打包](linux/README.md)、[给读者的说明](linux/RUN.md) |

返回次序、手势阈值、面板高度一类的选择按实现默认推进，发现更好的做法就直接改规则、样例和测试。涉及用户数据归谁、记录的含义、课程的权限，先写清影响再动手。

## 设计依据

- [Eazy Learn 架构](https://github.com/nishuzumi/eazy-learn/blob/main/docs/architecture.md) 提供从素材到课程的对照。
- [OpenAI Intelligent UI](https://openai.com/zh-Hans-CN/index/how-we-built-intelligent-ui/) 用于思考原语粒度和组合边界。
- [H5P 文件规范](https://h5p.org/documentation/developers/h5p-specification) 与 [QTI](https://www.1edtech.org/standards/qti) 可供分发和测评设计参考。Lectio 未承诺格式兼容。
- [NSH 沙盒](https://nsh.dev/docs/sandbox-and-capabilities.md) 与 [0.11.0 发行说明](https://github.com/longbridge/nsh/releases/tag/v0.11.0) 用于运行时原型评审。
