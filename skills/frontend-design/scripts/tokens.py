"""Query selected DTCG keys, resolving simple {path} aliases within one file."""
import argparse
import json
from pathlib import Path


def query(root, paths):
    def lookup(key):
        node = root
        for part in key.split("."):
            if not isinstance(node, dict) or part.startswith("$") or part not in node:
                raise ValueError(f"找不到令牌 {key}")
            node = node[part]
        return node

    def resolve(value, stack):
        if isinstance(value, str) and value.startswith("{") and value.endswith("}"):
            key = value[1:-1]
            if key in stack:
                raise ValueError("循环引用 " + " → ".join((*stack, key)))
            target = lookup(key)
            if not isinstance(target, dict) or "$value" not in target:
                raise ValueError(f"引用目标不是令牌 {key}")
            return resolve(target["$value"], (*stack, key))
        if isinstance(value, dict):
            return {k: resolve(v, stack) for k, v in value.items()}
        if isinstance(value, list):
            return [resolve(v, stack) for v in value]
        return value

    def collect(node, key):
        if not isinstance(node, dict):
            raise ValueError(f"不支持的令牌格式 {key}")
        if "$value" in node:
            result[key] = resolve(node["$value"], (key,))
            return
        for name, child in node.items():
            if not name.startswith("$"):
                collect(child, f"{key}.{name}")

    result = {}
    for path in paths:
        collect(lookup(path), path)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="只输出指定的令牌或组，解析单文件内的 {path} 引用。")
    parser.add_argument("file", type=Path)
    parser.add_argument("keys", nargs="+")
    args = parser.parse_args()
    try:
        values = query(json.loads(args.file.read_text(encoding="utf-8")), args.keys)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    for name, value in values.items():
        print(name, json.dumps(value, ensure_ascii=False, separators=(",", ":")))
