#!/usr/bin/env python3
"""验证 Lectio 令牌转换、错误诊断和只读检查。"""
import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import Mock

generator = runpy.run_path(str(Path(__file__).with_name("design-tokens.py")))
compile_tokens = generator["compile_tokens"]
generate = generator["generate"]
source = generator["SOURCE"]


class DesignTokensTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = json.loads(source.read_text(encoding="utf-8"))
        cls.tokens = compile_tokens(cls.root)

    def test_aliases_and_numeric_keys(self):
        tokens = self.tokens
        self.assertEqual(tokens["component"]["button"]["gap"], tokens["space"]["8"])
        self.assertEqual(tokens["motion"]["release"], tokens["motion"]["fast"])
        self.assertEqual(tokens["motion"]["reduced"], 0)
        self.assertNotIn("$description", tokens)
        self.assertIn("    8: 8,", generator["render"](self.root))

    def test_typography(self):
        family = ", ".join(self.root["font"]["sans"]["$value"])
        self.assertEqual(self.tokens["font"]["sans"], family)
        self.assertEqual(self.tokens["type"]["regular"]["body"], {
            "fontFamily": family, "fontSize": 17, "fontWeight": 400,
            "lineHeight": 32, "letterSpacing": 0,
        })

    def test_colors_and_shadows(self):
        for group in ("color", "shadow"):
            self.assertEqual(self.tokens[group]["light"].keys(), self.tokens[group]["dark"].keys())
        self.assertEqual(self.tokens["color"]["light"]["canvas"], "#FFFFFF")
        self.assertEqual(self.tokens["shadow"]["light"]["menu"], "0px 4px 16px -4px #12192924")
        self.assertTrue(self.tokens["shadow"]["dark"]["none"].endswith("00"))

    def test_fifo_soft_shadows_and_ink_contrast(self):
        def luminance(color):
            def linear(n):
                c = n / 255
                return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

            rgb = bytes.fromhex(color[1:])
            return sum(w * linear(n) for w, n in zip((0.2126, 0.7152, 0.0722), rgb))

        fifo = self.tokens["fifo"]
        self.assertNotIn("highlight", fifo)
        for theme in ("light", "dark"):
            self.assertNotIn("inset", fifo["paper"][theme]["shadow"])
            for layer in self.root["fifo"]["paper"][theme]["shadow"]["$value"]:
                self.assertGreater(layer["blur"]["value"], 0)
        pages = fifo["pages"]
        self.assertEqual(set(pages), set("12345"))
        for paper, ink in (("paper", "ink"), ("darkPaper", "darkInk")):
            self.assertEqual(len({p[paper] for p in pages.values()}), len(pages))
            for page, colors in pages.items():
                with self.subTest(page=page, theme=paper):
                    self.assertEqual(set(colors), {"paper", "ink", "darkPaper", "darkInk"})
                    low, high = sorted(map(luminance, (colors[paper], colors[ink])))
                    self.assertGreaterEqual((high + 0.05) / (low + 0.05), 4.5)

    def test_pilot_depth_is_neutral_and_steps_up(self):
        for theme, levels in self.root["pilot"]["shadow"].items():
            reach = []
            for name in ("rest", "lift", "float"):
                layers = levels[name]["$value"]
                self.assertTrue(all(layer["color"]["components"] == [0, 0, 0] for layer in layers), (theme, name))
                reach.append(max(layer["blur"]["value"] for layer in layers))
            self.assertLess(reach[0], reach[1], theme)
            self.assertLess(reach[0], reach[2], theme)

    def test_pilot_layers_keep_direction_and_contrast(self):
        def rgba(color):
            raw = bytes.fromhex(color[1:])
            return raw[:3], (raw[3] / 255 if len(raw) > 3 else 1)

        def over(below, *layers):
            result = rgba(below)[0]
            for layer in layers:
                rgb, a = rgba(layer)
                result = tuple(x * (1 - a) + y * a for x, y in zip(result, rgb))
            return result

        def luminance(rgb):
            def linear(n):
                c = n / 255
                return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
            return sum(w * linear(n) for w, n in zip((0.2126, 0.7152, 0.0722), rgb))

        def contrast(a, b):
            low, high = sorted((luminance(a), luminance(b)))
            return (high + 0.05) / (low + 0.05)

        for theme in ("light", "dark"):
            c = {**self.tokens["color"][theme], **self.tokens["pilot"]["color"][theme]}
            solid = ["canvas", "sidebar", "experiment", "tile", "floating"]
            for base in solid:
                rest = over(c[base])
                well = over(c[base], c["well"])
                self.assertLess(luminance(well), luminance(rest))
                for surface, layers in ((rest, ()), (well, (c["well"],))):
                    hover = over(c[base], *layers, c["hover"])
                    pressed = over(c[base], *layers, c["pressed"])
                    order = [luminance(x) for x in (surface, hover, pressed)]
                    self.assertEqual(order, sorted(order, reverse=theme == "light"))
                    for state, on in zip(("rest", "hover", "pressed"), (surface, hover, pressed)):
                        with self.subTest(theme=theme, base=base, state=state, layers=len(layers)):
                            self.assertGreaterEqual(contrast(rgba(c["secondary"])[0], on), 4.5)
                with self.subTest(theme=theme, outline=base):
                    self.assertGreaterEqual(contrast(rgba(c["outline"])[0], rest), 3)

    def test_broken_references(self):
        for target, reason in (("missing", "找不到令牌"), ("b", "循环引用")):
            with self.subTest(target=target), self.assertRaisesRegex(ValueError, reason):
                compile_tokens({
                    "a": {"$type": "number", "$value": "{" + target + "}"},
                    "b": {"$type": "number", "$value": "{a}"},
                })

    def test_invalid_values_report_path(self):
        for kind, value in (
            ("dimension", {"unit": "em", "value": 16}),
            ("duration", {"unit": "px", "value": 20}),
            ("number", True),
            ("color", {"colorSpace": "srgb", "components": [0, 0, 0], "hex": "#FFFFFF"}),
            ("unknown", 1),
        ):
            with self.subTest(kind=kind), self.assertRaisesRegex(ValueError, "group.bad"):
                compile_tokens({"group": {"bad": {"$type": kind, "$value": value}}})

    def test_check_fails_without_writing_missing_or_stale_output(self):
        for exists in (False, True):
            output = Mock()
            output.is_file.return_value = exists
            output.read_bytes.return_value = b"stale"
            with self.subTest(exists=exists), self.assertRaisesRegex(ValueError, "生成文件"):
                generate(source, output, check=True)
            output.parent.mkdir.assert_not_called()
            output.write_bytes.assert_not_called()

    def test_generated_file_matches_source(self):
        generate(source, generator["OUTPUT"], check=True)


if __name__ == "__main__":
    unittest.main()
