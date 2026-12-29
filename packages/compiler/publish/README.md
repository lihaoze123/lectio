# @lectio/sdk

用 MDX 写带教具、插图、公式和练习的 Lectio 讲义，边写边预览，再打包成 `.lectio`。

> **测试版，随时会有不兼容的改动。** 安装时锁定确切的版本号。目前只支持 Linux x64 和 Node 24.2 以上。现在的 Lectio 应用还不能打开这样打包的 `.lectio`。

## 开始

```sh
npm create @lectio/textbook@beta my-book
```

会建好一个能直接预览的项目，里面有一节可以照着改的讲义。在已有的项目里运行，就只加一本书。

也可以自己建：

```sh
npm install -D -E @lectio/sdk@beta vite
```

`vite.config.ts`：

```ts
import { lectio } from "@lectio/sdk/vite";

export default { plugins: [lectio()] };
```

`tsconfig.json`，让编辑器认识 `lectio` 里的组件：

```json
{ "extends": "@lectio/sdk/tsconfig.json", "include": ["**/*.tsx"] }
```

一本书一个文件夹，里面放 `book.json` 和讲义。最小的 `book.json`：

```json
{
  "id": "me.first-book",
  "title": "第一本书",
  "version": "0.1.0",
  "authors": ["作者"],
  "chapters": [{ "title": "第一章", "lessons": [{ "file": "hello.mdx" }] }]
}
```

`hello.mdx`：

```mdx
import { Point } from "lectio";

# 一页有多大

<Point id="page-size" />

常见的页是 4 KiB，也就是 4096 字节。
```

## 命令

```sh
# 预览，保存后自动更新
npx vite --config vite.config.ts 书目录
# 检查整本书，打包到 书目录/dist
npx vite build --config vite.config.ts 书目录
# 截成图，要有 Chrome
npx lectio-look 书目录/hello.mdx
```

`lectio-look` 默认不截打印版。要看，用环境变量 `LECTIO_PRINT_FONTS` 指明放着 Geist 和思源黑体的文件夹，几个文件夹用冒号隔开。Chrome 不在默认位置时用 `CHROME` 指明。

## 写法

`node_modules/@lectio/sdk/skills/lesson/SKILL.md` 讲了怎么选教具、每个组件怎么用，可以直接交给模型读。写完的样张在同一个包的 `examples/lessons` 里。

## 许可

保留所有权利。用到的第三方软件和字体见 `THIRD-PARTY.txt`，`@lectio/sdk-linux-x64` 里也有一份。
