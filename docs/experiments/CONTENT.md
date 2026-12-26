# 编辑学习原型的两册教材

[《虚拟内存》](../../examples/virtual-memory/README.md)展示四节讲义、关联地图和两组练习。[《二进制入门》](../../examples/binary/lectures/weights.mdx)只有一节，用来验证换书、复用讲义控件和省略显式路径。两册都由固定文件清单离线生成。改动输入后再生成，避免直接编辑应用内的快照。

## 修改一段讲解

以[《请求分页》](../../examples/virtual-memory/lectures/paging.mdx)为例。首行的一级标题是读者进入讲义后看到的问题。二级标题的第一个词是锚点，后面是展示标题。

~~~mdx
# 地址 8205 落在哪一页？

## translation 把地址拆成两段

在[虚拟内存](#virtual-memory)中，先把地址拆成**页号**和**页内偏移**。

## fault 页表里写着「不在内存」

进程有权读取这一页，但它还没装入内存。处理器会触发缺页中断。

<Reflect prompt="缺页一定伴随置换吗？" answer="有可用的空页框时，可以直接装入。" criteria={["区分了缺页和置换"]} />
~~~

段落可用纯文本、加粗和链接。普通链接的目标必须出现在同段的 `references` 里。阅读足迹依据 `teaches` 计算。两者都在[索引](../../examples/virtual-memory/learning-path.json)中声明。修改可见标题时保留锚点，回顾和练习才能继续定位。索引格式允许整节讲授，当前两册原型使用段落级声明。

`Reflect` 由宿主展示参考答案与自评要点。属性值只接收静态数据。[《页面置换》](../../examples/virtual-memory/lectures/replacement.mdx)另有 `Fifo`、`Walkthrough`、`Prediction` 三个固定控件。它们使用[原样稿](../../examples/virtual-memory/lectures/03-fifo.mdx)的访问序列和 M1 构建出的轨迹。`#six`、`#three`、`#four`、`#end` 是本节保留的教具操作。其他讲义不能调用这些动作。

## 添加一道题

1. 在 `learning-path.json` 的 `questions` 登记稳定身份、一个考察目标和抽取范围。目标可填概念或它的细分目标，例如 `fifo.eviction`。独立题选 `standalone`，依赖现场队列的预测选 `inline`。
2. 在 [materials.json](../../examples/virtual-memory/materials.json) 的 `questions` 填写同一身份、回顾讲义和锚点、题面、选项、正确选项的零起始下标、逐项反馈、提示与解析。独立题要写全初始条件。只有 `fifo-anomaly` 复用受限样稿里的正式题面和判定。
3. 需要固定顺序时，在索引的 `plans` 中列出独立题 ID，在 `materials.json` 中指定计划标题。`fifo-review` 固定两题。`vm-review` 有四个位置，首题答错时允许在日常练习将末题换成同一目标的新题。作者通过 `review.missed` 引用首题，`review.variant` 引用备选题。
4. 需要在地图增加活动时，把计划 ID 加到 `path`。省略整条路径时按讲解顺序安排概念，并优先满足先修建议。当前原型只接收单一路线。

[索引 Schema](../../schemas/learning-path.schema.json)和[材料 Schema](../../schemas/materials.schema.json)约束文件结构。[编译器](../../packages/compiler/src/book.ts)再检查跨文件身份、锚点、引用、目标、评分范围和反馈对应关系。[测试](../../packages/compiler/test/book.test.ts)覆盖恶意语法和不一致数据。题意是否清楚、答案本身是否正确仍需教学复核。

## 生成与检查

在仓库根目录执行。首次准备依赖后，可省略安装步骤。

~~~sh
nix develop
npm ci --prefix packages/compiler --ignore-scripts --no-audit --no-fund
npm run learning --prefix packages/compiler
npm run check --prefix packages/compiler
npm test --prefix packages/compiler
npm run learning --prefix packages/compiler -- --check
~~~

`learning` 从[固定文件清单](../../packages/compiler/src/learning.ts)生成 [Book 数组](../../apps/reader/src/learning/content.generated.ts)和材料 Schema。检查模式只比对内容。改动 M1 样稿后还须运行 `npm run sample --prefix packages/compiler` 并核对轨迹。两种快照互相独立。

原型只接受预先指定的本地样本。构建工具解析 MDX 语法树，拒绝导入、脚本、动态值、自由样式和外链。宿主读取静态数据。此流程不提供任意来源的包导入、领域扩展执行或已发布教材迁移。验收时用隔离的原型数据目录，避免把新改的题面与先前冻结的题目快照混用。
