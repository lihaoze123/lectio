# 交接

2026-12-29，Linux x86_64，NSH 0.11.0。这份说明现在做到哪、下一步是什么。怎样检查、哪些没验证见[验收记录](VERIFICATION.md)。

## 现在到哪了

| 部分 | 状态 |
| --- | --- |
| 正式阅读器、CLI、《虚拟内存》首册 | 功能做完，R1–R7 在 Linux 上走通。外观还是旧的，设计和最终验收没有签收 |
| 设计底座、十六个交互原语、动效 | 已定稿，规范是根目录 [DESIGN.md](../DESIGN.md) |
| 学习流程的规则 | 已逐项同意，见[学习流程](design/PLAYGROUND.md#学习流程) |
| 地图页、讲义内容组件 | 已定稿 |
| 知识点页 | 已定稿，直接取整节讲义里的那一段 |
| 练习 | 按“复习、做题、题集”重做，会不会由读者说了算，2026-12-28 定稿 |
| 书架和设置 | “我的”改名书架，一本一行，设置是独立一页，从侧栏底部进入，2026-12-28 定稿 |
| 查找 | 名字和讲义正文都能查，点开翻到那一段，2026-12-28 定稿 |
| 内容与行为四页，连同讲义的写法 | 2026-12-28 定稿，见[内容与行为](design/PLAYGROUND.md#内容与行为) |
| 新格式 | 新 `.lectio`、单文件网页和 PDF 都能导出，网页和 PDF 的样子已定稿，见[新的打包和导出](architecture/ARCHITECTURE.md#新的打包和导出)。应用还不能导入 |
| 图文排版的节奏 | 已定稿，规则在 [DESIGN.md](../DESIGN.md)，样板是“3.4 页面置换”，见[内容与行为](design/PLAYGROUND.md#内容与行为)里的“完整的一节” |

- 新样式只在 Playground 生效。**正式阅读器不接入，接入须用户另行同意。**
- **没有推送过。** 推送要等用户开口。提交的规矩见 [AGENTS.md](../AGENTS.md#提交)。

**接下来**　2026-12-28 用户同意的顺序，前一步定了才做后一步：

1. 公式、插图、提醒、例题和出处，连同[给 AI 看的写法说明](../skills/lesson/SKILL.md)。已做完。
2. 用新写法重写[“分页”](../examples/lessons/paging.mdx)。已定稿，接进了地图。
3. 写其余两节，[请求分页](../examples/lessons/demand.mdx)和[页框分配与抖动](../examples/lessons/allotment.mdx)。已定稿，接进了地图。
4. 让没看过项目的模型只凭说明试写一节。2026-12-28 试写了“多级页表”，只给说明、两篇范例和 OSTEP 第 20 章，讲义和练习都是第一次编译就通过，数字重算无误，桌面、手机和 PDF 都正常。它指出的问题已改进说明和编译器。同一天又换一个模型试写“堆的插入和删除”，用上了两处分步演示、一处滑块和自写的树，编译只报过一次错，每一步都和另外推演的一致。两次试写稿都没有收进项目。
5. 做 Vite 插件。2026-12-28 已定稿，见[边写边看](design/PLAYGROUND.md#边写边看)。
6. 补讲义的表达力，2026-12-28 同意先做完这些，再接着做第 8 条的第 2 步。每件先对齐再动手，只动 Playground 和编译器：
   1. **自动播放和会动的图**　2026-12-28 定稿。写法见[内容与行为](design/PLAYGROUND.md#内容与行为)，样板是 [`tree.mdx`](../examples/lessons/tree.mdx)。
   2. **数据图**　2026-12-28 定稿。样板是 [`chart.mdx`](../examples/lessons/chart.mdx)，3.4 的 Belady 异常和 LRU 也换成了图。
   3. **直接动手**　改访问序列在 3.4 里，排序、归类、放置、配对、连线、拼装六种题的样板是 [`moves.mdx`](../examples/lessons/moves.mdx)，排序用在 3.3，归类和配对用在练习里。两件都在 2026-12-28 定稿。过程判断是 `<Walk>`，走完才判，同一天定稿，样板是 [`walk.tsx`](../examples/lessons/walk.tsx)，用在 3.4 的练习里。
   4. **图片**　已定稿。
   5. **给模型看效果的命令**　`npm run look`，2026-12-29 定稿。用它看过全部样张，修了三处：窄屏上填空表格被切掉一格，对错标记压住小圆里的数字，连线和归类题判完后纸片上的字被挤成更多行。

   画图省力的写法、第三方计算库等真的需要了再做。助教相关的放到接入以后。看过 nsh-graph 和 SuperNSH/skia，都没有用：前者是给力导向关系图用的，后者只支持 macOS 和 Linux，导出的网页跑不了。
7. 把手机和平板打磨好，2026-12-29 定。它们和桌面一样重要，先在 Playground 做完，再回到第 8 条的第 2 步。

   | | 手机、竖着的平板 | 横着的平板 | 桌面 |
   | --- | --- | --- | --- |
   | 导航 | 悬浮底栏，图标加文字，内容从下面滚过。平板上居中，最宽 480 | 左侧窄栏，三项在竖直方向居中 | 侧栏 |
   | 三项 | 学习、练习、我的 | 同左 | 学习、练习、书架，设置在侧栏底部 |
   | 继续 | 浮在底栏上方，往下滚时两者并成一行 | 地图下方 | 地图下方 |
   | 讲义 | 底栏换成目录、文字、下一个，往下读时退出 | 窄栏换成返回、目录、文字、下一个 | 侧栏是这一小节的目录 |

   不做手机横屏，也不做左右换边。已做出来，等用户在真机上看过才算定稿。
8. 用新格式取代旧格式，2026-12-28 同意分四步，每步用户点头再走下一步。旧教材和旧记录不迁移，概念先修、正式测评和变体题先放下，沙盒不另开进程。
   1. **格式**　已做完，**等用户试过**。规矩见[新格式](protocol/FORMAT.md)。
   2. **新阅读器**　把 Playground 里定稿的页面搬成正式代码，用单独的入口启动，内容全部从 `.lectio` 读。Playground 和它共用一份代码，不重新设计。
   3. **学习记录**　进度、复习、设置和读到哪里存到本机。每本书一个文件，先写新文件再替换，留一份上次的副本。旧的证据日志、冲突文件和分步恢复不搬。
   4. **切换**　默认入口换成新的，删旧界面、旧格式、旧命令和旧教材，`lectio-press` 并进 `lectio build` 和 `lectio export`。**动手前先把要删的列给用户看。**

   前三步不碰现在的正式阅读器。

写进正式协议、重构阅读器都要另行同意。

## 代码在哪

| 要改什么 | 从哪里读起 |
| --- | --- |
| 教材工程、诊断和生成 | `crates/cli`、`crates/protocol`、[发行协议](protocol/PACKAGE.md)、`examples/courses/virtual-memory` |
| 正式阅读器 | `apps/reader/App.tsx`、`src/desktop`、`src/learning`、`ext/reader-native` |
| 样张 | `apps/reader/Playground.tsx`、`apps/reader/playground`，各页说明见 [Playground](design/PLAYGROUND.md) |
| 讲义的写法、沙盒 | `packages/compiler`、`crates/lesson-vm`、`apps/reader/playground/compose`、`examples/lessons` |
| 导出网页和 PDF | `crates/press`、`apps/reader/page` |
| 作者的预览和打包 | `packages/compiler/src/vite.ts`、`packages/compiler/preview`、`apps/reader/page/preview.tsx` |

各目录的分工见[阅读器说明](../apps/reader/README.md)。

学习流程的代码在 `apps/reader/playground/flow/`。

| 文件 | 内容 |
| --- | --- |
| `outline.ts`、`find.ts`、`quizzes.ts` | 目录，查找，从讲义清单取练习题。`memory.ts` 用 FSRS 安排复习。讲义和 `*.practice.mdx` 在 `examples/lessons/` |
| `course.ts` | 路由、学习记录、“继续”去哪、出题 |
| `map.tsx` | 地图、小节条、目录、节点气泡 |
| `point.tsx`、`paper.tsx` | 知识点页，和它背后一直开着的讲义 |
| `drill.tsx`、`tabs.tsx`、`shelf.tsx`、`settings.tsx`、`parts.tsx` | 做题与结果，练习和查找，书架，设置，共用件 |

《操作系统》列了整本目录，写了内容的是第 3 章的 3.2 到 3.5。进度只在内存里，关窗就清空。

## 内容与行为的拆分：怎么定的

- 借了 [json-render](https://github.com/vercel-labs/json-render) 的几点：内容只是数据，组件只报告事件，状态放在组件外面，按条件显示。没有引入这个库。
- 起初建议“作者只能选现成的内容和行为”，用户否决：**不要限制太死，应该能自由发挥创造力**。于是分三层，默认省心，想发挥时层层放开。
- 应用守住的底线：状态和答案在组件外面，每个组件公开部位和值，颜色含义统一，手机、键盘和读屏都能用。
- **作者只写标准 MDX 加我们的 SDK**，编译成程序和清单，程序在沙盒里运行，应用用自己的组件画。标签写法不要太像 DSL，按 AI 擅长的来。行尾 `[!名字]` 和照抄原文都试过，用户否决了照抄，因为重复的行没法指。
- 图论这类内容直接写标准 SVG，带 `id` 的图形就是部位。等真实讲义嫌手写坐标麻烦了，再考虑专门的标签。
- 部位目前的粒度：代码到行，表格到格，公式到作者分好的项。用户没有反对，也没有专门确认。

## 用户反复强调的

- 不为了用交互而用交互。一段话或一张图能学得一样好，就不用。
- 给作者的工具不要限制太死，要能自由发挥。
- 要务实的应用：每页一个明显的下一步，其余用到才出现，少造概念。
- 克制中性，参照 cuvii.dev，保留蓝色微拟物主按钮。不要花哨，也不要冷冰冰的专业工具感。悬停不加阴影。
- 不满意只修小处的“小打小闹”，先看结构和构图。功能测试通过不等于布局合格，交付前要逐张看截图：对齐、重心、重复的文字、和周围是不是同一种形状。
- 讨论时一次只问一个问题，并给出推荐。

## 旧记录在哪

2026-12-28 整理目录时，删掉了做完的实验和过期的过程记录。最后一个含有它们的提交是 jj 变更 `tlzwyplx`，例如：

```sh
jj file list -r tlzwyplx docs/execution
jj file show -r tlzwyplx docs/execution/M4-REVIEWS.md
```

| 找什么 | 在 `tlzwyplx` 里的位置 |
| --- | --- |
| M1、早期原型、学习原型的入口和代码 | `apps/reader/{M1,Prototype,Learning}.tsx`、`apps/reader/src/lab`、`crates/m1-lab` |
| 177 份盲审的逐轮处置 | `docs/execution/M4-REVIEWS.md`、`M3-PRIMITIVES.md` |
| M4 的目标、进度、决策全文和分批证据 | `docs/execution/M4-*.md` |

M4 的工程提交是 jj 变更 `tlzowszz`。交付包、隔离学习数据、评审原件和截图在仓库外，都在 `~/Documents/Codex/2026-12-26/nsh-dev-brilliant-org-duolingo-https`：`outputs/Lectio-M4` 是交付包，`work/m4` 是底层证据。
