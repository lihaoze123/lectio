#!/usr/bin/env python3
"""应用用到的开源项目和许可全文，写进 apps/reader/ext/lesson-native/licenses.json。

在 nix develop 里运行，换了依赖以后重跑。清单由 Cargo 给出，包括 NSH 在各个系统上的运行时、
自己的原生模块和 lectio，不含只在编译时用的。加 --check 只核对，不改文件。
"""
import hashlib, json, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps/reader/ext/lesson-native/licenses.json"
NSH = "=0.11.0"
NAMES = re.compile(r"(licen[cs]e|copying|notice|unlicense|ofl)", re.I)
MIT = """Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE."""

ZERO = """Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE."""
# 没带全文，但同一个仓库的另一个包带了。
SAME = {"alloc-stdlib": "alloc-no-stdlib"}


def linked(folder, target, *options):
    """一个工程在一个平台上真正链接进去的包。"""
    meta = json.loads(subprocess.run(
        ["cargo", "metadata", "--format-version", "1", "--filter-platform", target, *options],
        cwd=folder, check=True, capture_output=True, text=True).stdout)
    by_id = {p["id"]: p for p in meta["packages"]}
    nodes = {n["id"]: n for n in meta["resolve"]["nodes"]}
    todo, seen, found = [meta["resolve"]["root"]], set(), {}
    while todo:
        at = todo.pop()
        if at in seen:
            continue
        seen.add(at)
        macro = any("proc-macro" in t["kind"] for t in by_id[at]["targets"])
        if by_id[at]["source"] and not macro:
            found[at] = by_id[at]
        if not macro:
            todo += [d["pkg"] for d in nodes[at]["deps"] if any(k["kind"] is None for k in d["dep_kinds"])]
    return found


def packages():
    """版本以提交的两份锁为准，不然依赖一出新版，清单就变。"""
    desktop = ["x86_64-unknown-linux-gnu", "x86_64-pc-windows-msvc", "aarch64-apple-darwin"]
    found = {}
    for target in desktop:
        found |= linked(ROOT / "crates/press", target, "--locked")
    with tempfile.TemporaryDirectory() as temp:
        temp = Path(temp)
        (temp / "src").mkdir()
        (temp / "src/lib.rs").touch()
        (temp / "Cargo.lock").write_text((ROOT / "apps/reader/native.lock").read_text())
        (temp / "Cargo.toml").write_text(f"""
[package]
name = "all"
version = "0.0.0"
edition = "2024"
[workspace]
[dependencies]
nsh-base = "{NSH}"
lesson-native = {{ path = "{ROOT}/apps/reader/ext/lesson-native" }}
[target.'cfg(target_os = "linux")'.dependencies]
nsh-linux-app = "{NSH}"
[target.'cfg(target_os = "android")'.dependencies]
nsh-platform-android = "{NSH}"
[target.'cfg(windows)'.dependencies]
nsh-windows-app = "{NSH}"
[target.'cfg(target_os = "macos")'.dependencies]
nsh-macos-app = "{NSH}"
[target.'cfg(target_os = "ios")'.dependencies]
nsh-ios-app = "{NSH}"
""")
        for target in (*desktop, "aarch64-linux-android", "aarch64-apple-ios"):
            found |= linked(temp, target)
    return list(found.values())


def clean(text):
    return "\n".join(line.rstrip() for line in text.replace("\r\n", "\n").strip().split("\n"))


def main():
    texts, order, works, lacking = {}, [], {}, []

    def put(text):
        key = hashlib.sha256(re.sub(r"\s+", " ", text).encode()).hexdigest()
        if key not in texts:
            texts[key] = len(order)
            order.append(text)
        return texts[key]

    # 有些包没带全文。
    apache, nsh = (clean((ROOT / "docs/licenses" / f).read_text()) for f in ("Apache-2.0.txt", "NSH.txt"))

    def add(name, license, found):
        kind, held = works.setdefault(name, (license, []))
        held += [n for n in map(put, found) if n not in held]

    everything = packages()
    roots = {p["name"]: Path(p["manifest_path"]).parent for p in everything}
    for p in sorted(everything, key=lambda p: (p["name"].lower(), p["version"])):
        root = roots[SAME[p["name"]]] if p["name"] in SAME else Path(p["manifest_path"]).parent
        license = (p["license"] or "").replace("/", " OR ").replace("  ", " ")
        # 自带的 C 源码另有一份，也在包里。
        files = sorted(f for f in root.rglob("*") if f.is_file() and NAMES.search(f.name)
                       and f.suffix.lower() in ("", ".txt", ".md", ".mit", ".apache") and f.stat().st_size < 200_000)
        found = [clean(f.read_text(errors="replace")) for f in files]
        if not any(f.parent == root for f in files):
            if "Apache-2.0" in license:
                found.append(nsh if p["name"].startswith("nsh-") else apache)
            elif "MIT" in license or "0BSD" in license:
                who = ", ".join(re.sub(r"\s*<.*?>", "", a) for a in p["authors"]) or f"the {p['name']} authors"
                title, body = ("MIT License", MIT) if "MIT" in license else ("Zero-Clause BSD", ZERO)
                found.append(f"{title}\n\nCopyright (c) {who}\n\n{body}")
            else:
                lacking.append(f"{p['name']} {license}")
        add(p["name"], license, found)
    add("Lectio", "Apache-2.0", [clean((ROOT / "LICENSE").read_text())])
    fonts = ROOT / "apps/reader/src/ui/design/fonts/OFL.txt"
    add("Geist, Geist Mono", "OFL-1.1", [clean(fonts.read_text())])
    # 桌面版导出 PDF 用，见 flake.nix 的 print-fonts。
    adobe = "Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'\n\n"
    text = fonts.read_text()
    add("Noto Sans CJK SC", "OFL-1.1", [clean(adobe + text[text.index("This Font Software is licensed"):])])
    preact = ROOT / "packages/compiler/node_modules/preact/LICENSE"
    add("preact", "MIT", [clean(preact.read_text())])
    if lacking:
        sys.exit("找不到许可全文：" + "、".join(lacking))
    data = {"texts": order, "works": [[n, l, t] for n, (l, t) in sorted(works.items(), key=lambda w: w[0].lower())]}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            sys.exit("许可清单过期了，请运行 scripts/build-licenses.py")
    else:
        OUT.write_text(text)
    print(f"{len(works)} 个项目，{len(order)} 份全文，{len(text.encode()) / 1e6:.1f} MB")


main()
