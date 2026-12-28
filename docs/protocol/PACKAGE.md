# Lectio 0.1 离线知识包

本页是正式工具现在用的格式。zip 式的新格式只有[试验版](../architecture/ARCHITECTURE.md#分发试验版)，两者不能互读。

一个 `.lectio` 文件就是一部教材。它是 UTF-8 JSON，顶层含 `format`、`manifest`、`book`、`assets` 四项。资源直接嵌入，读者可以只复制这个文件，不需要源工程、网络或额外依赖。个人位置、练习现场和证据归[学习者的 Vault](VAULT.md)。

Schema 用于编辑器提示和初筛。零宽空格可以满足正则的非空白要求，却不能独立组成可见的标题、选项、链接或替代讲解。每个概念的别名在去除首尾空白后不得重复。发布前须用 `lectio inspect --package` 或共享加载器做完整检查。

## 试读最小包

[最小样本](../../crates/protocol/tests/fixtures/intro.json)是完整的发行格式，有一篇讲义、一个概念和一条学习路径。没有题库或测评也能分享。可在仓库根目录运行以下命令。构建作者工具需要项目环境，使用已构建的 `lectio` 时可直接从复制样本这一步开始。

~~~sh
nix develop
cargo build --locked -p lectio
export PATH="$PWD/target/debug:$PATH"
example="$(mktemp -d)"
cp crates/protocol/tests/fixtures/intro.json "$example/intro.lectio"
lectio inspect --package "$example/intro.lectio" --json
~~~

自己写教材时，运行 `lectio init "$example/my-book" --minimal` 创建作者工程，编辑讲义和教材说明，再用 `lectio check "$example/my-book"` 和 `lectio build "$example/my-book" -o "$example/book.lectio"` 生成包。讲义中的 Markdown 和静态标签在创作侧编译。发行物只携带下述数据。

## 第三方工具的离线校验

自动发布时用 `lectio inspect --package 文件 --json`。文件名和扩展名任意，始终校验完整包，单独的清单必须失败。省略 `--package` 时，`inspect` 对 `.json` 内容区分清单和整包，其他文件按整包处理。`check` 的输入是作者工程。

- 退出码 **0** 代表校验通过，仍可能有发布提示。整包成功时核对 `ok: true` 和 `validatedAs: "package"`，读取 `manifest`、`sha256` 和 `reviewWarnings`。单独的清单成功时标记 `validatedAs: "manifest"`，无整包摘要。
- 退出码 **1** 代表校验失败。JSON 报告含 `ok: false` 和 `diagnostics`。完整包解析器遇到首个错误即停止，读取首条诊断的 `code`、`message`、`file`，以及可用时的 `path` 或 `line`、`column`。退出码 **2** 代表用法错误。
- `sha256` 是原始文件字节的 SHA-256 小写十六进制摘要，空白变化也会影响摘要。发行者应在本地保存每次发布的包 ID、版本和摘要。若相同 ID 和版本对应不同摘要，先核对差异，内容变更应更新版本。单文件校验无法查询发布历史，也不能验证作者身份。

复制本页、[Schema](../../schemas/package.schema.json)、[样本目录](../../crates/protocol/tests/fixtures/) 和适用于目标平台的 `lectio` 即可离线比对，无需编译 Rust 库。下面从仓库根运行，若已复制请将 `samples` 改为样本目录。最后两条命令应各自返回 1。

~~~sh
samples=crates/protocol/tests/fixtures
lectio inspect --package "$samples/intro.json" --json
lectio inspect --package "$samples/complete.json" --json
lectio inspect --package "$samples/invalid-target.json" --json
lectio inspect --package "$samples/invalid-formula.json" --json
~~~

| 样本 | 预期结果 |
| --- | --- |
| [intro.json](../../crates/protocol/tests/fixtures/intro.json) | 通过，无复核提示 |
| [complete.json](../../crates/protocol/tests/fixtures/complete.json) | 通过，含两篇讲义、全部十种块、内嵌 PNG 与独立练习。题目 `victim` 与替代讲解同段，提示复核一次 |
| [invalid-target.json](../../crates/protocol/tests/fixtures/invalid-target.json) | `PACKAGE_SEMANTIC`，`book.questions[0].targets[0]` 指向不存在的目标 |
| [invalid-formula.json](../../crates/protocol/tests/fixtures/invalid-formula.json) | `PACKAGE_SEMANTIC`，`book.lectures[0].sections[0].blocks[0].tex` 使用不支持的命令 |

[机器可读用例](../../crates/protocol/tests/fixtures/cases.json)中的 `packages` 列出整包结果。要验证单块语法，从 `base` 文件读入 JSON，每次用 `blocks` 中一项的 `value` 替换 `replace` 所指的整个块（JSON Pointer），序列化为 UTF-8 后做整包校验，结果应等于该项的 `ok`。此用例表本身无需当作教材导入。

## 兼容与身份

[分发 Schema](../../schemas/package.schema.json) 描述完整字段、可选性、取值和局部长度。每层对象拒绝额外字段，数组顺序保留。缺失必填字段、重复 JSON 键、未知块或不支持的协议版本会使整个包加载失败。阅读器不得尝试执行原文来恢复含义。

| 位置 | 规则 |
| --- | --- |
| `format` | 固定为 `"lectio"` |
| `manifest` | `protocol` 固定为 `"0.1"`，`id`、`title`、`version` 与 `book` 逐字一致。可选的 `repository`、`sourceRevision`、`homepage`、`license` 是追溯用的文字，允许空串或空值，加载器不会访问它们 |
| `book` | 还需 `author`、`subtitle`、`lectures`、`concepts`、`path`、`questions` 和 `plans`。后两项无内容时填 `[]`。`citations` 可省略 |
| `assets` | 无图片时填 `[]`。单项只含 `id`、`mime`、`data`，不含文件名、路径或下载地址 |

包 ID 最长 128 个 ASCII 字符，首字符为字母或数字，后续可用字母、数字、点、下划线或短横线。局部 ID 符合 `^[a-z][a-z0-9.-]{0,79}$`。二者均区分大小写，拒绝 `constructor`、`prototype` 和 Schema 列明的 JavaScript 对象原型键。不要把任何 ID 当成路径、可执行表达式或分隔后可索引的对象路径。

身份由包 ID、实体类型和稳定局部 ID 组成。书内各类实体分别去重，概念和目标共享同一命名空间。段落锚点和轨迹实例各自在所属讲义内唯一，跨讲义可以同名。目录顺序、标题或文件名不能代替身份。内容变更要更新发行版本，已导入的旧版及学习记录不自动迁移、回退或重评。

## 讲义、概念与路径

一册至少一篇讲义、一个概念。每篇有目录标题 `title`、主标题 `headline` 和至少一个段落。每段有 `anchor`、`title`、`teaches`、`references` 和至少一个 `blocks` 条目。

- 每个概念至少在一段的 `teaches` 中出现。`references` 只写本段提及的概念，须有真实的段内链接。两组分别去重且不重叠。指向本段所讲概念的链接无需再次声明。
- 概念有 `title` 和 `definition`，可补充别名 `aliases` 与细分目标 ID `objectives`。`requires` 指向建议先学的概念，`partOf` 指向所属概念。两类关系分别无环。横向的 `related` 可以相互指向。关系不得重复、自指或悬空。
- 路径节点只写 `{"concept":"fifo"}` 或 `{"plan":"review"}`。每个概念恰好出现一次，每个计划至多出现一次。创作时可省略路径，编译端按先修关系和首次讲解顺序生成。发行物须带完整路径。顺序是建议，读者可以跳读。

## 内容块

`kind` 决定其余可用字段。除 `text.markdown` 与 `math.tex` 外，所有展示文字均按纯文本处理。代码块也只显示文本。客户端不得把纯文本拼进 Markdown、HTML、公式或脚本后再次解释。

| kind | 字段与语义 |
| --- | --- |
| `text` | `markdown` 是单个段落。支持文字、加粗、行内代码、`$行内公式$` 和下方四类内链。禁止 HTML、图片语法、外部链接与嵌套富文本 |
| `code` | `language` 限 1 至 32 个 ASCII 字母、数字或 `_+.#-`，无语言时用 `text`。`source` 允许换行和制表符 |
| `math` | `tex` 仅含公式体，省略外层美元符号 |
| `image` | `asset` 引用包内图片，`alt` 提供不看图也能理解的要点 |
| `cite` | `citation` 引用 `book.citations` 中的一项。该项须有 `id` 和 `title`，可写 `locator` 和 `url`。网址限无账户信息的 `http://` 或 `https://`，只作文字展示 |
| `reflect` | `prompt`、`answer` 和 1 至 16 条 `criteria` 支持回忆和自查，不产生正式判定 |
| `activity` | `question` 引用同一讲义、同一段的题目。`record` 为 `false` 时是预测，为 `true` 时须事先明确说明计分范围和提交动作 |
| `trace` | FIFO 实例。`id` 定位轨迹，`sequence` 为 2 至 40 个页号，每项是 0 至 99 的整数。`frames` 为 3 或 4，`alt` 保留静态讲解 |
| `steps` | `trace` 必须指向本讲义的实例。`steps` 含 1 至 40 项，每项的 `at` 从 1 起算并指向该步结束时的状态，`caption` 描述变化 |
| `fallback` | `capability` 说明缺少的能力，`alt` 提供可读替代。未知扩展需在编译端明确降为此块，只交付两段文字，不携带代码、答案或分数 |

正文允许前向引用。`[命中](#hit)` 查看本段关联概念，`[第 4 步](#seek:demo:4)` 定位本讲义的轨迹，`[四个页框](#frames:demo:4)` 改变容量，`[资料](#cite:source)` 查看来源。步骤用无前导零的十进制正整数。容量只能是 3 或 4。链接文字只能是非空纯文本。所有目标在加载前核对，阅读和轨迹操作本身不写掌握度证据。

`#seek:demo:4` 沿用读者当前视图，只改步骤。要在同一次操作中设置步骤及视图，可加第四段。例 `#seek:demo:4:3` 表示第 4 步、三个页框，`#seek:demo:4:4` 表示四个页框，`#seek:demo:4:both` 同步显示两种容量。步骤从 1 开始，不允许追加其他段。返回原段时保留新的推演状态。

### 显式联动与 FIFO 出题

每条轨迹默认独立。同一篇讲义的两条 `trace` 可以共用访问步 `step`、页框数 `frames` 或两者。发行格式在其中一条的 `bind` 声明一次。下面的块与已有轨迹 `a` 同步两项。

~~~json
{
  "kind": "trace", "id": "b", "sequence": [2,1,3,4,1,2,5,1], "frames": 3,
  "bind": {
    "step": { "trace": "a", "field": "step" },
    "frames": { "trace": "a", "field": "frames" }
  },
  "alt": "先读 2 后读 1。四个页框时，第 6 步结束的队首仍是第 2 页。"
}
~~~

- `bind` 必须至少有一个字段。目标只能是本讲义的轨迹 ID，允许前向引用。每个字段只能绑定同类型、同范围的公开值。步数为 0 至各自序列长度，绑定时序列必须等长。页框数为 3 或 4，绑定时初值必须相同。加载时逐字段检查自引和依赖环。两个字段各有独立的依赖图。
- 宿主解析到引用链末端，每组只维护一个可写值。无论从哪一端切换、用正文定位、展开推演或重置步数，另一端都同步相应字段。各组自行计算队列和缺页次数，是否显示对比只影响本图。取消拖动恢复预览前的步数。未绑定的字段、同内容的其他实例和不同讲义保持独立。
- 内嵌的分项题可声明 `"capture":{"kind":"fifo-victim-v1","trace":"a","at":6}`。只允许 `scope: "inline"`、提交判定和一个十进制 `number`。发行包的 `answer` 固定为字符串 `"0"`，`base` 为 10 或省略，`tolerance` 为字符串 `"0"` 或省略。不得同时使用 `generator`。在第 `at` 步结束时，三框和四框必须都已满且下一次访问都缺页，确保答案始终是一个页号。若轨迹长 N，`at` 在 1 至 N−1 之间。
- 等读者明确开始，宿主按该轨迹的当前页框数和指定步骤固定条件。交互模式先定位到该步。静态讲解模式直接用相应步骤的队列，自带完整作答条件。题目快照附 `captured`，例如 `{"frames":3,"queue":[4,1,2],"next":5}`。第一项是队首，实例把 `answer` 改为 `"4"`。该快照只进入学习现场和作答证据，发行包拒收。答题、原题重做和回放均使用快照。实验变化后可另外开始新条件的题目，历史判定不变。
- 宿主复核时可调用共享库的 `fifo_capture(book, question, frames)`，根据已验证的教材和当前快照的容量复算完整题目。复核不能引用正在操作的实验，也不能直接采信已存答案。绑定只接受上述字段，禁止表达式、脚本、任意对象路径和跨讲义寻址。

### 单段 Markdown 与转义

`markdown` 是一行，按 GFM 解析，开启美元符号公式，禁用单波浪线删除。解析结果必须恰好是一个段落，只允许纯文本、加粗、行内代码、行内公式和教材内链。加粗与链接内部只接受纯文本。识别为标题、列表、引用、缩进代码、HTML、自动网址、斜体或删除线都会失败。段落、加粗和链接文字在字符引用解码后仍须有可见内容。行内代码按字面显示。

下表写的是 JSON 字符串字面量。反斜杠先经过 JSON 解码，再由对应的语法处理。

| `markdown` 取值 | 结果 |
| --- | --- |
| `"\\# 普通文字里的 \\*星号\\*。"` | 通过，显示字面的井号和星号 |
| `"# 标题"`、`"    缩进代码"`、`"第一行\n第二行"` | 拒绝，均违反单行段落约束 |
| `"[FIFO](#fifo)"` | 本段已声明该概念时通过 |
| `"[**FIFO**](#fifo)"`、`"[&#8203;](#fifo)"` | 拒绝，前者嵌套加粗，后者解码后只有零宽空格 |
| `"根号 $\\sqrt{4}$ 等于 2。"` | 通过 |
| `"公式 $ x $"`、`"公式 $x$2"`、`"公式 \\(x\\)"` | 拒绝，公式紧贴两侧美元符号，右侧数字前留空格，禁止 `\(` 与 `\[` 分隔符 |

### 公式命令表

行内与 `math.tex` 共用[完整命令表](../../crates/protocol/tests/fixtures/tex-commands.txt)。文件按 ASCII 空白分隔，命令名区分大小写，不含开头的反斜杠。解析时从反斜杠后连续读取 ASCII 字母，禁止自定义宏、环境、文件、外链、HTML 和 `^^` 转义。块公式只写公式体，例如 `{"kind":"math","tex":"\\frac{1}{5} = 20\\%"}`。

~~~text
frac dfrac tfrac sqrt binom overline underline hat bar vec dot ddot tilde widehat
text mathrm mathbf mathit mathsf mathtt mathbb mathcal operatorname left right big Big
cdot cdots ldots dots vdots ddots times div pm mp ast circ bullet star oplus otimes
sum prod coprod int iint oint lim log ln lg exp gcd max min sup inf sin cos tan cot sec csc
alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi
varpi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega
in notin ni subset subseteq supset supseteq cup cap emptyset forall exists neg land lor wedge vee
le ge leq geq ne neq approx equiv sim simeq propto ll gg perp parallel mid vert lvert rvert Vert
lfloor rfloor lceil rceil langle rangle to mapsto gets rightarrow leftarrow leftrightarrow
Rightarrow Leftarrow Leftrightarrow implies iff infty partial nabla quad qquad space
~~~

反斜杠也可跟一个 ASCII 空格或下列任一字符表示单字符转义。每个转义计作一条命令。

~~~text
, ; : ! | { } % _ # &
~~~

裸 `$`、`%`、`#`、`&` 在公式体中均被拒绝。花括号须配对。仅有空白、分组或间距命令的公式会被拒绝。校验只覆盖语言子集与复杂度，公式排版及数学含义仍需预览核对。

## 题目与计划

- 题目通过 `lecture` 和 `anchor` 定位来源。`targets` 有 1 至 16 个不重复的概念或目标 ID，所属概念都要在该段讲解或提及。`scope: "inline"` 必须绑定一处原位活动，`"standalone"` 也可绑定。每题在正文最多安排一处活动。具备独立上下文的题才适合声明为 `standalone`。
- 计划的 `questions` 有 1 至 256 个不重复的独立题 ID。`mode` 省略时为 `practice`，`exam` 禁止中途替换题目。计划 ID 保留 `retry`、`mistakes` 和 `topic-` 前缀供宿主使用。
- 仅考试计划可声明 `"reserve":true`。题目仍为 `standalone`，不可同时用于随文、练习计划或巩固替换。宿主不将这些题抽入日常、自选、章节、专项及其他题目的同类重练。交卷后允许本人查看原题、重做错题和生成变体。省略该字段时允许共享。该约束只防止无意提前见题，离线包内有答案。
- 可选 `review` 只用于至少三题的练习。首题 `missed` 答错时，末位可换成 `variant`。替代题须为未占用题位的独立题，考察目标与首题逐项一致。记录、恢复与证据去重由宿主负责。

### 单选与分项作答

每题都要有 `id`、`lecture`、`anchor`、`scope`、`targets`、`prompt`、`hint` 和 `explanation`。另外从下面两种格式中选一种。

- **单选题**用 `options`、`correct`、`feedback`。2 至 16 个互异选项与反馈逐一对应。`correct` 是从 0 开始的正确下标。多个目标只表示考察范围，整体判定不能复制给每个目标。
- **分项题**用 `parts` 数组，含 1 至 8 项。每项必填 `kind`、`label`（操作说明，最多 512 字）、`target`（一个目标 ID）、`reason`（判定后的反馈，最多 8192 字）。分项目标可重复，去重后必须恰好覆盖 `targets`，顺序不限。评分只依据该目标对应的分项，自评须另标来源。

仅分项题可设 `timing`。省略或 `submit` 表示提交时判定。`checkpoint` 至少两项，每步提交后锁定这一步。`immediate` 只允许一项 `select` 且 `min`、`max` 都为 1，选中即提交。考试只接受提交时判定，不能引用自评题。

下标均从 **0** 开始。`options` 为 2 至 16 个互异的选项。各类额外字段如下。

| kind | 字段与判定方式 |
| --- | --- |
| `select` | `options`、`answer`（互异的正确下标数组，按集合比较）、`min` 和 `max`。满足 1 ≤ min ≤ 正确项数 ≤ max ≤ 选项数。可选 `presentation` 为 `list` 或 `compact` |
| `text` | `accept` 为 1 至 16 个可接受的答案。比较前去掉两端空白，将连续空白压成一个空格。`foldCase` 为可选布尔值，默认为 `false`。`true` 表示将整串转为 ECMAScript 小写后比较，不做完全大小写折叠 |
| `number` | `answer` 和可选的非负 `tolerance`（默认 `"0"`）为十进制字符串。整数 1 至 9 位，小数点后 1 至 6 位，不用正号或指数，只有 `answer` 可带负号。`base` 指输入进制，可为整数 2、8、10（默认）、16。非十进制时标准答案仍写十进制整数，容差只能为零。可选 `unit` 最多 512 字 |
| `adjust` | `min`、`max`、`step`、`answer` 为非负整数。min < max ≤ 10000，步长为正。从 min 开始，100 步内恰好到达 max，答案也须可达 |
| `order` | `options`、`answer`（全部选项下标的排列） |
| `match` | `left`、`right` 各含 2 至 8 项，等长且各自去重。`answer` 按左侧顺序给出全部右侧下标的排列 |
| `classify` | `items` 为 2–16 个对象，`categories` 为 2–8 个类别。按对象顺序写 `answer`，每项一个类别下标，可重用。按对象核对 |
| `place` | `slots` 为 1–8 个位置，`items` 为 2–16 个物品。按位置顺序写 `answer`，一个物品最多占一处，可有干扰物。按位置核对 |
| `mark` | `segments` 为 2–32 段有序材料，允许文字重复。`answer` 为非空、不重复的片段下标集合，以位置区分同文 |
| `connect` | `nodes` 为 2–8 个节点，`directed` 为布尔值。`answer` 为 1–16 条 `[起点下标,终点下标]`，集合作答。禁止自连和重边，无向时反向算同一条边 |
| `assemble` | `options`、`answer`（1 至 16 个下标，可重复，可有未用项） |
| `recall` | `reference` 为参考写法。省略 `criteria` 时先写下回答再对照，不评分。提供 1 至 8 条 `criteria` 时为回忆卡，读者对照后报告整体档位 |
| `reveal` | `reference` 为主动揭示的范例。第一次打开前不能完成，重新收起仍保留已查看事实 |
| `self-assess` | 可选 `labels` 按由低到高给出 3 条不同的自评文案，每条最多 512 字。只记录所选档位 |
| `rubric` | `criteria` 列出 1 至 8 个可逐项检查的不同要点。保留选中项、明确表示暂未达到任何要点的选择与可选修订稿。表示“都未做到”的操作由宿主提供，作者写入类似要点时可收到 `RUBRIC_OPTION_CONFLICT` 提示，已发布的要点仍按原顺序读取 |
| `sequence` | `grader: "fifo-faults-v1"`，`frames` 为 3 或 4，`sequence` 是 3 至 16 个页号（整数 0 至 99）。从空队列开始，首次装入算缺页，命中不移位，满时换出最早装入的页。宿主按访问位置核对缺页，重复页号分开处理 |

`lectio inspect --package 教材.lectio --json` 在 `questionBindings` 的各题 `parts` 中列出适用的 `base`、`tolerance`、`foldCase`、`min`、`max`、`step` 和已声明的 `unit`。报告会显示默认值。检查过程不向教材补写字段。

四种自查行为分别单独成题，使用 `submit`。可作为随文或独立练习，禁止用于考试。独立回忆需要支持 `part:recall` 与 `recall-only-v1`，后者可避免旧版把独立回忆解释成三档自评卡。

### 展示对象的冻结副本

仅 `mark`、`select`、`order`、`assemble` 可携带可选的 `display`。使用 `display` 的 `select` 不能另设 `presentation`。同一书内，同 ID 的 `display` 必须逐字段相等，数组顺序也要一致。每份副本完整保留对象与部位 ID，题目离开讲义仍能独立作答。例中标记第二次读取。

~~~json
{
  "kind":"mark", "target":"visit", "label":"标出再次读取的位置",
  "display":{
    "id":"double-read", "kind":"code", "title":"访问记录",
    "entries":[{"id":"first","text":"read(3)"},{"id":"again","text":"read(3)"}]
  },
  "segments":["第 1 行　read(3)","第 2 行　read(3)"],
  "answer":[1], "reason":"第 2 行再次读取第 3 页。"
}
~~~

- `display.id` 与 `entries[].id` 遵循局部 ID 规则。部位 ID 在对象内唯一，`title` 与 `entries[].text` 为最多 512 字的可见单行纯文本。允许内容相同的不同部位。部位数等于候选数，`mark` 支持 2 至 32 个，其他三种支持 2 至 16 个。
- `kind` 为 `code`（代码行）、`steps`（步骤）或 `grid`（表格单元）。仅表格还须填写 `rows` 和 `columns`。两个数组各有 1 至 8 个最多 64 字的标题，分别按选项的可见文字规则去重。部位数等于两者长度之积，逐行从左到右排列。代码行只作文字呈现。
- `segments` 或 `options` 必须依次为位置名、一个 U+3000 全角空格和部位原文。位置名的数字从 1 起，无前导零，数字两侧为 U+0020。代码行用 `第 1 行`，步骤用 `第 1 步`，表格用 `第 1 行第 2 列（页一，乙）`，括号内依次放对应行名与列名。共享 Rust 库的 `display_options` 可校验单个对象并生成这个数组。
- 发行物的 `answer` 与读者作答仍按冻结的 `entries` 下标表示，从 0 起。结合题目版本、分项及其冻结副本即可还原对象与部位 ID。选择、标记按集合，排序、组装按顺序，锁定和计分规则不变。同一份材料不会让不同题目或分项共享可变状态。作者工程中的 `objects`、`object` 与具名答案只在构建时展开，发行物不得再带这些字段。

### 参数化分页题

仅分项题可以声明 `"generator":{"kind":"page-split-v1","pageSize":4096}`。`pageSize` 是 256 至 65536 字节间的 2 的幂。恰好两个 `number`，依次为页号和页内偏移。发行物两个 `answer` 都必须为 `"0"`，`base` 省略或 10，`tolerance` 省略或 `"0"`。

宿主在呈现前选定 0 至 4294967295 的整数 `seed`，按下式生成 32 页范围内的字节地址。题面附上地址和页大小，实例用商和余数替换占位值。保存版本、参数、种子与实际快照以便回放。

~~~text
word = (seed × 1664525 + 1013904223) mod 4294967296
address = floor(word × pageSize × 32 / 4294967296)
page = floor(address / pageSize)
offset = address mod pageSize
~~~

例如 `pageSize = 4096`、`seed = 42` 时，地址为 33075，页号为 8，偏移为 307。生成器和判定器只支持上表列明的宿主内置版本。包中禁止附带作者配方、脚本、评分结果或种子。仍使用协议 0.1，旧加载器遇到分项题会拒绝整包。发布前请用目标阅读器核对兼容性。


### 分发端的能力检查

`lectio inspect --package 教材.lectio --json` 从已验证的题目、计划推导 `requiredFeatures`，ASCII 排序且去重。该字段只属于检查报告，不能写在包中。下载索引应把它与包摘要一起保存。重新导入仍须重新校验全包。无法支持以下任一所需能力的实现须拒绝测评和整包安装，提示更新阅读器，禁止忽略题型或改判成普通单选。

| 出现条件 | 需要的能力名 |
| --- | --- |
| 带呈现参数的步骤定位 | 额外加入 `trace-preset-v1` |
| 显式绑定轨迹、冻结换出页题 | 分别加入 `trace-bind-v1`、`capture:fifo-victim-v1` |
| 保留试题的考试 | 额外加入 `reserved-exam-v1` |
| 旧单选、分项题、考试计划 | 分别加入 `single-choice-v1`、`parts-v1`、`exam-v1` |
| 含 `display` 的分项 | 额外加入 `display-v1` |
| 各分项 | `part:` 后接实际 kind，例如 `part:number` |
| 省略 `criteria` 的独立 `recall` | 除 `part:recall` 外还需 `recall-only-v1`。带 `criteria` 的回忆卡无需此项 |
| 非默认判定时机 | `timing:checkpoint` 或 `timing:immediate` |
| 具名生成器或判定器 | `generator:page-split-v1`、`grader:fifo-faults-v1` |

未用到表中任一能力时输出空数组。无该字段的旧报告表示未知，必须重新检查。通用阅读能力由协议 0.1 约定。静态替代块只需要文本能力，不声明其原扩展为必需。

### 判定互操作约定

- `number` 按精确十进制比较。去除首尾空白，统一全角数字、句点和负号（含 U+2212）。输入允许可选正负号。十进制输入的整数部分最多九位，小数最多六位，允许 `.5` 或 `1.`，至少一位数字。非十进制只收该进制的整数，不受十进制九位限制，换算后的十进制绝对值不超过 999999999，可带对应 0b、0o、0x 前缀，英文字母大小写等价。例如二进制 1000000000 表示 512，一连三十个 1 超出限制。原始输入最多 8192 个 Unicode 码点。无效输入不提交。答案、输入和容差换算为百万分之一的有符号整数，绝对差小于或等于容差才对，默认零容差，不舍入。标准 0.1、容差 0.7 时 0.8 对，0.800001 错。
- `text` 对输入和每个可接受答案都先依照 ECMAScript 的 WhiteSpace 与 LineTerminator 去首尾空白、连续空白换为一个 U+0020。若 `foldCase` 为 true，使用不受语言区域影响的 ECMAScript String.prototype.toLowerCase 整串小写映射，随后逐码点等值比较。不得做完全大小写折叠或额外 Unicode 规范化。STRASSE 不等于 Straße，ΟΣ 的小写为 ος，与 οσ 不等。作者可显式并列可接受写法。若某项 `accept` 含默认可忽略字符、格式字符或盲文空格，发行检查会提示 `INVISIBLE_ANSWER` 并列出码点。原值不变，判分时不移除。
- 分项逐项留存原值、目标、来源、得分、满分和是否完全正确。选择、缺页位置按无重复集合，排序、重建按有序序列，调节按精确整数判定。配对按左项、分类按对象、放置按位置逐个计分，每个正确的对应计 1 分，满分分别为左项数、对象数、位置数，全部正确才算分项正确。标记与连线按完整集合判定，满分均为 1。自评依次计 0、1、2 分，满分 2，来源必须标为 self。独立回忆、揭示、要点核对的来源为 `review`，`earned` 与 `possible` 为 0，`correct` 固定为 false，表示未作客观判定。它们不计入正确、错题、补强或独立掌握。其余未单列的分项满分 1。仅有分值的分项满分时才算该项正确。
- 带 `criteria` 的 `recall` 在揭示参考答案后由读者选择整体档位。对照要点只记录读者勾选的序号，数量不决定得分。例如三个要点勾选两项、档位选“想起一部分”，得 1/2 分。三个要点均勾选但仍选“还要复习”，得 0/2 分。
- 同一目标的所有分项都正确才算该目标正确，多项仅贡献一次该目标证据。七项对六项时目标仍错，不得用 6/7 或多数票改写。整题也须所有项都正确。考试按答对题数报告，单题等权。自评不能用于考试或充当独立答对。多目标旧单选只留整体判定。掌握度另由宿主从相关证据推算，作者不能改变判定或掌握度口径。

### 缺失能力与计分

**发行者不得发布依赖缺失能力的计分题。** 例如拖动实验已替换成静态说明，便不能再要求读者根据拖动后的画面作答。发布前须补全可独立作答的材料并改写题目，或移除题目和所有活动、计划及巩固引用。另行抽取的独立题也要复核。宿主不得把缺失能力算作答错、计分或完成测评。

0.1 未声明题目与能力的依赖关系。只要一段含 `fallback`，每个同段 `record: true` 的 `activity` 都会收到一条发布复核提示，与块顺序无关。另对来源段落含替代讲解的独立题逐题提示。与同段计分活动重合的题只提示一次。提示标出活动或题目路径和题 ID。作者应逐题复核，能凭题干和静态材料独立作答的题可保留。提示不会关闭全段计分。没有提示也不能证明跨段或独立抽题的材料齐全。

### 可见文字与选项

展示文字必须至少有一个可见的基础字符。Unicode 空白、盲文空格 U+2800、默认可忽略字符（`Default_Ignorable_Code_Point`）、格式字符（`Cf`）和组合标记（`M`）单独或混合都不够。可在可见文字里保留正常的连接符、变体选择符和音标。例如波斯语词中的 U+200C、表情组合中的 U+200D 都可保留。

比较选项时先忽略默认可忽略字符及格式字符，把每个 Unicode 空白和 U+2800 换成一个普通空格，去掉首尾空白，再做 NFC 规范化。相同则拒绝，原文不改写。`"甲"` 与 `"甲\u200b"`、`"é"` 与 `"e\u0301"` 均重复。大小写、重音和兼容字符仍有区别。若教学中需要比较连接符本身，请加上可见说明。此检查无法保证不同字体下所有字形都易于区分。

## 输入限额

| 项目 | 0.1 上限 |
| --- | --- |
| 文件 | 32 MiB，包括 Base64 和空白。UTF-8 无 BOM，只能有一个 JSON 值。整数字段使用十进制整数写法，不用小数或指数 |
| JSON | 从根起最多 16 层，合计 500000 个值，键名最长 128 字节 |
| 教材 | 4096 篇讲义、16384 个概念、16384 道题、2048 个计划、8192 条来源、512 张图片 |
| 讲义 | 每篇至多 256 段、1024 个块，每段至多 256 个块。`teaches` 和 `references` 分别最多 128 个概念 |
| 文字 | 按 Unicode 码点计数。书名、标题、作者等短字段 512，版本 128 且不接受不可见格式符和首尾空白，普通长文本 8192，代码 65536。非空单行，代码可用 LF 和 Tab。拒绝控制符与双向覆盖符 |
| Markdown 与公式 | 每段最多 256 个 ASCII 标点字符。单个公式体最多 512 字、32 条命令、12 层花括号 |
| 图片 | 只收 `image/png` 和 `image/jpeg` 静态图。`data` 为标准带填充 Base64。单张文件最多 4 MiB，单边最多 4096，单图最多 800 万像素。按引用次数计算全书不超过 3200 万像素，拒绝未引用图片和结束标记后附加的数据。JPEG 最多 32 次扫描，所有 APP0 至 APP15 与 COM 段的数据部分合计上限 1 MiB，计入图像自带的元数据，段标识和长度字段不计入 |

## 实现与复核

[共享 Rust 库](../../crates/protocol/src/lib.rs)不依赖 NSH、Node 或运行时 Schema 文件。CLI 和宿主均须校验最终字节，不能以作者曾运行检查为由跳过校验。

- `read_package(&Path)` 适合直接打开教材。Linux 上只读普通文件，拒绝末级符号链接和命名管道，读取前后均检查长度。
- 需要导入、摘要或复制时，先 `read_bytes(&Path)`，再对同一份字节 `parse_package(&bytes)`。通过后才能使用内容。重复打开同一路径不能保证读到同一文件。
- `parse_json(&bytes)` 只检查 JSON 与解析预算，供作者工程复用。`parse_manifest(&str)` 只检查清单。二者都不能替代完整包校验。
- 文件读取采用 `read_bytes_detailed(path)`，读取失败返回 `READ_FAILED`，超过字节上限返回 `PACKAGE_LIMIT`。机器诊断使用 `parse_package_detailed(&bytes)`，通过后可调用 `publication_warnings(&package)` 取得完整的发布复核提示。仅检查计分随文块时可调用 `review_warnings(&package)`。`parse_json_detailed(&bytes)` 仅解析 JSON。旧接口复用相同校验，返回人读错误字符串。
- `PackageError` 的 `code` 是稳定类别，`message` 供人阅读。语法错误可提供从 1 起的 `line`、`column`，列按 Unicode 码点计数。结构与语义错误可提供 `path`，数组下标从 0 起，例如 `book.lectures[0].sections[1].blocks[2].markdown`。未知位置留空，不应推断为首行首列。
- Schema 由[字段表](../../crates/protocol/src/shape.rs)生成，用于编辑器和其他前端的结构检查。重复键、数值原文、跨字段一致性、关系环、引用、资源预算、图片解码、行内语法和公式命令由加载器检查。合法包仍可能存在教学错误，格式校验不能证明作者身份或内容可信。

| 整包解析错误码 | 含义 |
| --- | --- |
| `PACKAGE_JSON` | JSON 语法、编码或重复键错误 |
| `PACKAGE_LIMIT` | 输入字节、JSON 嵌套、值数量或键长超限 |
| `PACKAGE_SHAPE` | 必填字段、类型、版本、长度、可见文字等局部约束错误 |
| `PACKAGE_SEMANTIC` | 身份、关系、目标、选项、行内语法或公式错误 |
| `PACKAGE_ASSET` | 图片未引用、解码失败或超过图像预算 |

在项目开发环境运行 `cargo test --locked -p lectio-protocol` 复核最小包、完整内容块、边界输入和 Schema 同步。维护者有意修改字段后可运行 `LECTIO_UPDATE_SCHEMA=1 cargo test --locked -p lectio-protocol distribution_schema_matches_loader` 更新 Schema，随后核对差异并进行客户端联合回归。
