# 学习原型的本地恢复

Linux 上的 `Learning.tsx` 独立保存阅读位置、偏好、足迹、练习草稿和原始作答。默认目录为 NSH 应用数据目录下的 `learning-prototype/`。旧入口的 `prototype/attempts.jsonl` 保持独立。

## 用空目录走查

在仓库根执行以下命令。首次运行会打印一个仅供本次验证使用的目录，关闭应用后在同一终端再次执行最后一行即可继续。

~~~sh
nix develop
export LECTIO_LEARNING_DIR="$(mktemp -d)"
printf '%s\n' "$LECTIO_LEARNING_DIR"
cd apps/reader
nsh run Learning.tsx
~~~

进入日常练习，选择答案后关闭。重新打开时应保留选择，尚无得分事件。检查答案后再次重启，应恢复同一反馈，原始事件只出现一次。再用自由练习试答，正式记录行数应保持不变。

只在隔离副本里模拟损坏。关闭应用，再复制整个学习目录。在副本的 `evidence.jsonl` 末尾追加半行 JSON，用副本的绝对路径设置 `LECTIO_LEARNING_DIR` 后启动。程序应提示读取错误并保留原文件。切回原目录后仍能恢复。无需联网或模型密钥。

## 备份时保留什么

关闭应用再复制目录。原型不写掌握度缓存，宿主从有效事件重算。两个文件中可能包含个人作答和教材快照，请勿随知识包发布。

| 文件 | 含义 |
| --- | --- |
| `state.json` | `format` 为存储格式 1，`revision` 为本机修订号，`state` 为按教材组织的学习现场，`evidence_ids` 按提交顺序列出正式记录的 ID |
| `evidence.jsonl` | 每行一个完整事件，含原题实例和作答。首次提交前可不存在 |
| `conflict-*.json` | 既有 ID 收到不同内容时另存的冲突提案，不参与计算 |

正式提交时先在 `state.json` 的 `pending` 中连同新现场写入本次事件，再更新 `evidence.jsonl`，最后清空 `pending`。每次分别在同目录写临时文件、同步数据、原子改名、同步目录。发生中断时，下次读取会核对事件顺序与待处理内容，补齐尚未写入的批次。已落盘的同一事件不会重复记分。空白、截断、违规的事件行或缺失的已提交记录会触发错误。不要手工清空 `pending`。

[原生桥](../../apps/reader/ext/reader-native/src/learning.rs)只接收 JSON，不接收教材指定的路径。`Learning.learningLoad()` 返回含 `state` 和 `evidence` 的 JSON 字符串。首次使用时分别为 `null` 和空数组。首次保存前须读取成功。`Learning.learningSave(state, evidence)` 接收现场对象和新增事件数组各自的 JSON 字符串，无新增作答时传 `"[]"`。成功返回空字符串，失败抛出异常。重试须沿用相同的事件对象和 ID。学习宿主校验题意、模式、答案与数据版本，存储层校验文件结构、修订与提交一致性。

## 验证和边界

~~~sh
nix develop -c bash -c 'cd apps/reader/ext/reader-native && cargo test --locked learning::tests'
~~~

[原生测试](../../apps/reader/ext/reader-native/src/learning/tests.rs)用三个独立进程复现选择、提交、恢复，并在空目录仅复制上述两份正式文件验证恢复。另覆盖两种中断位置、重放、损坏和缺失、同 ID 冲突、竞争写入、失效修订与符号链接。界面路径见[八步走查](LEARNING.md)。

这是供小型教材验证的 Linux 本地实现。每个 JS 线程使用一个独立学习入口，文件锁与修订号防止不同进程相互覆盖。同步调用会校验全量历史，新增事件时原子替换整个 JSONL 文件。长时间积累大量记录或跨设备同步之前仍需验证性能和冲突处理。原型不支持多设备合并、回滚或迁移，正式设计见 [Vault 草案](../protocol/VAULT.md)。
