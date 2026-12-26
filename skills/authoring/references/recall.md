# 写出记忆中的解释，再对照

`recall` 适合用自己的话复述。给出一个读者能回想起来的问题，`reference` 提供一份准确、简短的参考写法。多个表述都合理时，在 `reason` 里说明应核对的关键区别。需要直接看范例时，可用[主动揭示](reveal.md)。

运行 `lectio init notes --minimal` 创建观察课。把下列题目加入 `notes/book.json` 顶层的 `questions` 数组，缺少数组时先建一个。用于自己的课程时替换题目 ID、来源讲义、锚点与目标。

~~~json
{
  "id": "window-memory", "lecture": "intro", "anchor": "example",
  "scope": "standalone", "targets": ["observe"],
  "prompt": "窗上有几颗水滴。凭记忆写一句话，解释为什么还不能断定昨夜下过雨。",
  "parts": [{
    "kind": "recall", "target": "observe", "label": "先写解释，再和参考写法对照",
    "reference": "水滴是我看见的。它们也可能是擦窗时留下的，还需要其他证据才能确定下过雨。",
    "reason": "可以举别的例子。核对自己的解释有没有区分看到的现象和可能的原因。"
  }],
  "hint": "想想除了下雨，还有什么会在窗上留下水滴。",
  "explanation": "观察可以支持多个解释。先保留可能性，再寻找能区分它们的证据。"
}
~~~

省略 `criteria` 表示独立回忆。读者先写，再查看参考内容，不必给自己打分。把下列断言写入 `notes/tests.json`，已有 `parts` 时只追加数组中的一项。运行 `lectio test notes` 核对活动种类和参考原文。断言不判断读者写了什么。

~~~json
{
  "parts": [{
    "question": "window-memory", "part": 0,
    "expected": {
      "kind": "recall",
      "reference": "水滴是我看见的。它们也可能是擦窗时留下的，还需要其他证据才能确定下过雨。"
    }
  }]
}
~~~

若还想让读者逐项核对并选择整体自评档位，增加 `criteria` 数组，写 1 至 8 条要点。这样会使用原有的回忆卡，断言沿用 `{"reference":"参考原文","criteria":["要点原文"]}`。`flashcard` 配方一直需要要点。空数组不能代替省略字段。

两种回忆都要单独成题，按提交时机确认，不能用于考试。只在原处作答时用 `scope: "inline"`，在同一讲义段落的 MDX 写入 `<Activity question="window-memory" record={true} />`，提前说明将记录的内容。试答时在写到一半退出，重开后检查草稿和参考内容的可见状态。

把要回忆的原句和题面隔开。可以在下一小节延迟回忆，也可以换一个场景，让读者从记忆提取规则再举例。独立回忆在自由练习中同样先写再对照，不能把参考答案放进题干或提示里。
