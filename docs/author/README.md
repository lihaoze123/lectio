# 写一本 Lectio 教材

用文本编辑器写讲义，运行 `lectio` 生成一个 `.lectio` 文件。读者只需要这一个文件和阅读器。编写课程、检查答案和打包都可离线完成。

需要边写边看时，在同一台电脑上解压配套的阅读器，参看[原生预览](PREVIEW.md)。

## 先做出一节课

在 Linux 发行目录打开终端。以下示例将命令行工具的路径记到当前终端，工程放到你选的可写目录。若已将 `lectio` 加到 PATH，可直接用 `lectio` 替换 `"$LECTIO"`。

~~~bash
LECTIO="$PWD/lectio"
"$LECTIO" --version
"$LECTIO" init first-book --minimal --id example.observe --title "观察笔记"
cd first-book
"$LECTIO" check
"$LECTIO" test
"$LECTIO" build
"$LECTIO" inspect example.observe.lectio
~~~

第一份文件就在当前的 `first-book` 目录，名叫 `example.observe.lectio`。这个例子没有习题，检查会提醒你哪些概念尚无测评。可以先分享纯阅读版。要看一套含交互、习题和答案检查的完整写法，在同一终端另运行 `"$LECTIO" init ../practice-example`。

有配套阅读器时，在工程目录运行 `"$LECTIO" dev`。保存正文后观察预览更新，试做一道题，再关闭预览，运行 `test` 和 `build`。

**第一次备课**，先写下读者读完能做什么，例如“把亲眼看见的现象和自己的猜测分开”。打开 `lectures/intro.md`，看看怎样用窗户上的水滴示范，再请读者判断走廊里的脚步声。换成你的主题时，先讲一个例子，再让读者自己试一次。

即使没有题，每本书也至少要讲解一个概念。模板在 `book.json` 的 `concepts` 中定义了 `observe`，用 `"teaches":{"example":["observe"]}` 告诉阅读器去 `## example` 这一段找讲解。只改标题和正文可以沿用这些 ID。查看任一命令的完整用法，例如 `"$LECTIO" init --help`。

改教材时先动这三处。

| 文件 | 填什么 |
| --- | --- |
| `manifest.json` | `title` 写书名，`version` 写发行版本。`id` 是整本书的身份，发行后保留。另做一本新书请另取 ID。可选 `repository`、`sourceRevision`、`homepage`、`license` |
| `book.json` | `author`、`subtitle`、讲义目录 `lectures` 和术语表 `concepts`。按需增加题目、计划、来源和图片 |
| `lectures/intro.md` | 用 `#` 写主标题，`##` 后先写段落的稳定名字，再写显示标题。空行分段。允许改变标题和顺序，沿用已有的名字 |

只分享 `.lectio`。`sources/` 留给原始资料，`tests.json` 留给作者，其他未声明文件一律不打包。图片会按原字节嵌入，先检查授权、肖像、位置信息和其他元数据。教材内容和答案均可读取。不要在正文、清单、题目、图片或出处里放隐私或密钥。

**交给创作助手**　发行目录中的 `skills/lectio-authoring/SKILL.md` 可直接作为创作指引交给外部助手。使用支持本地 Skill 的工具时，保留同级 `references` 目录，告诉助手作者工具的路径、授课对象、希望读者学会的判断、可用资料和分发范围。例如“用 lectio-authoring 把这份观测记录写成两节讲义。第二节安排一次不计分的预测和一次有错因反馈的独立练习。检查通过后把文件留在本地”。在源码仓库中对应 `skills/authoring/`。

## 从一节扩写到一本

下面换一个计数主题，示范怎样把两个概念串起来。请把书名和整书 ID 同步改成新教材的。以下两段可以直接替换最小模板的 `book.json` 和 `lectures/intro.md`。新增的目标暂时没有题，`check` 会标出缺口。

~~~json
{
  "author": "林老师",
  "subtitle": "用铅笔学计数",
  "lectures": [
    {
      "id": "intro", "title": "计数单位", "format": "md",
      "teaches": { "count": ["dozen"], "more": ["multiply"] }
    }
  ],
  "concepts": [
    {
      "id": "dozen", "title": "一打", "aliases": ["打"],
      "definition": "一打表示十二个同类物品。"
    },
    {
      "id": "multiply", "title": "整打换算",
      "definition": "把打数乘以十二，得到物品总数。",
      "requires": ["dozen"], "objectives": ["count-items"]
    }
  ]
}
~~~

~~~md
# 一盒铅笔有几支？

## count 一盒有一打

