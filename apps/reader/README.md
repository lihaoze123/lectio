# Lectio 阅读器

在仓库根运行 `nix develop`，进入 `apps/reader` 后运行 `nsh run App.tsx`。使用 NSH 0.11.0。学习记录存在哪里见[存什么](../../docs/architecture/ARCHITECTURE.md#存什么)。

| 位置 | 内容 |
| --- | --- |
| `App.tsx` | 应用的入口 |
| `Playground.tsx` | 设计样张，用 `nsh run Playground.tsx` 打开，说明见 [Playground](../../docs/design/PLAYGROUND.md)。不写学习记录 |
| `src/` | 正式代码。`flow`（地图、讲义页、练习、书架、设置）、`compose`（运行和画讲义）、`content`、`primitives`（教具）和样张共用。`ui` 是[共用的界面层](src/ui/README.md) |
| `playground/` | 样张自己的内容和假数据。定稿的界面已经搬进 `src/` |
| `page/` | 导出的单文件网页，也是作者预览的壳，由 `scripts/build-page.sh` 单独打包 |
| `ext/` | Rust 扩展，`lesson-native` 是独立的工作区，读课程、存进度、接讲义沙盒，里面的 `starter.lectio` 是随应用带的课 |
| `tests/` | `reader` 测应用，`playground` 测样张 |

NSH 要求能单独启动的入口和 `nsh.json` 放在同一层，否则读不到窗口配置和 Rust 扩展，所以 `Playground.tsx` 和 `App.tsx` 一起留在根上。

各类改动要跑的检查见[验收记录](../../docs/VERIFICATION.md#怎样检查)。
