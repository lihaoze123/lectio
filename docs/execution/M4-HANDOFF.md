# Lectio 工程交接

2026-12-27，Linux x86_64，NSH 0.11.0。仓库在 `/home/chumeng/src/lectio`。

**本对话在本地提交、交接后停止。** 用户已取消原定五轮全产品盲审及合计 116 轮门槛，另开对话进行设计对齐。M2–M4 工程实现及 R1–R7 功能复验已完成。设计与最终 MVP 均未签收。若旧 Goal、旧进度条目仍写着自动继续或发起五轮，以[最新范围](M4-GOAL.md)为准。

## 从哪个版本继续

| 对象 | 标识 |
| --- | --- |
| 工程提交 | jj 变更 `tlzowszz`，父变更 `pzvoookw`。交接时的提交号是 `fce1c876593b0f2a740113ef7d6ca7717c4478f6`，父提交 `3fa0c986`。2026-12-28 统一提交说明的格式后提交号变了，代码没有变，请按变更号查找 |
| 本文与停点记录 | jj 变更 `zzrykptuxyklqnyxtprynsqtqprktowp`。用 `jj log -r zzrykptu --no-graph -T commit_id` 读取本地提交号 |
| 已测阅读器 | `batch30-return`，构建快照 `4f8ca53c5c3d082e1906dca0477a93a067d7bc97`。对应 Linux 归档的 SHA-256 为 `53b93a2228cafcbd1907833b33508af9a7894391bf524cb98e0ac36a199a1a0d` |
| 已测作者工具 | `review-35`，CLI 0.1.0。交付副本重新解压，校验清单、初始化、测试、构建和两册重建通过 |

正式包打出后调整了历史原型、测试和文档。重建的 `App.tsx` 发布字节码与包内完全一致。工程提交包含此前同项目未提交的原型、设计系统、正式代码、样书源工程和验证工具。未推送。构建物、隔离学习数据和评审原件在仓库外。

## 本机路径

以下命令先设置同一个工作区，便于直接查看交付件及底层证据。若迁移电脑，按实际位置替换，勿把测试指向日常学习目录。

~~~bash
cd /home/chumeng/src/lectio
export SESSION_ROOT=/home/chumeng/Documents/Codex/2026-12-26/nsh-dev-brilliant-org-duolingo-https
export DROP="$SESSION_ROOT/outputs/Lectio-M4"
export PROOF="$SESSION_ROOT/work/m4"
jj status
jj log -r 'ancestors(@, 4)'
~~~

- `$DROP/README.md` 是离线交付索引。含解压件、两个 Linux 归档、两册教材及源码、`Lectio.mp4` 和 `evidence/`。在该目录运行 `sha256sum --check --quiet SHA256SUMS` 核对全部交付文件。
- `$PROOF` 保存早期失败记录、原生截图、运行环境、输入清单及原始评审。`current-requirements.md` 记录最新停点。`baseline-jj-status.txt`、`baseline-jj.diff` 记录原始 118 项改动。不要将本机工作区当作运行依赖。

## 试读、创作与重启

基准环境为 Ubuntu 24.04 amd64 图形桌面，需标准 FHS 加载器、glibc 2.39、GTK 4.14 和中文字体。阅读器无须账号、联网或开发环境。NixOS 的选择及兼容边界见[启动说明](../linux/RUN.md)。

~~~bash
cd "$DROP"
export LECTIO_HOME="$(mktemp -d)"
echo "$LECTIO_HOME"
./Lectio/Lectio
~~~

从空教材库选择 `books/虚拟内存.lectio`，核对后添加。第三节切换 FIFO 三框、四框，打开术语与来源，从学习地图按“缺页”定位，再从概念进入讲义并返回。做一次明确计分的随文题，启动日常练习，暂停、关窗。在**同一终端**重跑 `./Lectio/Lectio` 核对草稿和位置。另导入 `books/two-dice.lectio` 检查跨书隔离。`Lectio/Books/` 下的副本只作为可选来源，也走导入流程。

