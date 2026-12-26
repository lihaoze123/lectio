"""Print notices for the CLI dependency closure from locked Cargo metadata on stdin."""
import json
from pathlib import Path
import sys

metadata = json.load(sys.stdin)
packages = {p["id"]: p for p in metadata["packages"]}
nodes = {n["id"]: n for n in metadata["resolve"]["nodes"]}
pending = [p["id"] for p in packages.values() if p["name"] == "lectio" and not p["source"]]
seen = set()
while pending:
    package_id = pending.pop()
    if package_id in seen:
        continue
    seen.add(package_id)
    pending.extend(dep["pkg"] for dep in nodes[package_id]["deps"]
                   if any(k["kind"] != "dev" for k in dep["dep_kinds"]))

print("Lectio CLI 第三方组件和许可（含构建依赖）\n")
for p in sorted((packages[key] for key in seen), key=lambda p: (p["name"], p["version"])):
    if not p["source"]:
        continue
    print("=" * 72, p["name"], p["version"], p["license"], p["repository"] or "", sep="\n")
    root = Path(p["manifest_path"]).parent
    files = sorted(f for f in root.iterdir() if f.is_file() and
                   f.name.lower().startswith(("licen", "copying", "notice", "unlicen")))
    if not files:
        sys.exit(f"缺少许可证文本，请核对 {p['name']}")
    for entry in files:
        print("\n", entry.name, "\n", entry.read_text("utf-8"), sep="")
