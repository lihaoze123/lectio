# Lectio

离线的交互式课程：在地图上看学到哪，读讲义时动手试，做题找出不会的，到时间再复习。阅读器在 Linux 和安卓上试过，还没有正式发布。作者用 MDX 写课程，打成一个 `.lectio` 文件分享。

## 运行阅读器

在仓库根进入锁定工具的 Nix 环境，第一次要联网。

~~~sh
nix develop
cd apps/reader
nsh run App.tsx
~~~

自带一门很短的示例课。拖进或导入 `.lectio` 文件可以添加别的课。

## 写课程

按[作者工具说明](packages/compiler/publish/README.md)新建项目，写法见[写讲义 Skill](skills/lesson/SKILL.md)，可以直接交给模型读。仓库里的[样例](examples/lessons)可以照着改。

## 开发

先读[交接](docs/HANDOFF.md)、[协作约定](AGENTS.md)和[文档索引](docs/README.md)。改了什么要跑什么检查，见[验收记录](docs/VERIFICATION.md#怎样检查)。

## 许可

Lectio 和自带的示例课用 [Apache-2.0](LICENSE)。用 Lectio 写的课程归作者，许可由作者自己定。用到的其他项目见应用里的“开源许可”。

## 友情链接

[LINUX DO](https://linux.do/)
