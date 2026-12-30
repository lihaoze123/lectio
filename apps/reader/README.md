# Lectio 原生阅读器

在仓库根运行 `nix develop`，进入 `apps/reader` 后运行 `nsh run App.tsx`。使用 NSH 0.11.0。验证时先设 `export LECTIO_HOME="$(mktemp -d)"` 并复用同一绝对路径。正式桌面归档见[启动说明](../../docs/linux/RUN.md)。

| 位置 | 内容 |
| --- | --- |
| `App.tsx` | 正式应用。从本地文件导入教材，个人文件见 [Vault](../../docs/protocol/VAULT.md)。`lectio dev` 也用它打开隔离的[作者预览](../../docs/author/PREVIEW.md) |
| `Reader.tsx` | 新阅读器，读新格式的 `.lectio`，进度存在本机。做完后取代 `App.tsx` |
| `Playground.tsx` | 设计样张，用 `nsh run Playground.tsx` 打开，说明见 [Playground](../../docs/design/PLAYGROUND.md)。不写学习记录 |
| `src/` | 正式应用的代码。`desktop` 和 `learning` 是旧阅读器。`flow`（地图、讲义页、练习、书架、设置）、`compose`（运行和画讲义）、`content`、`primitives` 是新阅读器，和样张共用。`ui` 是[共用的界面层](src/ui/README.md) |
| `playground/` | 样张自己的内容和假数据。定稿的界面已经搬进 `src/` |
| `page/` | 导出的单文件网页，也是作者预览的壳，由 `scripts/build-page.sh` 单独打包 |
| `ext/` | Rust 扩展，各是独立的工作区。`reader-native` 管文件和预览，`lesson-native` 读课程、存进度、接讲义沙盒，里面的 `starter.lectio` 是随应用带的课 |
| `tests/` | `app` 测旧阅读器，`reader` 测新阅读器，`playground` 测样张 |

NSH 要求能单独启动的入口和 `nsh.json` 放在同一层，否则读不到窗口配置和 Rust 扩展，所以 `Playground.tsx`、`Reader.tsx` 和 `App.tsx` 一起留在根上。

`tests/app/books.generated.ts` 由 `python3 scripts/test-books.py` 从 `examples/courses` 生成，不要手改。

各类改动要跑的检查见[验收记录](../../docs/VERIFICATION.md#怎样检查)。
