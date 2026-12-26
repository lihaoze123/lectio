# Lectio 原生阅读器

当前保留 NSH 0.11.0 Mixed 模板的计数器与无头测试，用于确认 TSX 和 Rust 双向接线。App.tsx 是入口，ext/reader-native 是独立原生模块，nsh.json 记录本地开发标识。它尚未集成讲义渲染或包执行。

在根目录运行 nix develop 后进入本目录，依次运行 nsh check、nsh test、nsh build。使用 nsh run 查看模板。后续 UI 从 [设计规范](../../docs/design/DESIGN.md) 和 src/ui 开始。不要将模板控件当作已验收的视觉规范。
