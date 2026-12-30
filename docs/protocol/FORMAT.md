# `.lectio` 格式，第 1 版

2026-12-28 定。现在仍是早期，**不承诺兼容**：版本对不上就请作者重新打包，不迁移，也不带多套 SDK。

由 [`pack.ts`](../../packages/compiler/src/pack.ts) 编译和核对，[`lectio-book`](../../crates/book/src/lib.rs) 压成 zip，读包时再核对一遍。同一套工具对同样的内容打出同样的字节。没有另写 JSON Schema，以这两处代码为准。

## 作者的文件夹

| 文件 | 内容 |
| --- | --- |
| `book.json` | 书名、作者、章节和题集 |
| `paging.mdx` | 一节讲义，标题下用 `<Point>` 写明知识点。写法见[写讲义 Skill](../../skills/lesson/SKILL.md) |
| `paging.practice.mdx` | 这一节的练习，有就自动收进去，不用登记 |
| `cover.png`、`cover.jpg` 或 `cover.webp` | 封面，三选一，最多 4 MB。没有就由应用画。不收 SVG |

[`book.json`](../../examples/lessons/book.json) 的内容：

| 字段 | 说明 |
| --- | --- |
| `id`、`title`、`version`、`authors` | 必填 |
| `language` | 可选，讲义用什么语言写，如 `zh-CN`、`en`，不写就是 `zh-CN`。中文讲义两端对齐，其他语言左对齐。导出的网页和 PDF 里，按钮和提示也跟着它，目前有中文和英文，别的语言用英文 |
| `license`、`homepage` | 可选 |
| `source` | 写 `true` 才把讲义原文放进包里 |
| `chapters[].lessons[]` | `file` 是讲义文件。`title` 是地图上的小节名，不写就用讲义的大标题。`drill` 是小节练习的题名，不写就每个知识点取练习里的第一道 |
| `sets[]` | 题集，如章测验。`id`、`title`、`questions`，可以加一句 `note`。题目写成“讲义/题名”，如 `paging/offset`，只能选练习里的题 |

## 包里

| 文件 | 内容 |
| --- | --- |
| `manifest.json` | 格式 `lectio-1`、SDK 版本、书的信息 |
| `outline.json` | 章节、知识点、题目与答案、小节练习、题集、可查找的全文。不运行程序就能读 |
| `lessons/*.js`、`practice/*.js` | 编译好的讲义和练习 |
| `handout/*.json` | 打印版内容，打包时在沙盒里算好。导出 PDF 时不再运行讲义 |
| `pictures/*` | 讲义里用到的图片，文件名取自内容。`outline.json` 里每一节的 `pictures` 写明讲义里的名字对应哪个文件 |
| `cover.*` | 封面 |
| `source/` | 讲义原文，默认没有 |

多一个不认识的文件、重名或指到不存在的东西，整个包都不收。每张图片最多 4 MB，其他单个文件最多 8 MB，解开后合计 64 MB，`.lectio` 本身最多 32 MB。正文和答案解压就能看到，不放原文也不等于保密。

导出的网页和 PDF 不带练习、题集和封面。

## 读者的进度认什么

存在哪里见[存什么](../architecture/ARCHITECTURE.md#存什么)。

| 对象 | 认什么 |
| --- | --- |
| 书 | `book.json` 的 `id` |
| 知识点 | `<Point>` 的 `id`，整本书里不重复 |
| 题目 | “讲义/题名”，讲义是不带扩展名的文件名 |
| 题集 | `sets[].id` |

- 同一本书只有一份进度，换了新版本接着用。名字对不上就当新的，不去猜。不见了的留着记录，加回来还能接上。
- 名字定了就不改。**换了意思，就换个新名字。**
- 打包时如果要覆盖的那个文件里有、这次却没有的名字，会提醒作者。

## 没有装的

还没写、只有标题的小节，概念之间的先修关系，会变的题目。先修关系等真的要用时再加，会变的题在[公开之前](../ROADMAP.md#公开之前)补。
