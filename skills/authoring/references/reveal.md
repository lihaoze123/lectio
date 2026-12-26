# 主动打开一份参考内容

`reveal` 适合让读者先想一想，再自行决定何时打开提示性的范例。题干要足以支撑思考，`reference` 写需要读者主动查看的内容。若想保留打开前写下的回答，改用[回忆](recall.md)。

用 `lectio init notes --minimal` 创建观察课。在 `notes/book.json` 顶层的 `questions` 数组中加入此题，缺少数组时先建一个。改编时同步修改讲义、锚点、目标和题目 ID。

~~~json
{
  "id": "corridor-example", "lecture": "intro", "anchor": "example",
  "scope": "standalone", "targets": ["observe"],
  "prompt": "你听见走廊里的脚步声越来越近，没看见来人。笔记写着“老师走过来了”。先想想怎么改写，再看一份示范。",
  "parts": [{
    "kind": "reveal", "target": "observe", "label": "打开改写示例",
    "reference": "走廊里传来脚步声，声音越来越近。我还没看见来人。",
    "reason": "示范里保留了声音的变化，暂时不写来人的身份。"
  }],
  "hint": "试着只写耳朵听得到的事。",
  "explanation": "判断是谁还需要别的依据。先留下可以复核的观察，以后再补充。"
}
~~~

把以下内容写在 `notes/tests.json`，已有 `parts` 时只追加对应断言。运行 `lectio test notes`。核对活动种类，可以防止同一参考文字在编辑时被误改成要求书写的回忆题。

~~~json
{
  "parts": [{
    "question": "corridor-example", "part": 0,
    "target": "observe", "label": "打开改写示例",
    "expected": {
      "kind": "reveal",
      "reference": "走廊里传来脚步声，声音越来越近。我还没看见来人。"
    }
  }]
}
~~~

独立成题，省略 `timing` 或写 `submit`，不能用于考试。原位使用时在对应 MDX 段落插入 `<Activity question="corridor-example" record={true} />`，提前说明将记录查阅情况。反复收起与重开范例时，检查查阅事实仍保留，且不会产生客观答对记录。

打开或收起范例也不会产生错题。不要用 `reveal` 作为 `review.missed`，否则末题始终按原计划出现。收到 `INACTIVE_REVIEW` 时，若想保留错后巩固，可先安排一道选择事实或猜测的客观题。
