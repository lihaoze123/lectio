#!/usr/bin/env python3
"""检查 Markdown 里的本地链接和标题锚点。"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def anchors(path):
    found = set()
    for title in re.findall(r"^#+ (.+)$", path.read_text(encoding="utf-8"), re.M):
        title = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", title).strip().lower()
        found.add(re.sub(r"[^\w\- ]", "", title).replace(" ", "-"))
    return found


names = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z", "*.md"], cwd=ROOT,
                       check=True, capture_output=True, text=True).stdout.split("\0")
bad = []
for name in filter(None, names):
    path = ROOT / name
    if not path.exists():
        continue
    text = re.sub(r"^(```|~~~).*?^\1", "", path.read_text(encoding="utf-8"), flags=re.M | re.S)
    for link in re.findall(r"\]\(([^)\s]+)\)", re.sub(r"`[^`\n]*`", "", text)):
        if re.match(r"[a-z]+:", link):
            continue
        file, _, anchor = link.partition("#")
        target = (path.parent / file).resolve() if file else path
        if not target.exists():
            bad.append(f"{name}　{link}　文件不存在")
        elif anchor and target.suffix == ".md" and anchor.lower() not in anchors(target):
            bad.append(f"{name}　{link}　没有这个标题")
if bad:
    sys.exit("\n".join(bad))
