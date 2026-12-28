# Lectio 协作约定

中文沟通。版本管理优先用 jj status、jj diff、jj log 等 Jujutsu 命令，避免直接用改变仓库状态的 Git 命令。不要覆盖他人修改。进入 nix develop 使用项目锁定工具，勿依赖全局 NSH。

## 提交

- 做完一块、相关检查通过就提交，不用等人提醒，也不攒到一起。开始下一件事之前先看 `jj status`，有没提交的旧改动先处理。推送仍要用户同意。
- 一个提交只做一件事，单独拿出来能编译。先 `jj describe -m "…"` 再 `jj new`。混在一起时用 `jj split` 按路径拆。
- 说明用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/v1.0.0/)：`类型(范围): 中文说明`。类型用 feat、fix、docs、refactor、test、perf、build、chore。范围用模块名，如 playground、lesson、press、compiler、reader、cli、protocol，跨模块可省略。不兼容的改动在冒号前加 `!`。
- 样张还没定稿也可以提交，在正文里写明。之后的修改另起提交。

## 先读再改

从 [路线图](docs/ROADMAP.md) 确认当前阶段，再按模块查阅 [需求](docs/product/PRD.md)、[架构](docs/architecture/ARCHITECTURE.md)、[知识包协议](docs/protocol/PROTOCOL.md) 与 [Vault](docs/protocol/VAULT.md)。讨论中的示意代码不保证可调用。新决策同时更新文档、示例、Schema 和实际测试，明确哪些尚未落地。

- 用《虚拟内存》的真实需求验证抽象，避免预建空模块。协议不引入 NSH。CLI 和应用共享 Rust 核心。不得把 Node 依赖带进 QuickJS。
- 阅读与掌握分开。正式测评必须预先明示。原始证据由宿主保存，算法归应用，不把推断交给包作者。不要实现内置知识包版本迁移或回退。
- 输入包不可信。未经验证的动态扩展保持禁用。讲义程序只能在 `crates/lesson-vm` 的沙盒里运行，目前只供 Playground 使用，正式阅读器不运行。唯一的例外是导出的单文件网页，它用浏览器的隔离运行讲义，见 `apps/reader/page/host.js`，改动后要跑 `scripts/check-press.sh`。不得在宿主直接执行 MDX、导入任意包代码或加载第三方原生库来绕开隔离问题。
- 不提交学习者资料、密钥、Vault 或分发物。源材料放 examples/*/sources/，发布仅取明确资源。

## 验证

根目录运行 cargo fmt --all --check、cargo clippy --workspace --all-targets -- -D warnings、cargo test --workspace。阅读器有独立工作区，另在 apps/reader 运行 nsh check、nsh test、nsh build。不得编辑 .nsh 生成物。更新依赖时检查原生锁文件。

界面任务遵守根目录 [DESIGN.md](DESIGN.md)，按 [frontend-design 目录](skills/frontend-design/SKILL.md) 只读所需条目。涉及 Lectio 特有行为时，查[设计参考](docs/design/REFERENCE.md)对应小节。

涉及 NSH 时查阅 nsh 与 nsh-design-guides 技能及对应指南，以 0.11.0 生成类型和源码为准。界面实现前先写动效清单，再实现主题令牌和 src/ui 控件。真实界面须 nsh run，核对浅深色、键盘、读屏、动效和窄屏。无头测试不能替代视觉验收。未验证项显式列出。

## M1 原型检查

复现入口见 [M1 实验](docs/experiments/M1.md)。首次在 Nix 环境执行 npm ci --prefix packages/compiler --ignore-scripts。修改样稿时运行 npm run sample --prefix packages/compiler 并检查快照差异。运行 scripts/check-m1.sh，有 Linux 图形会话时另运行 scripts/m1-linux.sh。测试样稿用 nsh run M1.tsx。不得将开发专用的固定脚本白名单当作通用第三方扩展隔离机制。
