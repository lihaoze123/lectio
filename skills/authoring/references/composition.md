# 让同一份材料承担几种任务

先在原文旁排一份材料，给每个**出现位置**起一个稳定 ID。两行文字相同仍有两个部位。把要判断的事情放进分项，各写自己的答案和理由。换行为时可以保留材料，换材料时也可以沿用原来的任务结构。

在 `lectio init notes --minimal` 创建的工程里，把下面的 `objects`、`questions` 加到 `book.json` 的顶层。已有同名数组时只追加内容。

~~~json
{
  "objects": [{
    "id":"log", "kind":"steps", "title":"山雀的停靠点",
    "entries":[
      {"id":"oak","text":"橡树"},
      {"id":"pine","text":"松树"},
      {"id":"back","text":"橡树"}
    ]
  }],
  "questions": [{
    "id":"watch", "lecture":"intro", "anchor":"example",
    "scope":"standalone", "targets":["observe"],
    "prompt":"记录中只有一只鸟。每次落脚记一条，按时间先后读。",
    "parts":[
      {"kind":"mark","object":"log","target":"observe","label":"标出每次停在橡树上的记录","answer":["oak","back"],"reason":"第 1 次和第 3 次停在同一棵树。"},
      {"kind":"select","object":"log","target":"observe","label":"哪一次是首次返回先前停过的树？","min":1,"max":1,"answer":["back"],"reason":"第一次到橡树时还没有返回过。"}
    ],
    "hint":"先看每次停在哪，再看这棵树之前出现过没有。",
    "explanation":"两次落在同一棵树上，只有后一次算返回。"
  }]
}
~~~

给 `tests.json` 加入下列断言。两次停在橡树上，只有第三次停靠算返回。把预期的材料名、停靠次序和答案分开检查。

~~~json
{
  "parts":[
    {"question":"watch","part":0,"kind":"mark","objectKind":"steps","object":"log","entryOrder":["oak","pine","back"],"expected":[["oak","橡树"],["back","橡树"]]},
    {"question":"watch","part":1,"object":"log","expected":[["back","橡树"]]}
  ]
}
~~~

若教学意图依赖交互方式，附加 `kind` 和 `objectKind` 可以分别检查分项行为和材料类型。这样，即使答案相同，也能发现标注被换成选择或步骤被换成代码。每个引用材料的分项都建议写 `object`。同名部位只在各自材料内唯一。若顺序重要，至少在该对象的一条断言里写 `entryOrder`，按展示顺序列全所有部位 ID。对表格再按顺序写出 `rows` 和 `columns`，例如 `"rows":["白班","夜班"],"columns":["一号","二号"]`，`entryOrder` 从第一行左端开始逐行填写。四项按需添加，单写 `expected` 只核对答案中的部位 ID 和原文。用 `lectio inspect notes --json` 的 `objectBindings` 检查每个分项实际使用的对象和顺序。

- 选展示形式。按行读代码用 `code`，按次序读事件用 `steps`。表格用 `grid`，另给 `rows` 和 `columns` 各 1 至 8 个不同的行名、列名，各不超过 64 字。按第一行从左至右、再到下一行的顺序写满单元格。每个部位的文字最多 512 字，代码也是单行纯文本。
- 选行为。标出已有位置用 `mark`，允许 2 至 32 个部位。约束选择数量用 `select`，写清 `min`、`max`。重排全部部位用 `order`。取用若干部位并允许重复用 `assemble`。后三种材料各需 2 至 16 个部位。组装的答案最多 16 项。用了 `object` 就不再写 `segments`、`options` 或 `presentation`。分项的 `answer` 始终引用该对象的部位 ID。标记与选择按集合核对，排序和组装按顺序核对。
- 换材料时按任务重查答案、提示和解析。每份材料至少引用一次。若读者需要先后作答，可给题目加 `"timing":"checkpoint"`。这会逐项锁定，仍然各自判定。默认所有项独立编辑，标记不会自动替另一项作答。
- 在 `lectio test notes` 通过后，用 `lectio dev notes` 试答。先标两次橡树，再在第二问错选第一条。返回第一问取消一次，确认第二问没有跟着变化。恢复第一问的正确答案并提交，核对只有第二问提示漏选和多选。打包后用 `lectio inspect --package 文件.lectio --json` 检查 `display-v1`，再用支持该能力的阅读器离线复读。
