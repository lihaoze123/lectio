#!/usr/bin/env python3
"""将 Lectio 的 DTCG 令牌转换为 NSH 可直接使用的只读常量。"""
import argparse
import json
import math
import re
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/design/lectio.tokens.json"
OUTPUT = ROOT / "apps/reader/src/ui/design/tokens.generated.ts"
query = runpy.run_path(str(ROOT / "skills/frontend-design/scripts/tokens.py"))["query"]


def number(value):
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError(f"需要有限数值，收到 {value!r}")
    return value


def measure(value, unit="px"):
    if not isinstance(value, dict) or value.get("unit") != unit:
        raise ValueError(f"需要 {unit} 单位，收到 {value!r}")
    return number(value["value"])


def font_stack(value):
    names = [value] if isinstance(value, str) else value
    if not isinstance(names, list) or not names or not all(
        isinstance(name, str) and name.strip() for name in names
    ):
        raise ValueError("字体栈必须包含有效的字体名称")
    return ", ".join(names)


def channel(value):
    if not 0 <= number(value) <= 1:
        raise ValueError("sRGB 分量和透明度必须在 0 到 1 之间")
    return f"{math.floor(value * 255 + 0.5):02X}"


def color(value):
    if value["colorSpace"] != "srgb" or len(value["components"]) != 3:
        raise ValueError("仅支持 sRGB 三分量颜色")
    rgb = "#" + "".join(map(channel, value["components"]))
    if "hex" in value and value["hex"].upper() != rgb:
        raise ValueError(f"hex 与 components 不一致，应为 {rgb}")
    alpha = channel(value.get("alpha", 1))
    return rgb if alpha == "FF" else rgb + alpha


def shadow(layer):
    lengths = [measure(layer[k]) for k in ("offsetX", "offsetY", "blur", "spread")]
    prefix = "inset " if layer.get("inset") else ""
    return prefix + " ".join(f"{n}px" for n in lengths) + " " + color(layer["color"])


def convert(kind, value):
    if kind == "dimension":
        return measure(value)
    if kind == "duration":
        return measure(value, "ms")
    if kind in ("number", "fontWeight"):
        return number(value)
    if kind == "fontFamily":
        return font_stack(value)
    if kind == "color":
        return color(value)
    if kind == "shadow":
        layers = value if isinstance(value, list) else [value]
        return ", ".join(map(shadow, layers))
    if kind == "typography":
        size = measure(value["fontSize"])
        return {
            "fontFamily": font_stack(value["fontFamily"]),
            "fontSize": size,
            "fontWeight": number(value["fontWeight"]),
            "lineHeight": math.floor(size * number(value["lineHeight"]) + 0.5),
            "letterSpacing": measure(value["letterSpacing"]),
        }
    raise ValueError(f"不支持的令牌类型 {kind!r}")


def compile_tokens(root):
    keys = [key for key in root if not key.startswith("$")]
    result = {}
    for path, value in query(root, keys).items():
        source, dest = root, result
        kind = root.get("$type")
        parts = path.split(".")
        for name in parts:
            source = source[name]
            kind = source.get("$type", kind)
        for group in parts[:-1]:
            dest = dest.setdefault(group, {})
        try:
            dest[parts[-1]] = convert(kind, value)
        except (KeyError, TypeError, ValueError, AttributeError) as error:
            raise ValueError(f"{path} 令牌错误，{error}") from error
    return result


def render(root):
    body = json.dumps(compile_tokens(root), ensure_ascii=False, indent=2)
    # 保留数字键的 TypeScript 字面量类型，便于以 keyof typeof tokens.space 约束参数。
    body = re.sub(r'^( +)"(0|[1-9][0-9]*)":', r"\1\2:", body, flags=re.MULTILINE)
    return (
        "// 由 python3 scripts/design-tokens.py 从 docs/design/lectio.tokens.json 生成，请勿手改。\n"
        f"export const tokens = {body} as const;\n"
    )


def generate(source, output, check):
    content = render(json.loads(source.read_text(encoding="utf-8"))).encode("utf-8")
    if output.is_file() and output.read_bytes() == content:
        return
    if check:
        raise ValueError("生成文件缺失或与令牌不一致，请运行 python3 scripts/design-tokens.py")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(content)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="仅检查生成文件是否与令牌一致")
    args = parser.parse_args()
    try:
        generate(SOURCE, OUTPUT, args.check)
    except (OSError, ValueError) as error:
        parser.error(str(error))
