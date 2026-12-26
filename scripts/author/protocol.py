"""Stage the offline interchange reference and only explicitly public fixtures."""
from pathlib import Path
import re
from shutil import copyfile
import sys

out = Path(sys.argv[1]) / "protocol"
samples = out / "fixtures"
samples.mkdir(parents=True)
copyfile("schemas/package.schema.json", out / "package.schema.json")
for name in ["intro.json", "complete.json", "invalid-target.json", "invalid-formula.json",
             "cases.json", "tex-commands.txt"]:
    source = Path("crates/protocol/tests/fixtures") / name
    copyfile(source, samples / name)


def link(match):
    label, url = match.groups()
    if url.startswith(("#", "http://", "https://")):
        return match.group()
    name = Path(url).name
    dest = (out if name == "package.schema.json" else samples) / name
    return f"[{label}]({dest.relative_to(out)})" if dest.is_file() else label


doc = Path("docs/protocol/PACKAGE.md").read_text(encoding="utf-8")
doc = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", link, doc)
doc = doc.replace("crates/protocol/tests/fixtures", "protocol/fixtures")
doc = doc.replace(
    "可在仓库根目录运行以下命令。构建作者工具需要项目环境，使用已构建的 `lectio` 时可直接从复制样本这一步开始。",
    "在作者工具的发行目录打开终端，运行以下命令。",
)
doc = doc.replace(
    'nix develop\ncargo build --locked -p lectio\nexport PATH="$PWD/target/debug:$PATH"',
    'export PATH="$PWD:$PATH"',
)
doc = doc.replace("下面从仓库根运行，若已复制请将 `samples` 改为样本目录。", "请继续在同一终端和发行目录运行。")
(out / "PACKAGE.md").write_text(doc, encoding="utf-8")