作者工具与阅读器分开交付。[创作指南](../author/README.md)、[创作 Skill](../../skills/authoring/SKILL.md)和[预览说明](../author/PREVIEW.md)也随作者包提供。下例在新目录生成可编辑工程，分享生成的单个文件即可。

~~~bash
bookdir="$(mktemp -d)"
cli="$DROP/Author/lectio"
"$cli" init "$bookdir/course"
"$cli" check "$bookdir/course"
"$cli" test "$bookdir/course"
"$cli" build "$bookdir/course" -o "$bookdir/course.lectio"
"$cli" inspect "$bookdir/course.lectio"
"$cli" dev "$bookdir/course" --reader "$DROP/Lectio/Lectio" --device phone --theme dark
~~~

编辑 `lectures/queue.mdx`，保存后在预览中检查当前位置、诊断和改正后恢复。预览数据独立。正式阅读器的默认数据路径见[开放记录](../protocol/VAULT.md)。退出后同时备份 `Library` 和 `Vault`。测试截断、迁移或缓存重建时仅操作副本。

## 源码与复测

| 需要改动 | 从哪里读起 |
| --- | --- |
| 教材工程、诊断和生成 | `crates/cli`、`crates/protocol`、[发行协议](../protocol/PACKAGE.md)、[教学契约](../protocol/TEACHING.md)和 `examples/courses/virtual-memory` |
| 默认程序与原生边界 | `apps/reader/App.tsx`、`src/desktop/desktop.tsx`、`src/desktop/preview.tsx` 和 `ext/reader-native/src/desktop`。后面三个路径均相对 `apps/reader` |
| 读、图、练和交互 | `apps/reader/src/learning` 的 `reading.tsx`、`path.tsx`、`drill.tsx`、`composition.tsx`、`bindings.ts`、`behavior.ts`。运行时从正式包读取数据。`Learning.tsx`、`M1.tsx` 和 `Prototype.tsx` 是独立的历史入口 |

~~~bash
cd /home/chumeng/src/lectio
nix develop
nsh --version
export LECTIO_HOME="$(mktemp -d)" XDG_DATA_HOME="$(mktemp -d)"
npm ci --prefix packages/compiler --ignore-scripts
bash scripts/check-m1.sh
bash scripts/check-learning.sh
python3 scripts/test-design-tokens.py
python3 scripts/verification/trace-bindings.py "$LECTIO_HOME/replay"
bash scripts/learning-linux.sh
(cd apps/reader && nsh build App.tsx --release --out "$LECTIO_HOME/build")
(cd apps/reader && nsh run App.tsx)
~~~

首次准备 Nix、Cargo 和 npm 缓存可能需要联网。`check-m1.sh` 包含工作区和独立 Rust 扩展、编译器、NSH 完整测试和两份旧入口的资源边界。不要编辑 `.nsh`。在本机复跑图形原型走查，可在 Nix 环境下用 `python3 "$PROOF/xv-test.py" bash scripts/m1-linux.sh`，再对 `scripts/prototype-linux.sh` 做同样操作。该辅助脚本只负责隔离 X11 和屏蔽外部 Wayland 会话。

重新打包阅读器及在无网络用户态运行，按[Linux 复测说明](../linux/README.md)准备独立运行根目录，依次使用 `scripts/linux/package-reader.sh` 和 `scripts/linux/smoke-reader.sh`。离线复验现有归档可直接用以下命令。要求本机保留 Ubuntu 基准及 bwrap、xdotool 和 ImageMagick。作者工具另用 `scripts/author/package.sh` 打到不存在的新目录。

~~~bash
source "$PROOF/linux/test-env.sh"
lab="$(mktemp -d)"
scripts/linux/smoke-reader.sh "$PROOF/linux/ubuntu-langs" "$DROP/Lectio-linux-x86_64.tar.gz" "$lab/smoke"
~~~

## 证据怎么查

[验收矩阵](M4-VERIFICATION.md)汇总通过条件、失败与复测。[进度](M4-PROGRESS.md)和[决策](M4-DECISIONS.md)保留实施过程。下表路径相对 `$DROP/evidence`。部分脚本保留原始工作路径，不能脱离 `$PROOF` 直接重放。

