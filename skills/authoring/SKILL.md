---
name: lectio-authoring
description: 编写或审阅 Lectio 知识包工程，检查教学叙事、知识关联、测评证据与分发边界。
---

先读仓库中的 docs/protocol/PROTOCOL.md、README.md 和 examples/virtual-memory/README.md。CLI 只实现清单读取。M1 固定样稿可按 docs/experiments/M1.md 预览，不能加载任意项目。不要把草案语法说成已验证的 API。

1. 先列学习者、前置知识和可观察的学习目标。将资料处理放在外部工具中，标记来源及可分发范围，无法核实的页码不可猜测。
2. 用讲义组织推理过程。概念 ID 独立于标题和文件名。定义必要的 requires、partOf 和 related，前两类分别检查环。仅在可独立测量时细化目标。
3. 默认用声明式原语，布局只表达意图。Widget 用于专门交互，Generator 用于可复现的变体。普通正文不插入脚本。
4. 区分探索和明示的正式测评。逐题检查目标、标准答案、解析和上下文。自包含题连同解析移出原文后仍须可读。
5. 从仓库根运行 cargo run -p lectio -- inspect examples/virtual-memory/manifest.json，按实际工程替换路径。另行核对例题计算、未覆盖目标、原始资料和个人数据。列明无法运行的检查。
