# 让读者报告自己的把握

`self-assess` 只问读者此刻对一项具体任务有多大把握。让同一档位在不同题里始终代表相近的程度。读者可以诚实选择低档，无需猜作者偏好的答案。

在 `lectio init notes --minimal` 创建的观察课里，把下面的题目加入 `notes/book.json` 顶层的 `questions` 数组，缺少数组时先建一个。其他课程请换成当前讲义、锚点、目标和题目 ID。

~~~json
{
  "id": "listen-confidence", "lecture": "intro", "anchor": "example",
  "scope": "standalone", "targets": ["observe"],
  "prompt": "听到两声铃响，你猜是同学骑车经过。你能向同桌解释哪部分是直接观察、哪部分需要核实吗？",
  "parts": [{
    "kind": "self-assess", "target": "observe", "label": "选择你现在的把握程度",
    "labels": ["还分不清", "能分开，解释有困难", "能分开并举例说明"],
    "reason": "想想最让你犹豫的那句话，下次可以专门练它。"
  }],
  "hint": "先在心里向同桌讲一遍。",
  "explanation": "可以用这次自评决定是否再看例子。日后重新练习时，把握程度也可能变化。"
}
~~~

省略 `labels` 时使用宿主默认文案。自定义时从低到高写三条互异、可见的单行文字，每条最多 512 字。保持简短，不要把参考答案、分数或正确下标写进这一项。

下列断言写在 `notes/tests.json`，已有 `parts` 时只追加对应项。执行 `lectio test notes`，核对三个档位的顺序和文案。使用默认文案时，`expected` 只写 `{"kind":"self-assess"}`。

~~~json
{
  "parts": [{
    "question": "listen-confidence", "part": 0,
    "expected": {
      "kind": "self-assess",
      "labels": ["还分不清", "能分开，解释有困难", "能分开并举例说明"]
    }
  }]
}
~~~

只允许单独成题，采用 `submit`，不能加入考试。用 `<Activity question="listen-confidence" record={true} />` 在来源段落记录自评时，先说明提交后保留所选档位。试答时改选一次，核对最终记录的来源为自评。选最高档也不能代替客观作答。