| 内容 | 证据 |
| --- | --- |
| M2 外部导入、讲义和回顾 | `r7-proof/r7ship`、`r23-proof/r23ship` 和 `r23-proof/r23shipp`。两书、重复、损坏、权限字段拒绝、回顾前后像素和偏移一致 |
| M3 交互与计分 | `linked`、`r56-proof/FINAL.md`、`ux/shipexam`、`ux/shipcrash`。三、四框末步分别 9、10 次缺页。考试交卷前 0 条、确认后 7 条。中断恢复不代交 |
| M4 首册与大书 | `check.json`、`test.json`、`r4-proof/r4ship2`。四讲、14 概念、42 题、116 条作者断言。压力包 64 节和 384 个概念，含同名检索、切视图、重启和跨宽恢复 |
| 独立作者与原生预览 | `author.md`、`screens/preview`、`preview.log`。独立 Agent 仅凭公开材料及发行工具完成《两枚骰子，三个分母》1.0.2，两讲、四概念、11 题、14 条断言。两册重建均逐字节相同 |
| 工程、图像与录屏 | `regression/`、`screens/matrix/`、`recording.json` 和 `ux/shipwalk`。Rust 132 加 58 项、编译器 18 项、NSH 220 项通过。8 个窗口尺寸共 256 张矩阵图。39 步无声录像含两段进程重启前后捕获 |
| 审查 | [原 20 组](M4-REVIEWS.md)共 108 轮，[P01–P17](M3-PRIMITIVES.md)共 69 轮。解压 `reviews/lectio-review-audit.zip` 打开 `INDEX.md` 可逐轮查身份、版本、任务、原文和处置。原件在 `$PROOF/reviews/<轮次>/`，另有 `new_author1` |

无未处置 P0/P1。177 个身份和 140 对组内相邻记录的结构核对通过。17 轮早期材料没有单列 `runtime.id`，按版本及输入清单定位。详见 `reviews/SELF-CHECK.md`。结构核对本身不能证明评审质量、盲态或每项判断的正确性。可在 `$PROOF/audit-tools` 运行 `python3 -B audit.py --verify --strict` 复核封存包。

## 已知问题与验证边界

- C02 第九轮 P2。窄窗定位末节时会露出上一节的同名子标题，章节归属不够清楚。续读目标正确。P3。Esc 从关联概念返回父节点，面板内部的滚动位置回到顶部。对照 `screens/limitations` 中四张实拍和原始报告。其余保留项按各轮处置查阅。
- Ubuntu 用户态与宿主共用内核，Xvfb、Cairo 和模拟输入覆盖桌面与窄窗。手机真机、系统软键盘、真实读屏、Wayland、不同 GPU 和物理断电未经完整验证。10,001 项长期样本使用合成事件，尚无真人长期学习结论。
- 只接受受限的声明式内容和通过校验的能力，外部脚本、原生代码与任意 MDX 不执行。未知能力按协议拒绝或静态降级。BYOK、WebDAV、MCP、远程仓库、跨包图谱和移动发行均留待以后。压缩包仅本地交付，未签名，未对外发布。

## 下个对话的起点

等用户开启新对话后再做 UI/UX 对齐。先读 `AGENTS.md`、`DESIGN.md`、`skills/frontend-design/SKILL.md`、NSH 两份技能和[Playground 说明](../design/PLAYGROUND.md)。在 `nix develop` 的 `apps/reader` 下以 `nsh run Playground.tsx` 启动独立预览。入口为 `Playground.tsx` 与 `src/playground/shell.tsx`。

先就整体艺术方向和视觉语言提供实质不同、可运行且可交互的候选。经独立设计盲审后交用户亲自试用、选择和反馈，再逐页逐组件推进。重点复看图文排版、组件质感、移动端的寻址与返回。未经用户确认不定稿、不改正式阅读器来接入候选。确认后分步集成并重做受影响回归，最终验收方式另定。