把铅笔排成三行，每行四支。一共十二支，也叫**一打**。

## more 两打有多少

[一打](#dozen)有十二支。两打就是两组十二支，$2 \times 12 = 24$ 支。

试一试，三打有几支？
~~~

- `lectures` 数组决定目录顺序。新增一节只需新增一项和同名文件。`"format":"md"` 读取 `lectures/<id>.md`，省略该字段或写 `"mdx"` 读取 `lectures/<id>.mdx`。MDX 可加入下文的静态标签。同名的两种格式并存时，工具会提示采用和忽略的文件。切换格式请同步修改登记，旧稿可移到 `sources/`。未登记的讲义只列出文件名，不会自动编入。
- `teaches` 表示真正教了什么。`count` 是段落锚点，`dozen` 是概念 ID。讲解多个概念时填多个 ID。仅回顾可用 `{}`。每个概念至少有一处讲解。正文中的 `[一打](#dozen)` 会自动建立提及关系。本段已讲解的概念不会重复计为提及。
- `requires` 声明建议先学的概念，`partOf` 指向所属的概念，`related` 指向相关概念。前两种关系各自不能成环。`objectives` 只用于确实可分别考察的目标。概念和目标的 ID 在全书不能重名。
- `path` 可省略，默认在满足先修关系后按首次讲解排序。也可显式写 `[{"concept":"dozen"},{"concept":"multiply"},{"plan":"practice-count"}]`，每个概念恰好出现一次，计划必须已定义且至多出现一次。
- 局部 ID 用小写英文字母开头，仅含小写字母、数字、点和短横线，最多 80 个字符。段落锚点在同一讲义内唯一。整书 ID 用英文字母或数字开头，还可用下划线，最长 128 个字符。避免 `constructor`、`prototype` 等保留字。
- 文件使用 UTF-8。JSON 用英文双引号，不支持注释、尾逗号或重复键。正文支持普通文字、`**加粗**`、反引号行内代码、`$公式$` 和教材内链。围栏代码块上下各用一行三个反引号，可在开头注明语言。独立公式上下各写一行 `$$`。常用的 `\frac`、`\sqrt` 和 `\times` 可用。保留字符可放在行内代码或公式里。暂不支持列表、表格、嵌套格式、HTML 或外部链接。
- 复制表格时，若出现 `TABLE`，请把各行改写成文字，或将整张表放进围栏代码块保留排版。普通文字仍能用竖线。讲义不支持 HTML 或 MDX 注释，私有备课说明放到 `sources/`。

## 加入习题

把下列字段放到上面 `book.json` 的同一个顶层对象里。保留原有字段，记得用逗号分隔。`questions` 和 `plans` 都可省略。

~~~json
{
  "questions": [
    {
      "id": "three-dozen", "lecture": "intro", "anchor": "more",
      "targets": ["count-items"], "scope": "standalone",
      "prompt": "一打有 12 支铅笔，三打有多少支？",
      "options": ["15 支", "36 支"], "correct": 1,
      "feedback": ["15 是 12 加 3 的结果。", "三组 12，一共 36 支。"],
      "hint": "每一打都有 12 支。",
      "explanation": "三打是 12 加 12 再加 12，共 36 支。"
    }
  ],
  "plans": [
    { "id": "practice-count", "title": "整打换算", "mode": "practice", "questions": ["three-dozen"] }
  ]
}
~~~

`correct` 从 **0** 开始，示例中的 `1` 指第二项。单选题需 2 至 16 个不同选项，`feedback` 与选项逐一对应。`targets` 可以引用来源段落讲解或提及的概念，也可以引用其目标。`standalone` 表示离开原文后依然能答，请读一遍题干和解析，确认所需条件、单位都在题里。`inline` 表示只能在原处作答，需要一个对应的 `Activity`。每题至多在原文安排一次。

计划只能使用独立题，顺序由 `questions` 决定，题位不能重复。`mode` 可填 `practice` 或 `exam`，默认练习。练习可增加 `"review":{"missed":"首题ID","variant":"替代题ID"}`。至少三题，首题答错时末题替换为同目标的独立题，替代题不得已占用题位。考试不接受这种替换。

`review.missed` 要选能判对错的首题。揭示范例、回忆对照、自评和核对清单都不会产生客观错误。出现 `INACTIVE_REVIEW` 时，可换用一道有标准答案的首题，或删除 `review` 让读者按原题序练习。

想为一套考试保留单独的题目，可以在计划中写 `"mode":"exam","reserve":true`。这些题不会提前出现在练习、讲义和其他题的同类重练中。读者交卷后仍可复盘错题。普通练习与试卷共用题库时，省略 `reserve`。

**检查题量够不够**　默认示例的 `first-out` 同时用于预测与独立练习。读者在日常练习中重复答对这道固定题，最多看到“独立答对”。工具会给出 `SINGLE_FIXED_QUESTION` 信息，只想让读者试一次时可照常发布。

若要练到“已掌握”，可为 `choose-victim` 再编一道题。例如把访问序列换成 9、2、5、5、4，在三个空页框中装入 4 时应换出 9。用新 ID 加入同一计划，并独立核对答案。读者最近两次须在没有使用提示、没有看过答案的情况下，答对这个概念下的不同题目。分页生成题用同一题号时，生成的实际地址须不同。换个种子得到相同地址，或只切换同题 FIFO 的页框数，仍算同题。还须独立答对各个目标，订正先前的错误。两道题只说明教材能提供不同题目，实际掌握情况由阅读器按记录判断。

要在上面的 `more` 段中插题，先将 `lectures/intro.md` 改名为 `lectures/intro.mdx`，把 `format` 改为 `mdx`。把标签单独放一段，前后留空行。

~~~mdx
<Activity question="three-dozen" record={false} />
~~~

`false` 只作预测，`true` 用于需要明示计入记录的随文测评。是否可独立抽题和是否记录这一次随文作答分别设置。即使预测时不计入记录，独立题仍可出现在其他练习中。

### 复用配方或分步作答

只考察一个目标时，可以在题目里用 `recipe` 替代 `options`、`correct`、`feedback` 三个字段。多项作答直接写 `parts`。下面这两道题可追加到上面的 `questions` 数组，计划的题序按需补上它们的 ID。

~~~json
[
  {
    "id": "two-dozen", "lecture": "intro", "anchor": "more",
    "targets": ["count-items"], "scope": "standalone",
    "prompt": "哪些算式能算出两打铅笔的总支数？",
    "recipe": {"kind":"multiple","options":["12 + 12","12 + 2","2 × 12"],"answer":[0,2]},
    "hint": "找出两个十二。", "explanation": "把两个十二相加也可以写成乘法。"
  },
  {
    "id": "count-steps", "lecture": "intro", "anchor": "more",
    "targets": ["dozen","count-items"], "scope": "standalone", "timing": "checkpoint",
    "prompt": "先填一打的支数，再算四打铅笔的总支数。",
    "parts": [
      {"kind":"number","target":"dozen","label":"一打","unit":"支","answer":"12","reason":"一打有十二支。"},
      {"kind":"number","target":"count-items","label":"四打","unit":"支","answer":"48","reason":"把十二乘以四。"}
    ],
    "hint": "想想每盒铅笔的支数。", "explanation": "每打十二支，四打共四十八支。"
  }
]
~~~

内置配方在构建时展开成一个分项。`target` 取自唯一的 `targets` 项，`label` 默认写明操作，`reason` 默认采用题目解析，后两项均可在 `recipe` 内改写。每次使用独立展开。不要同时填写 `recipe` 和 `parts`。

- `single` 填 `options` 和从 0 起的 `correct`。例如 `{"kind":"single","options":["一打","两打"],"correct":1,"presentation":"compact"}`。
- `multiple` 填 `options` 和正确下标数组 `answer`。可限制最少选择数 `min` 和最多选择数 `max`，默认分别为 1 和选项数。两种选择配方都可指定 `presentation` 为 `list` 或 `compact`。
- `text` 给出可接受写法。例如 `{"kind":"text","accept":["FIFO","先进先出"],"foldCase":true}`。默认区分大小写。
- `number` 用十进制字符串写标准数值，例如 `{"kind":"number","answer":"48","unit":"支"}`。可用 `base` 指定读者输入的进制，或为十进制题给出误差 `tolerance`。
- `flashcard` 填参考答案和自评要点，例如 `{"kind":"flashcard","reference":"一打为十二个。","criteria":["说出数量"]}`。

文本题若收到 `INVISIBLE_ANSWER`，按消息中的位置检查不可见字符。例如从资料中复制的单词末尾含有 U+200B 时，键入相同的可见字母仍会被判错。移除误粘贴的字符，或在有意保留时提供可键入的等价写法。

希望读者凭记忆写出解释时，用 `recall` 和 `reference`。只需要在心里想一想后查看范例时，改用 `reveal`。需要读者自报把握时用 `self-assess`，核查作品并保留修订稿用 `rubric`。这些自查项须各自单独成题，不能用作考试。随附 Skill 的四份同名指引给出了可粘贴到工程中的题目和断言。

核对清单只写读者能在作品中找到证据的要点。阅读器另外提供“都未做到”操作，遇到 `RUBRIC_OPTION_CONFLICT` 时请检查对应要点。解释会给所有读者看，宜提供明确标注的示例改稿，或说明怎样补写，避免假定读者做到了某一项。日常核对可从题后、小结和练习页的“日常核对记录”继续修订，每次保存都留下原稿。

拼写题 `foldCase` 只把整串转成小写。若允许德文 Straße 和 STRASSE，请在 `accept` 一并列出 `["Straße", "Strasse"]` 并启用 `foldCase`。连字 ﬁ 和 fi、两种编码的 é 同样需要明确枚举。先试做题干允许的每种写法。

**在不同任务中复用材料**　同一份代码、操作步骤或表格只需在 `book.json` 顶层的 `objects` 数组里写一次。每个对象填写 `id`、`title`、`kind`（`code`、`steps`、`grid`）和有序的 `entries`，每个部位都有独立的 `id` 与 `text`。表格还需行列名 `rows`、`columns`，按行写满各格。最多 1024 个对象。每个对象至少要有一个分项引用。

分项用 `"object":"对象 ID"` 代替 `segments` 或 `options`，`answer` 写部位 ID 的数组。标记 `mark` 支持 2 至 32 个部位。选择 `select`、排序 `order` 和组装 `assemble` 各支持 2 至 16 个部位。每个分项单独作答和判定。此时请省略 `presentation`，也不要在源工程填写 `display`。可直接改编的实例见作者 Skill 的 `references/composition.md`，仓库另有 `examples/courses/page-access`。

分项题默认提交后判定。`checkpoint` 每项检查后锁定，至少两项。只有一项且只能选一个时可用 `immediate`，选中即提交。考试只能使用提交时判定的题，不能放入自评。每个 `target` 都须列在 `targets`，每个目标至少有一项作答。完整字段、排序、配对、组装和 FIFO 缺页标记等写法见发行目录的 `protocol/PACKAGE.md`（仓库中为 `docs/protocol/PACKAGE.md`）。

## 图片、出处和讲解工具

在 `book.json` 顶层填写资源和来源，图片文件放到 `assets/`，`file` 只写文件名。只支持普通文件，禁止路径跳转、符号链接和未使用的图片。出处可选定位符和 HTTP 或 HTTPS 网址。网址只供展示，正文应能脱离外部资料读懂。

~~~json
{
  "assets": [{ "id": "pencils", "file": "pencils.png" }],
  "citations": [{ "id": "note", "title": "课堂记录", "locator": "练习 1" }]
}
~~~

以下标签可按需复制到 `.mdx`。等号后紧接引号字符串或花括号包住的标准 JSON。字符串里的花括号可以直接写，例如 `criteria={["指出左花括号 {"]}`。标签不能嵌套。可以用 `[练习记录](#cite:note)` 在句中标注出处。

~~~mdx
<Figure asset="pencils" alt="三行铅笔，每行四支，共十二支。" />

<Cite citation="note" />

<Reflect prompt="怎样解释两打？" answer="两组十二个。" criteria={["说出每打有十二个","说明一共有两组"]} />
~~~

先进先出页面置换的示例可在默认工程中找到。访问序列长度 2 至 40，页号 0 至 99，页框数限 3 或 4。步骤从 1 起算。正文动作和步骤都要指向同一讲义内的轨迹。

~~~mdx
<Trace id="trial" frames={3} sequence={[1,2,3,1,4]} alt="访问 1、2、3 后重读 1 命中，访问 4 时换出最早装入的 1。" />

看[第 4 步](#seek:trial:4)，再试[四个页框](#frames:trial:4)。也可直接看[第 4 步的两种队列](#seek:trial:4:both)。

<Steps trace="trial" steps={[{"at":4,"caption":"命中，队列不变。"},{"at":5,"caption":"三个页框时换出 1。"}]} />
~~~

不能执行的专业交互用 `<Fallback capability="三维模型" alt="这里写不依赖模型也能读懂的讲解和结论。" />`。检查会提示该处只能阅读。未知标签、脚本、事件属性、动态表达式、样式和运行时导入都会被拒绝。代码块里的程序只展示文字。

### 同步两次推演，固定一道测评

同样的内容可以摆两次，各自操作。要让两组同步，在其中一组加 `bind`。这里只让两组一起走，第二组始终可单独调整页框数。若要两者都同步，请让初始页框数一致，再改写成 `bind={{"step":"a","frames":"a"}}`。同步步数时，序列必须等长。轨迹名只在本节讲义内有效。

~~~mdx
<Trace id="a" frames={3} sequence={[1,2,3,4,1,2,5]} alt="三个页框时，第 6 步结束的队列为 4、1、2。" />

<Trace id="b" frames={4} sequence={[2,1,3,4,1,2,5]} bind={{"step":"a"}} alt="四个页框时，第 6 步结束的队列为 2、1、3、4。" />

<Activity question="next" record={true} />
~~~

运行 `lectio inspect` 可核对每个同步字段的来源及出题位置。在 `book.json` 的 `questions` 中加入下题。将 `lecture`、`anchor`、`targets` 换成本段实际的标识。试答时先用三个页框开始测评，再把推演改成四框。原题仍按三框核对。提交后选择用四框再答，才会换一套条件。

~~~json
{
  "id":"next","scope":"inline","lecture":"pair","anchor":"first","targets":["fifo"],
  "capture":{"kind":"fifo-victim-v1","trace":"a","at":6},
  "prompt":"接着读第 5 页，哪一页让位？",
  "hint":"先看有没有空位，再看队首。",
  "recipe":{"kind":"number","label":"填换出的页号"},
  "explanation":"页框已满，最早装入的页先让位。"
}
~~~

`at` 是读完第几次访问。确保三框、四框下一步都要换页。每道题只放一个十进制数值输入，无须预填答案。若报错指向 `capture.kind`，请核对 `fifo-victim-v1` 的拼写，保留 `trace` 和 `at`。普通数值题仍须填写 `answer`。在 `tests.json` 中用 `captures` 独立核对两种实际答案。其他题的断言可同文件并列。

每条 `captures` 断言还可用 `target` 核对教学目标，用 `label` 核对输入标签。两项均可单独省略。若只核对换出页等数值，就无法发现题目被改到另一个目标。套用下例时，请把两条断言里的 `fifo` 和“填换出的页号”换成你计划考查的目标 ID 和标签。

~~~json
{
  "captures": [
    {"question":"next","trace":"a","at":6,"frames":3,"queue":[4,1,2],"next":5,"victim":4,
     "target":"fifo","label":"填换出的页号"},
    {"question":"next","trace":"a","at":6,"frames":4,"queue":[1,2,3,4],"next":5,"victim":1,
     "target":"fifo","label":"填换出的页号"}
  ]
}
~~~

## 检查、改错和分享

在工程目录运行下面的命令。也可以在命令后注明工程目录。

| 命令 | 何时使用 |
| --- | --- |
| `"$LECTIO" check` | 检查工程内容、讲义格式和覆盖。错误会标出可定位的文件、行列和对应字段。从第一处错误修起，再次运行 |
| `"$LECTIO" dev` | 在独立窗口中跟随工程更新，试答数据只供本次预览使用。可传工程目录，详见[预览说明](PREVIEW.md) |
| `"$LECTIO" inspect` | 查看生效路径、讲义和活动位置、分项目标与展示对象、概念讲解、提及及题库覆盖。明确的文件参数可以是单个 `.lectio`，也可以是只看清单的 `manifest.json` |
| `"$LECTIO" test` | 两次编译并核对结果。若有 `tests.json`，还会核对选项文字、分项答案、生成实例和指定步的队列、累计缺页数 |
| `"$LECTIO" build` | 对本次编译结果执行已有的 `tests.json` 断言，通过后生成 `<包ID>.lectio`。失败时保留原文件。可用 `-o ../lesson.lectio` 指定另一个路径，所在目录须已存在。相同 ID 的已有合法包将被替换，保留旧版本请另起文件名 |

例如把以下内容存到工程根目录的 `tests.json`，再运行 `test`。修改选项顺序时，断言能帮助发现忘改 `correct` 的情况。默认示例另有 `traces` 断言。换主题时同步改写或移除整个可选测试文件。没有断言时工具只核对构建一致性。检查器无法代替人工核实答案、解析、引用和教学效果。

~~~json
{ "answers": [{ "question": "three-dozen", "targets": ["count-items"], "expected": "36 支" }] }
~~~

加入上面的配方题和分步题后，可在 `tests.json` 顶层加一组 `parts`。`part` 从 0 起。配方展开成一个分项，用 `part: 0`。

~~~json
{
  "parts": [
    {"question":"two-dozen","part":0,"min":1,"max":3,"expected":["12 + 12","2 × 12"]},
    {"question":"count-steps","part":0,"label":"一打","target":"dozen","expected":"12"},
    {"question":"count-steps","part":1,"label":"四打","target":"count-items","base":10,"tolerance":"0","unit":"支","expected":"48"}
  ]
}
~~~

**核对每一项考什么**　按原先的教学意图写预期。单选断言可用 `targets` 核对完整目标列表及顺序。分项断言可分别加 `target` 和 `label`，核对这一项的目标与标签。交换两项的目标，即使数值答案不变，带 `target` 的断言也会失败，`test` 和 `build` 会指出 `tests.json` 中对应字段。只写 `expected` 时仅核对答案或自查材料。

在阅读器中把“一打”填对，“四打”故意填错。检查“作答依据”，前者应归到“一打”，后者应归到“整打换算”的 `count-items`。用 `lectio inspect --package 文件.lectio` 可直接复核分发文件。JSON 报告的 `questionBindings` 按题目列出 `question`、`targets` 和各分项的 `part`、`kind`、`label`、`target`。

**核对作答条件**　一道题要求用二进制写出十三，标准数值仍是 `"13"`。在 `parts` 断言里写 `{"question":"binary","part":0,"expected":"13","base":2}`，才会在进制误改成 10 时发现问题。以下字段可以单独加在 `expected` 旁边。省略的字段不检查。先按教学意图写预期，再用 `lectio inspect --json` 核对 `questionBindings` 各题 `parts` 中同名字段的生效值。

| 分项 | 可加的断言 |
| --- | --- |
| `number` | `base` 写整数 2、8、10（默认）或 16。`tolerance` 写非负十进制字符串（默认 `"0"`），例如 `"0.1"`。非十进制输入只允许零容差。容差按字符串逐字核对。题目有单位时可加 `unit` 核对原文 |
| `text` | `foldCase` 写布尔值 `true` 或 `false`（默认）。例如 `{"question":"tag","part":0,"expected":["缺测","no data"],"foldCase":true}` |
| `select` | `min`、`max` 分别核对最少与最多选择数，写整数。单选配方均为 1，多选配方默认分别为 1 和选项数 |
| `adjust` | `min`、`max`、`step` 分别核对下限、上限和步长，写整数 |

保留字段时须使用对应类型，不能用 `null` 表示省略。保存后，`dev`、`test` 和 `build` 会把不符的断言定位到 `tests.json` 的对应字段。覆盖数统计核对过多少题或分项，不代表每个参数都有断言。

`expected` 按下表核对，文字须逐字相同。数值题另需试答进制、容差边界和单位。

| 分项 | expected 的写法 |
| --- | --- |
| `select` | 按 **选项原顺序** 列出的正确文字数组，单选也用数组 |
| `order`、`assemble` | 按答案顺序列出的文字数组，保留重复项 |
| 引用 `object` 的分项 | 优先使用这一条，按答案列出各对 `[部位 ID,部位原文]`，例如 `[["again","read(3)"]]`。标记和选择忽略顺序，排序和组装保留顺序与重复项 |
| `classify` | 按对象顺序列出各对 `[对象,类别]` |
| `place` | 按位置顺序列出各对 `[位置,物品]` |
| `mark` | 列出 `[从 1 起的片段序号,原文]`，可调换顺序。题内的答案下标仍从 0 起 |
| `connect` | 例如 `{"directed":true,"edges":[["东门","北站"]]}`，边的排列不影响断言，无向边允许交换两端 |
| `match` | 按左侧顺序列出文字对，如 `[["装入","队尾"],["移出","队首"]]` |
| `text`、`number`、`adjust` | 分别是 `accept` 数组、十进制标准答案字符串、整数 |
| 含要点的 `recall` 或 `flashcard` | 含 `reference` 和 `criteria` 的对象 |
| 独立 `recall`、`reveal` | 含 `kind` 和 `reference` 的对象 |
| `self-assess` | `{"kind":"self-assess"}`，若声明 `labels` 还应包含原三项 |
| `rubric` | 含 `kind` 和 `criteria` 的对象 |
| `sequence` | 按先后顺序列出从 **1** 起的缺页步号，如三框访问 `[1,2,3,1,4]` 时填 `[1,2,3,5]` |

**核对材料与位置**　两个表格可以有相同的部位 ID 和文字。只写 `expected` 时，互换两张表或改动表头都可能通过。按教学意图在这条分项断言里另加 `object` 核对展示对象 ID。若答案依赖行号、步骤或格子位置，再用 `entryOrder` 按展示顺序列出**全部**部位 ID。表格按行从左至右读，还可用 `rows` 和 `columns` 分别核对完整的行名和列名。如需锁定作答方式，用 `kind` 核对分项行为。仅对引用展示对象的分项，可再用 `objectKind` 核对材料类型。以上六个字段均可独立省略，`expected` 仍必填。

下面用 `page-access` 的权限问题练习。可直接在空目录执行 `lectio init permissions --minimal`，将下面两组内容加入 `permissions/book.json` 顶层。已有同名数组时，只追加数组中的项。

~~~json
{
  "objects": [{
    "id":"table","kind":"grid","title":"两个进程的页表权限",
    "rows":["第 1 页","第 3 页"],"columns":["进程甲","进程乙"],
    "entries":[
      {"id":"one-a","text":"只读"},{"id":"one-b","text":"读写"},
      {"id":"three-a","text":"读写"},{"id":"three-b","text":"只读"}
    ]
  }],
  "questions": [{
    "id":"rights","lecture":"intro","anchor":"example","scope":"standalone","targets":["observe"],
    "prompt":"页面均已装入。只读允许读，读写同时允许读和写。请核对两件事。",
    "parts":[
      {"kind":"mark","object":"table","target":"observe","label":"标出所有允许写入的格子","answer":["one-b","three-a"],"reason":"乙可以写第 1 页，甲可以写第 3 页。"},
      {"kind":"select","object":"table","target":"observe","label":"进程甲要写第 1 页，应查哪一格？","min":1,"max":1,"answer":["one-a"],"reason":"第 1 行与第 1 列的交点是只读。"}
    ],
    "hint":"按页号找行，按进程找列。",
    "explanation":"进程甲写第 1 页时要查第一行第一列。即使进程乙可以写，甲也无权写入。"
  }]
}
~~~

将下面这条断言加入 `permissions/tests.json` 的 `parts` 数组。没有该文件时，创建 `{"parts":[]}` 后填入。执行 `lectio test permissions` 核对第二个分项。

~~~json
{
  "question":"rights", "part":1, "kind":"select", "object":"table", "objectKind":"grid",
  "rows":["第 1 页","第 3 页"], "columns":["进程甲","进程乙"],
  "entryOrder":["one-a","one-b","three-a","three-b"],
  "expected":[["one-a","只读"]]
}
~~~

`lectio inspect` 按第 1 项、第 2 项列出分项行为与对象。对工程目录或整包运行 `lectio inspect --json`，可在 `objectBindings` 查看题号 `question`、从 0 起的 `part`、行为 `kind`、对象 `object`、类型 `objectKind`、标题 `title`、部位顺序和表头。只列引用对象的分项。先按原始材料写断言，再和检查结果对照。

编写地址拆分题时，在题目层加 `"generator":{"kind":"page-split-v1","pageSize":4096}`，`parts` 依次写两个 `number` 表示页号和偏移。作者可省去两项的 `answer`，工具自动补占位值 `"0"`。地址和页大小由宿主附在题面。生成题用 `generators` 核对具体实例，例如题目 ID 是 `split`、页大小为 4096 字节时，断言写成 `{"generators":[{"question":"split","seed":42,"address":33075,"page":8,"offset":307}]}`。

核对分项顺序时，在该断言中加上 `"bindings":{"page":{"label":"虚拟页号","target":"address.page"},"offset":{"label":"页内偏移","target":"address.offset"}}`。请按教学设计独立写出这两组预期标签与目标。未提供绑定断言时，工具会提示当前映射，原有数值断言仍然有效。

常见问题可按以下顺序排查。

- 出现 `MISSING_ANCHOR` 时，对照 `book.json` 中 `teaches` 的键与提示所指讲义的二级标题。两边都可能写错。JSON 诊断的主位置指向 `book.json`，`related` 给出讲义文件和可定位的行列。如果有多个可能的标题，工具只列文件。确实要修改锚点时也请同步更新题目来源。
- 内链报错时，从提示指向的 `[` 开始核对目标。属性数组下标从 0 起算，例如 `criteria[1]` 指第二项。缺少的字段没有对应文字，提示会指向所属标签、对象或文件。
- 出现 `MATH_FENCE` 时，检查独立公式是否在后续正文或活动之前单独用一行 `$$` 结束。代码块里的 `$$` 按原样展示。
- 自定路径把先修概念排到后面时会提示核对，仍然采用指定顺序。计分题与替代讲解在同段时，请逐题确认能否独立作答。依赖缺失教具的题须先改写或移除。
- 出现未覆盖提示时，看该目标有无独立题或正式随文题。只安排预测时仍会提示。`LIMITED_ASSESSMENT` 表示只有自评、对照或多目标单选的整体结果，缺少可单独核对的目标判定。覆盖报告分别用 `selfAssessed`、`reviewOnly`、`overallOnly` 列出这些题。阅读课可以保留这些提示。
- 看到 `DUPLICATE_ASSERTION` 时，比较提示标出的两条断言，检查是否复制后忘记换题号或分项。核对内容相同的断言只算一次。调换标记、引用对象的选项或连线的排列顺序，以及交换无向边的两端，都算同一次核对。排序和组装仍须按答案顺序填写。不同种子、页框数、步骤或核对字段可分别测试。`test` 和 `build` 还会列出未核对的题和分项。允许主动抽查，发布前应逐项确认遗漏是否有意。
- 遇到 `TEST_FAILED` 时，先看 `tests.json` 里的字段位置。每条断言须写成带字段名的对象。例如 `tests.traces[0].faults` 指第一条推演断言的累计缺页次数，应写 `"faults": 4`。页框数、步骤、页号及队列中的每个数也都用不带引号的整数。缺少字段时，行列指向应补字段的对象。
- 图片打不开时检查文件是否真实存在，并核对格式和大小。仅支持静态 PNG、JPEG，单张最多 4 MiB，单边不超过 4096 像素，单图不超过 800 万像素，按引用次数合计不超过 3200 万像素。
- 清单最多 64 KiB，`book.json` 和 `tests.json` 各 8 MiB，单篇讲义 1 MiB，全部构建输入 64 MiB，分发物 32 MiB。`inspect` 读取超出 32 MiB 的文件时返回 `PACKAGE_LIMIT`。每段正文最多 8192 字，公式 512 字。大课按自然段和章节拆分。

交给其他读者前，把 `.lectio` 单独复制到另一处，用 `"$LECTIO" inspect --package 文件.lectio` 再查一次。普通 `inspect` 会按内容区分 JSON 整包和独立清单，`--package` 强制校验整包。核对输出中的 SHA-256 是否与构建时一致。相同的摘要只能确认文件内容一致，仍须核实作者与来源。在目标阅读器导入副本，检查字号、深浅色、键盘、资源和替代讲解，逐题试答并复核解析。本人学习记录、教材源工程请分别备份。

## 自动化与环境

各命令可加 `--json`，标准输出返回一个 JSON 对象。`ok` 表示命令成败。`diagnostics` 含 `severity`、`code`、`message`，内容问题另有 `file` 和可定位的 `path`、`line`、`column`。行列从 1 开始，列按 Unicode 码点计。未登记文件和单道固定题的说明列在 `info`。退出码 0 为成功（可含提示），1 为读取、内容、断言或写入失败，2 为参数错误。

`validatedAs` 区分工程 `project`、整包 `package`、清单 `manifest`。工程和整包报告的 `sha256` 分别对应编译结果和所读文件的原始字节，另有 `counts`、`lectures`、`concepts`、`plans`、`path`、`fallbacks` 和 `reviewWarnings`。`build` 增加 `output`，`test` 和 `build` 列出已核对的 `assertions` 数。发行目录的 `protocol/` 提供分发协议、结构定义和离线测试样本。

- `counts` 按题号统计独立题总数 `standalone`、日常可抽题 `practicePool` 和考试专用题 `reservedExam`。概念和目标的 `coverage` 用同名字段列出题号。考试专用题交卷后仍可作为客观证据。
- `coverage.objectiveQuestions` 列出能按目标给出客观结果的题，`generatedQuestions` 列出其中能生成不同地址的题。概念的 `hasDistinctProblems` 表示这些题是否能提供不同的题号或实际地址。一个概念下的多项作答、多个入口都会按题号去重。另查各项目标是否都有客观题。
- `test` 和 `build` 的 `assertionCoverage` 列出核对项数 `checked`、总项数 `total`、未核对项 `unchecked` 和重复断言条数 `duplicates`。按单选题、普通分项、生成器和每种冻结容量分别计数。同一生成器可以测多个种子，覆盖数仍为一项。推演步骤断言计入 `assertions`，与题目答案覆盖分开统计。

Linux x86_64 发行工具使用 glibc 2.34 及以上和 libgcc_s。无须 Node、Nix、Rust 或账号。可在发行目录运行 `sha256sum -c SHA256SUMS` 核对文件。若从源码运行，在仓库根进入 `nix develop` 后执行 `cargo build --locked -p lectio`，再令 `LECTIO="$PWD/target/debug/lectio"`。维护者可用 `scripts/author/package.sh 新目录` 生成发行目录（需已缓存锁定依赖）。
