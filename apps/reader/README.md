# Lectio 原生阅读器

在仓库根运行 nix develop，进入 apps/reader 后运行 nsh run。Linux 桌面使用 NSH 0.11.0，内置快照，无需启动服务器或安装 npm 依赖即可运行已有样稿。

| 入口 | 行为 |
| --- | --- |
| App.tsx | 默认启动。自测提交前明确提示本机计分。选择后可改选，提交成功才显示结果、解析与重试 |
| M1.tsx | 用 nsh run M1.tsx 打开相同讲义。题目只读，不读取或写入答题文件 |

两者共用 src/chapter.tsx。推演游标使用 NSH Storage，和答题记录分开。改动样稿时按 [M1 复现步骤](../../docs/experiments/M1.md#复现)重新生成固定数据。

## 阅读与导航

默认显示顶栏和居中讲义。左上角打开节内目录，右侧 Aa 切换字号和浅深外观，右上角可直接跳到自测。宽窗可同时显示两侧面板，窄窗改用抽屉。Esc 关闭当前面板或对比视图。字号和外观只在当前会话生效。详见[当前样张](../../docs/design/REFERENCE.md#阅读器重构样张)。

## 数据和边界

ext/reader-native 是独立 Rust 工作区。它通过 Practice 接口给固定单选题评分，逐次追加到 NSH 数据目录的 prototype/attempts.jsonl。Linux 通常是 `$XDG_DATA_HOME/dev.lectio.reader/prototype/attempts.jsonl`，未设置时数据根目录通常为 `~/.local/share`。

每一行保留本地标识、时间、包和版本、题目与选项快照、知识点、零起始选项下标、尝试次数和 0 或 1 分。重新打开显示同一题目快照最近一次提交。旧窗口重复提交和不完整的末行会阻止追加。记录没有跨设备身份，仅用于单机原型，不作为正式 Vault 格式。原型未实现书架、段落续读或掌握度推断。

## 验证

首次在仓库根运行 npm ci --prefix packages/compiler --ignore-scripts。然后在 Nix 环境运行以下脚本。

~~~sh
scripts/check-m1.sh
scripts/m1-linux.sh
scripts/prototype-linux.sh
~~~

后两项需要 Linux 图形会话。最后一项使用独立临时数据目录，两次启动默认应用，检查答错、复盘、重试、重启和实际落盘的两条记录。
