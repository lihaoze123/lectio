# 讲义编译器，`@lectio/sdk`

Node 24 直接运行 TypeScript。先在仓库根进入 nix develop，在本目录执行 `npm ci --ignore-scripts`、`npm run check` 和 `npm test`。正式教材由 `lectio` 命令编译，不经过这里，也不接受脚本。

**讲义程序**　`src/lesson.ts` 把标准 MDX 编译成程序和清单，供 Playground 试用，写法见[写讲义 Skill](../../skills/lesson/SKILL.md)。改了组件的参数后运行 `npm run guide`，更新说明里的参数表。样张在 `examples/lessons`。先在仓库根执行 `cargo build -p lectio-lesson-vm -p lectio-notation`，再执行 `npm run playground`，加 `-- --check` 只核对。`sdk/` 是讲义从 `lectio` 引入的东西，在沙盒里运行。`src/handout.ts` 在构建时算好打印版，`src/pack.ts` 把带 `book.json` 的文件夹变成 `.lectio` 里的文件，由 `crates/press` 打包。

**边写边看**　`src/vite.ts` 是 Vite 插件。在仓库里用，先在仓库根执行一次：

```sh
cargo build -p lectio-lesson-vm -p lectio-notation -p lectio-press
scripts/build-page.sh
npm ci --prefix examples/lessons --ignore-scripts
```

以后在 `examples/lessons` 里运行 `npm run dev` 预览，`npm run build` 打包到 `dist`。在 `vite.config.ts` 里用 `lectio({ html: true })` 可一起生成单文件网页。已有新格式的教材，也可以在仓库根运行 `node packages/compiler/src/cli.ts export 书.lectio --only 1.2` 导出一节，去掉 `--only 1.2` 就导出整本。

**看效果**　`npm run look -- ../../examples/lessons/clock.mdx` 把一节截成图，给开不了窗口的模型看，用法见[写讲义 Skill](../../skills/lesson/SKILL.md#核对)。准备和上面一样，另外要有 Chrome，不在默认位置时用环境变量 `CHROME` 指明。图片放在系统的临时目录。量的是网页：图里的字互相压住、超出图的边，或者内容伸出屏幕又滑不过去。

**发布**　作者从 npm 装 `@lectio/sdk`，见[包内说明](publish/README.md)。本目录标着 `private`，不能直接发布。`scripts/build-sdk.sh` 在 `target/sdk` 组出三个包：编译好的 JavaScript、类型、网页壳、写法说明和样张，以及 `@lectio/sdk-linux-x64` 里静态链接的三个原生程序，还有 `npm create @lectio/textbook@beta` 用的 `@lectio/create-textbook`，源码在 [packages/create](../create/index.js)。`scripts/check-sdk.sh` 在空文件夹里试装。都通过后，先发原生的，再发 `@lectio/sdk`，最后发 `@lectio/create-textbook`，版本号都一样，只改 `package.json` 里那一处。发布要用户同意。

| 文件 | 做什么 |
| --- | --- |
| `src/look.ts`、`src/chrome.ts` | 截图和量尺寸。打印版由 `lectio-press sheets` 出图 |
| `src/tools.ts` | 原生程序和网页壳在哪里，仓库里和装好的包里各有一套 |
| `src/page.ts` | 把讲义填进网页壳，预览和截图共用 |
| `src/workshop.ts` | 盯着讲义文件夹，只重编受影响的，留着上一次能用的，定位报错 |
| `preview/replay.ts` | 记住读者做过什么，在改过的讲义里重做一遍 |
| `preview/shell.ts` | 放进网页壳，夹在应用和 `page/host.js` 之间。导出的网页不带 |
| `preview/outer.ts` | 壳外面的窗口，和 Vite 通信。壳本身仍不能联网 |
