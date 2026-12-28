# 讲义编译器

Node 24 直接运行 TypeScript。先在仓库根进入 nix develop，在本目录执行 `npm ci --ignore-scripts`、`npm run check` 和 `npm test`。正式教材由 `lectio` 命令编译，不经过这里，也不接受脚本。

**讲义程序**　`src/lesson.ts` 把标准 MDX 编译成程序和清单，供 Playground 试用，写法见[内容与行为](../../docs/design/PLAYGROUND.md#内容与行为)。样张在 `examples/lessons`。先在仓库根执行 `cargo build -p lectio-lesson-vm`，再执行 `npm run playground`，加 `-- --check` 只核对。`sdk/` 是讲义从 `lectio` 引入的东西，在沙盒里运行。`src/handout.ts` 在构建时算好打印版，`src/pack.ts` 把带 `book.json` 的文件夹变成 `.lectio` 里的文件，由 `crates/press` 打包。
