#!/usr/bin/env python3
"""检查三件事：动效只写在 motion.ts，控件只写在 src/ui/design，界面文字只写在 locales。"""
import re
import sys
from pathlib import Path

READER = Path(__file__).resolve().parents[1] / "apps/reader"
SKIP = {"motion.ts", "tokens.generated.ts"}
# 只有能拖动后松手的对象可以回弹。
LOOSE = {"piece.tsx", "link.tsx", "choose.tsx"}
# 只有判对的那一项会跳，只有学完的那一步和一轮的结果会弹。
RIGHT = {"choice.tsx", "option.tsx", "blocks.tsx", "piece.tsx"}
DONE = {"map.tsx", "blocks.tsx"}
RULES = [
    (r"\bt\.(?:pilot\.)?motion\b", "直接读取动效令牌"),
    (r"\.spring\(", "自写弹簧"),
    (r"\b(?:transitionDuration|animationDuration|transitionDelay|duration|delay)\s*:\s*[\"'`]?\d*[1-9]", "自写时长"),
    (r"\b(?:easing|transitionTimingFunction)\s*:\s*(?!\"ease-out\")\S", "自写曲线"),
    (r"\b(?:duration|delay|animate)-[\w\[(]", "用类名自写动效"),
    (r"\.(?:timing|keyframes)\([^;]*?\{\s*(?:duration|easing|delay)\b", "自写动画参数"),
]

# 页面和教具不碰底层控件，也不自己决定悬停和按下的样子。只有排版用的 TextView 例外。
PLAIN = {"TextView"}
OWN = [
    (r"\bHaptics\b", "自写震动，请用 feel.ts"),
    (r"\b(?:hoverStyle|activeStyle)=", "自定悬停或按下的样子"),
    (r"(?<![\w-])(?:hover|active):[a-z]", "用类名自定悬停或按下的样子"),
    (r"role=[\"{'\s]*(?:button|checkbox|switch|slider|tab|menuitem)\b", "用普通视图拼控件"),
]

# 界面文字写在 locales/，按名字取。这些文件里的中文是样张内容、给作者看的提示，或认字用的规则。notation.ts 是给读屏念公式的，只有中文一套。
WORDS = ("src/ui/design", "src/flow", "src/compose", "src/content", "playground/flow", "playground/compose", "playground/content")
SAMPLES = {"samples.ts", "find.ts", "index.tsx", "check.ts", "fifo.tsx", "samples.tsx", "toolbar.tsx", "navigation.tsx", "theme.ts", "lines.ts", "notation.ts"}


def words(text):
    bare = re.sub(r"/\*.*?\*/", lambda m: "\n" * m[0].count("\n"), text, flags=re.S)
    bare = re.sub(r"(?m)(?<![:\"'])//.*$", "", bare).replace('"中文"', "")
    return [bare.count("\n", 0, m.start()) + 1 for m in re.finditer(r"[\u4e00-\u9fff]+", bare)]


def controls(text):
    found = [(text.count("\n", 0, m.start()) + 1, reason) for pattern, reason in OWN for m in re.finditer(pattern, text)]
    for m in re.finditer(r'import\s*\{([^}]*)\}\s*from\s*"nsh/base"', text):
        names = [n.strip() for n in m[1].split(",")]
        bare = [n for n in names if n and not n.startswith("type ") and n not in PLAIN]
        if bare:
            found.append((text.count("\n", 0, m.start()) + 1, "直接用底层的 " + "、".join(bare)))
    return sorted(found)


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
        for folder in ("src/ui/design", "src/flow", "src/compose", "src/content", "src/primitives", "playground", "page")
        for path in sorted((READER / folder).rglob("*.ts*"))
        if path.name not in SKIP and ".nsh" not in path.parts
    ]
    if not files:
        sys.exit("没有找到要检查的组件")
    failed = False
    for path in files:
        if "ui" not in path.relative_to(READER).parts:
            for line, reason in controls(path.read_text(encoding="utf-8")):
                failed = True
                print(f"{path.relative_to(READER)}:{line}　{reason}，请改用 src/ui/design 里的控件，见 DESIGN.md“控件”", file=sys.stderr)
        folder = str(path.relative_to(READER).parent)
        if folder in WORDS and path.name not in SAMPLES and "generated" not in path.name:
            for line in words(path.read_text(encoding="utf-8")):
                failed = True
                print(f"{path.relative_to(READER)}:{line}　写死了界面文字，请收进 locales/，用 src/ui/words.ts 取", file=sys.stderr)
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
for name, good in [("piece.tsx", "void settle(x, 0)"), ("a.tsx", "transitionDuration: respond()"), ("a.tsx", "glide(x, 0)")]:
    assert not problems(name, good), good
for bad in ['Haptics.impact("light")', 'import { Button, TextView } from "nsh/base";', "<View hoverStyle={{}} />", '<View role="button" />', 'class="p-2 hover:bg-muted"']:
    assert controls(bad), bad
for good in ['import { TextView, type InputRef } from "nsh/base";', '<View role="image" />', "const hover = () => 1;"]:
    assert not controls(good), good

assert words('label="检查"') == [1] and not words("// 检查\n/* 检查 */ x")

if __name__ == "__main__":
    main()
