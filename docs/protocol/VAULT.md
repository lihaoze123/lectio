# 个人学习数据协议 · 设计草案

[当前原型](../../apps/reader/README.md)只实现本地单选记录，不具备完整 Vault、迁移或同步能力。下文是目标设计。

**事实来源为开放文件。** Library 存发行物，Vault 存个人数据。私有知识包可能无法从网络再次获取，须单独备份。复制 Vault 不会复制教材或模型密钥。

~~~text
Library/
  virtual-memory.lectio
Vault/
  vault.json
  library.json
  packages/<package-key>/
    reading.json
    evidence/<device-id>/<year-month>.jsonl
    notes/<note-id>.md
    bookmarks.json
    state/<instance-id>.json
  .cache/
~~~

目录为建议布局。路径键由宿主安全编码，不能把外部包 ID 拼入任意路径。library.json 记录包身份、版本与可选来源。reading.json 保存讲义和稳定锚点，滚动比例只作后备。组件状态按包与实例隔离，只有宿主能访问文件系统。个人覆盖层将来可通过锚点叠加内容，保持教材只读。

## 证据的生命周期

宿主为正式提交生成事件身份并记录时间、包与题目版本、题干和交互初始状态快照、实际作答、提示使用、尝试次数、各目标分数。生成题另存版本、参数和种子。示意事件如下，实际 JSONL 每行一个完整对象。

~~~json
{
  "id": "device-a-000042",
  "at": "2026-12-26T08:30:00Z",
  "package": "lectio.virtual-memory",
  "version": "0.1.0",
  "question": "offset-bits",
  "revision": "1",
  "generator": {"id":"offset","version":"1","seed":42,"params":{"pageKiB":8}},
  "snapshot": {"prompt":"按字节编址，8 KiB 页需要几位页内偏移？","answer":13},
  "response": 13,
  "hints": 0,
  "attempt": 1,
  "scores": [{"target":"address.offset","earned":1,"max":1}]
}
~~~

写入成功再更新派生视图。重放同一事件不重复计分。出现相同 ID 不同内容时保留冲突，不静默覆盖。遇到截断尾行报告位置并保留原文件。阅读、探索和默认助教练习不写正式证据。掌握度、搜索索引和图谱布局均可被丢弃并重建。个人数据不打入教材。

## 所有权与迁移

应用不提供知识包迁移 DSL、自动拆合概念、重评历史或版本回退系统。学习者可把文件带到 PC，自选工具或自带模型的 Agent 在副本上迁移。建议保留原始证据，比较迁移前后引用、记录数和冲突，再由用户决定是否采用。学习记录可能包含个人信息，导出与分享需区分教材和个人目录。

## 同步方向 · MVP 后

本地先写，可选 WebDAV 或自行同步。证据按事件 ID 并集去重，书签采用删除标记。阅读位置默认最近一次，笔记及难以合并的状态保留冲突副本。缓存、设备凭据与密钥不同步。私有包按需单独传输。不同设备间时钟冲突、删除标记回收与断点恢复留待同步原型验证。
