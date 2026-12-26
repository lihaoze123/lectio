# 工程架构与验证边界

采用 Rust 核心、NSH Mixed 阅读器及 TypeScript 创作生态。协议与学习规则独立于平台。下图为目标依赖，箭头表示调用或输入，不代表当前均已实现。

~~~text
Skill / 编辑器 / 未来 MCP
          ↓
  lectio CLI ──→ TS 编译前端 ──→ IR
          ↓                       ↓
       Rust protocol ←── 共享校验、构建与加载
                                  ↓
  NSH TSX ←→ reader-native ←→ runtime / engine ←→ vault
       ↑                          ↑
  教学原语                   隔离的扩展实例
~~~

| 位置 | 责任和限制 |
| --- | --- |
| crates/protocol | 可移植数据结构、版本与引用校验，不引入 UI、磁盘或模型 |
| crates/cli | 命令、诊断、退出码，调用共享校验，不在 CLI 重写学习规则 |
| packages/compiler | 解析受限 MDX 为带源码位置的 IR。Node 只存在于开发侧 |
| packages/sdk、packages/primitives | 作者可见的数据与生命周期契约、教学行为及组合。不得依赖阅读器私有状态 |
| apps/reader | TSX 负责界面与瞬时状态。ext/reader-native 为独立 Cargo 工作区，通过 nshm 暴露类型化接口 |
| 后续 engine、vault、runtime | 分别管理证据解释、用户文件和包执行。需要时拆 crate，不预建空模块 |

## 数据和信任边界

1. 不运行文档中的表达式。构建侧使用语法树拒绝未声明节点。Rust 校验结构与引用，CLI 和加载器共用。导入时不能信任作者曾运行检查。
2. 在宿主展示首段正文前完成版本与资源检查。原生 TextView 负责支持的 Markdown 片段，编译器负责块级结构和教学标签。跨块选择、公式、中文排版、长文定位需实测。
3. 运行时将包视为不可信。Rust 扩展仅随可信宿主构建。先验证独立视图、权限收窄、消息边界、资源限额和销毁能否满足需求。NSH 的应用级隔离不能直接等同于每个组件隔离。未通过验证时禁止运行第三方代码。
4. 组件报告动作及评分，宿主验证、持久化并计算掌握度。Rust 持有持久状态，TSX 通过绑定消费，不维护第二份可写副本。跨视图切换以实例身份恢复状态。
5. 创作侧预览使用同一阅读器和校验路径，使用独立的临时 Vault。热刷新保留位置，不能污染真实学习证据。编译诊断回指原文。

## CLI 目标契约

init 建工程，dev 监听并预览，check 返回结构化诊断，test 验证评分器、生成器和组件，preview 导出指定视口和主题的截图，inspect 检查图谱与测评覆盖，build 生成单文件。自动化接口需稳定错误码、文件位置、机器可读输出和失败退出码。当前仅支持 README 列明的入口。

## 环境

flake.nix 继承既有 Fenix 与 NSH 运行时打包思路，保留 Linux GTK、WebKit、GIO 和 lld 配置，增加 Node，去掉排版工具链。锁定 [NSH 0.11.0](https://github.com/longbridge/nsh/releases/tag/v0.11.0)。升级时同步 Nix 发布物校验值、原生依赖和锁文件。Linux 为首验目标，其他平台不能从 Linux 测试推断通过。
