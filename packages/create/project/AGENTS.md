# 写这本书

- 动手前先读 `node_modules/@lectio/sdk/skills/lesson/SKILL.md`，它讲怎么选教具、每个组件怎么写。没有这个文件就先运行 `npm install`。
- 写完的样张在 `node_modules/@lectio/sdk/examples/lessons`，先读 `paging.mdx`。`book.json` 的写法见同一个包的 `docs/protocol/FORMAT.md`。
- 新写的一节要登记到 `book.json`。练习写在旁边的 `主题.practice.mdx`，不用登记。
- 书、知识点、讲义文件和题目的名字用来认学习进度，定了就不改。
- 写完运行 `npm run build`，改到没有报错。再运行 `npm run look -- 主题.mdx`，截图要逐张看，需要 Chrome。
