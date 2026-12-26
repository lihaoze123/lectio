# Lectio 协作约定

中文沟通。版本管理优先用 jj status、jj diff、jj log 等 Jujutsu 命令，避免直接用改变仓库状态的 Git 命令。不要覆盖他人修改。进入 nix develop 使用项目锁定工具，勿依赖全局 NSH。

## 先读再改

从 [路线图](docs/ROADMAP.md) 确认当前阶段，再按模块查阅 [需求](docs/product/PRD.md)、[架构](docs/architecture/ARCHITECTURE.md)、[知识包协议](docs/protocol/PROTOCOL.md) 与 [Vault](docs/protocol/VAULT.md)。讨论中的示意代码不保证可调用。新决策同时更新文档、示例、Schema 和实际测试，明确哪些尚未落地。

- 用《虚拟内存》的真实需求验证抽象，避免预建空模块。协议不引入 NSH。CLI 和应用共享 Rust 核心。不得把 Node 依赖带进 QuickJS。
- 阅读与掌握分开。正式测评必须预先明示。原始证据由宿主保存，算法归应用，不把推断交给包作者。不要实现内置知识包版本迁移或回退。
- 输入包不可信。未经验证的动态扩展保持禁用。不得以直接执行 MDX、在宿主导入任意包代码或加载第三方原生库来绕开隔离问题。
- 不提交学习者资料、密钥、Vault 或分发物。源材料放 examples/*/sources/，发布仅取明确资源。

## 验证

根目录运行 cargo fmt --all --check、cargo clippy --workspace --all-targets -- -D warnings、cargo test --workspace。阅读器有独立工作区，另在 apps/reader 运行 nsh check、nsh test、nsh build。不得编辑 .nsh 生成物。更新依赖时检查原生锁文件。

涉及 NSH 时查阅 nsh 与 nsh-design-guides 技能及对应指南，以 0.11.0 生成类型和源码为准。界面实现前读 [设计规范](docs/design/DESIGN.md)，先写动效清单，再实现主题令牌和 src/ui 控件。真实界面须 nsh run，核对浅深色、键盘、读屏、动效和窄屏。无头测试不能替代视觉验收。未验证项显式列出。
