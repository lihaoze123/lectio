# 讲义前端实验

Node 24 直接运行 TypeScript。先在仓库根进入 nix develop，在本目录执行 npm ci --ignore-scripts、npm run check 和 npm test。npm run sample 编译仓库内的第三节，npm run sample -- --check 只验证快照一致性。

**讲义程序**　`src/lesson.ts` 把标准 MDX 编译成程序和清单，供 Playground 试用，写法见[内容与行为](../../docs/design/PLAYGROUND.md#内容与行为)。样张在 `examples/lessons`。先在仓库根执行 `cargo build -p lectio-lesson-vm`，再执行 `npm run playground`，加 `-- --check` 只核对。`sdk/` 是讲义从 `lectio` 引入的东西，在沙盒里运行。`src/handout.ts` 在构建时算好打印版，`src/pack.ts` 把带 `book.json` 的文件夹变成 `.lectio` 里的文件，由 `crates/press` 打包。

以下是较早的固定样稿编译器，正式教材的流程仍不接受脚本。

compile 解析 Markdown 与 MDX 语法树，按节点种类和属性白名单生成带源位置的块。普通文本限标题、段落、行内代码和数学公式。特化节点包括 FIFO、静态图、双栏代码对照、引用和单选测评。禁止 import、展开、非 JSON 表达式及额外属性。此子集只验证固定样稿，尚不解析整包资源或知识图谱。

[随文交互测试](test/interactions.test.ts)用独立样例校验[草案](../../docs/protocol/PROTOCOL.md#随文交互)。实验能力表只存在于测试中，未向 compile 开放新标签。

sample 在开发时通过标准输入向 Rust 实验进程提供明确列入的两段脚本和页面序列。快照只包含讲义数据和核对过的轨迹。[复现与边界](../../docs/experiments/M1.md)。
