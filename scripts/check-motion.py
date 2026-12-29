#!/usr/bin/env python3
"""检查动效时长、曲线和弹簧只写在 motion.ts，组件只选用类别。"""
import re
import sys
from pathlib import Path

READER = Path(__file__).resolve().parents[1] / "apps/reader"
SKIP = {"motion.ts", "tokens.generated.ts"}
# 只有能拖动后松手的对象可以回弹。
LOOSE = {"kit.tsx", "link.tsx", "choose.tsx"}
# 只有判对的那一项会跳，只有学完的那一步和一轮的结果会弹。
RIGHT = {"choice.tsx", "choose.tsx", "blocks.tsx", "kit.tsx"}
DONE = {"map.tsx", "blocks.tsx"}
RULES = [
    (r"\bt\.(?:pilot\.)?motion\b", "直接读取动效令牌"),
    (r"\.spring\(", "自写弹簧"),
    (r"\b(?:transitionDuration|animationDuration|transitionDelay|duration|delay)\s*:\s*[\"'`]?\d*[1-9]", "自写时长"),
    (r"\b(?:easing|transitionTimingFunction)\s*:\s*(?!\"ease-out\")\S", "自写曲线"),
    (r"\b(?:duration|delay|animate)-[\w\[(]", "用类名自写动效"),
    (r"\.(?:timing|keyframes)\([^;]*?\{\s*(?:duration|easing|delay)\b", "自写动画参数"),
]


def problems(name, text):
    found = []
    rules = list(RULES)
    if name not in LOOSE:
        rules.append((r"\bsettle\(", "“落定”只用于拖动后松手的对象"))
    if name not in RIGHT:
        rules.append((r"\brejoice\(", "“答对”只用于判对的那一项"))
    if name not in DONE:
        rules.append((r"(?<!\.)\b(?:pop|sprout|grow)\(", "“完成”只用于学完一步和一轮的结果"))
    for pattern, reason in rules:
        for match in re.finditer(pattern, text):
            found.append((text.count("\n", 0, match.start()) + 1, reason))
    return sorted(set(found))


def main():
    files = [
        path
        for folder in ("src/ui/design", "playground", "page")
        for path in sorted((READER / folder).rglob("*.ts*"))
        if path.name not in SKIP and ".nsh" not in path.parts
    ]
    if not files:
        sys.exit("没有找到要检查的组件")
    failed = False
    for path in files:
        for line, reason in problems(path.name, path.read_text(encoding="utf-8")):
            failed = True
            print(f"{path.relative_to(READER)}:{line}　{reason}，请改用 src/ui/design/motion.ts", file=sys.stderr)
    if failed:
        sys.exit(1)


# 检查器自身要能认出违规写法。
for name, bad in [
    ("a.tsx", "transitionDuration: 120"),
    ("a.tsx", "x.spring(0, {})"),
    ("a.tsx", "void settle(x, 0)"),
    ("dock.tsx", "rejoice(on, 4)"),
    ("dock.tsx", "pop(scale, 0.1)"),
    ("a.tsx", "t.motion.fast"),
    ("a.tsx", "x.timing(0, { duration: n })"),
    ("a.tsx", 'class="duration-150"'),
]:
    assert problems(name, bad), bad
for name, good in [("kit.tsx", "void settle(x, 0)"), ("a.tsx", "transitionDuration: respond()"), ("a.tsx", "glide(x, 0)")]:
    assert not problems(name, good), good

if __name__ == "__main__":
    main()
