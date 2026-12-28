# 交接

2026-12-28，Linux x86_64，NSH 0.11.0。这份说明现在做到哪、下一步是什么。怎样检查、哪些没验证见[验收记录](VERIFICATION.md)。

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
| 分发试验版 | 新 `.lectio`、单文件网页和 PDF 都能导出，网页和 PDF 的样子已定稿，见[分发试验版](architecture/ARCHITECTURE.md#分发试验版)。应用还不能导入 |
| 图文排版的节奏 | 已定稿，规则在 [DESIGN.md](../DESIGN.md)，样板是“3.4 页面置换”，见[内容与行为](design/PLAYGROUND.md#内容与行为)里的“完整的一节” |

- 新样式只在 Playground 生效。**正式阅读器不接入，接入须用户另行同意。**
- **没有推送过。** 推送要等用户开口。提交的规矩见 [AGENTS.md](../AGENTS.md#提交)。

**接下来**　2026-12-28 用户同意的顺序，前一步定了才做后一步：

1. 公式、插图、提醒、例题和出处，连同[给 AI 看的写法说明](../skills/lesson/SKILL.md)。已做完。
2. 用新写法重写[“分页”](../examples/lessons/paging.mdx)。已定稿，接进了地图。
3. 写其余两节，[请求分页](../examples/lessons/demand.mdx)和[页框分配与抖动](../examples/lessons/allotment.mdx)。已定稿，接进了地图。自动播放和折线图这两节用不上，还没做。演示可以自动播放，默认不自动开始，读者一动手就停。
4. 让没看过项目的模型只凭说明试写一节。2026-12-28 试写了“多级页表”，只给说明、两篇范例和 OSTEP 第 20 章，讲义和练习都是第一次编译就通过，数字重算无误，桌面、手机和 PDF 都正常。它指出的问题已改进说明和编译器。同一天又换一个模型试写“堆的插入和删除”，用上了两处分步演示、一处滑块和自写的树，编译只报过一次错，每一步都和另外推演的一致。两次试写稿都没有收进项目。
5. 做 Vite 插件。2026-12-28 已定稿，见[边写边看](design/PLAYGROUND.md#边写边看)。
6. 谈正式格式和接入。2026-12-28 已定，都还没做：
   - **新格式取代旧格式**，不并存。旧代码等新的全部走通后一次切换、删除，在那之前正式阅读器照旧。旧教材和旧记录不迁移。概念先修、正式测评和变体题先放下。
   - **记录按名字认**。小节标题下写 `<Point id title goal aliases>`，没写的不算知识点。题目用“讲义/`name`”，书用 `book.json` 的 `id`。同一本书只有一份记录，换新版本接着用，名字对不上就当新的。打包时发现上次有的 `id` 不见了，提醒作者。
   - **包里再装**练习、小节练习 `drill`、题集 `sets` 和位图封面。只有标题的小节、讲义里的照片不装。网页和 PDF 不变。
   - **沙盒维持现状**，不另开进程。
   - 分几步接入，还在谈。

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
