import { expect, open, test } from "nsh/test";
import type { Block, Book } from "../../src/learning/content";
import { layoutSource, quantity } from "../../src/learning/quantity";

const probability = "\\text{概率}=\\left(\\frac{1}{2}\\right)^n";
const indexed = "\\text{实测}_{i+1}=\\text{实测}_i+1";
const volume = "\\text{体积}=\\frac{1}{3}\\pi \\text{半径}^2\\text{高}";
const distance = "\\text{距离}=\\sqrt{\\left(a-b\\right)^2+(c-d)^2}";
const vector = "\\text{路径}=\\vec{v}_i";
const unsupported = "\\text{路径}=\\unknown{v}_i";

test("中文概率的指数附在整个分式外，伸缩定界符和普通括号保持同样的作用范围", () => {
  const result = quantity(probability);
  expect(result?.source).toBe(probability);
  expect(result?.nodes).toEqual(quantity("\\text{概率}=(\\frac{1}{2})^n")?.nodes);
  expect(result?.text).toBe("概率 = (1 ÷ 2)ⁿ");
  expect(quantity(distance)?.text).toBe("距离 = √((a − b)² + (c − d)²)");
  expect(quantity("\\text{长度}=\\sqrt[3]{\\text{体积}}")?.text).toBe("长度 = ∛(体积)");
  expect(quantity("\\text{组合}=\\binom{n}{k}")?.text).toBe("组合 = 组合(n, k)");
  expect(quantity("\\text{条件概率}=P(\\text{乙}\\mid \\text{甲})")?.text).toBe("条件概率 = P(乙 ∣ 甲)");
  expect(quantity("P(甲\\cap乙)=P(甲)P(乙)")?.text).toBe("P(甲 ∩ 乙) = P(甲)P(乙)");
  expect(quantity("\\text{集合}=\\{\\text{甲},\\text{乙},\\text{丙}\\}")?.text).toBe("集合 = {甲,乙,丙}");
});

test("中文量纲、百分号和分母保留所有相邻因素与指数", () => {
  expect(quantity("\\frac{甲}{乙}^2")?.text).toBe("(甲 ÷ 乙)²");
  expect(quantity("\\text{区间}=(-\\infty,0]")?.text).toBe("区间 = (−∞,0]");
  expect(quantity(volume)?.text).toBe("体积 = (1 ÷ 3)π半径²高");
  expect(quantity("12\\pm 0.5\\ \\text{伏}")?.text).toBe("12 ± 0.5\u00a0伏");
  expect(quantity("12\\pm 0.5\\,\\text{伏}")?.text).toBe("12 ± 0.5\u00a0伏");
  expect(quantity("\\text{宽}^2+\\text{高}^2=\\text{斜边}^2")?.text).toBe("宽² + 高² = 斜边²");
  expect(quantity("\\text{结果}=\\frac{\\text{平均值}_{i+1}}{\\text{平均值}_{i}}")?.text).toBe(
    "结果 = (平均值ᵢ₊₁) ÷ (平均值ᵢ)",
  );
  expect(quantity("\\text{正确率}=\\frac{12}{15}\\times100\\%=80\\%")?.text).toBe(
    "正确率 = (12 ÷ 15) × 100% = 80%",
  );
  expect(quantity("\\text{置信度}=100\\%\\times\\left(1-\\frac{失误}{总量}\\right)")?.text).toBe(
    "置信度 = 100% × (1 − 失误 ÷ 总量)",
  );
  for (const [bottom, expected] of [
    ["2t", "2t"],
    ["(a+b)c", "(a + b)c"],
    ["\\text{时间}/2", "时间/2"],
    ["\\text{时间}\\div2", "时间 ÷ 2"],
    ["\\text{时间1}\\text{时间2}", "时间1时间2"],
    ["10^{-2}", "10⁻²"],
    ["a\\,b", "a\u00a0b"],
    ["2\\pi", "2π"],
  ])
    expect(quantity("\\frac{总路程}{" + bottom + "}")?.text).toBe("总路程 ÷ (" + expected + ")");
});

test("读屏顺序区分上标、下标、求和界限与嵌套分式", () => {
  expect(quantity(indexed)?.text).toBe("实测ᵢ₊₁ = 实测ᵢ + 1");
  expect(quantity("\\text{总数}=2^{\\text{次数}}")?.speech).toContain("上标 次数");
  const average = quantity("\\text{样本均值}=\\frac{1}{n}\\sum_{i=1}^n\\text{值}_i");
  expect(average?.speech).toContain("分子，1，分母，n，分数结束");
  expect(average?.speech).toContain("下标 i 等于 1");
  expect(average?.speech).toContain("上标 n");
  expect(quantity("\\text{成绩}=x_i^2")?.nodes).toEqual(quantity("\\text{成绩}=x^2_i")?.nodes);
  expect(quantity("\\text{成绩}=x^12")?.text).toBe("成绩 = x¹2");
});

test("不识别的命令、不完整分组和超限输入均拒绝部分排版", () => {
  for (const tex of [
    unsupported,
    "甲\\fractal{1}{2}",
    "甲\\constructor",
    "甲\\input{a}",
    "甲\\timesX",
    "甲\\text{\\alpha}",
    "甲\\frac{1}{}",
    "甲\\frac12",
    "甲^",
    "甲^(i+1)",
    "甲_i_j",
    "甲^{2}^3",
    "甲\\sqrt[]{2}",
    "甲\\left(1)",
    "甲\\right)",
    "甲\\left(1\\right]",
    "甲\\text{未闭合",
    "甲}",
    "\\sqrt{".repeat(7) + "甲" + "}".repeat(7),
    "甲" + "\\pi".repeat(33),
    "\\text{" + "甲".repeat(512) + "}",
    "甲" + "1".repeat(256),
  ])
    expect(quantity(tex)).toBe(undefined);
});

async function reader(
  blocks: Block[],
  width = 320,
  height = 850,
  platform: "linux" | "ios" | "android" = "linux",
) {
  const book: Book = {
    id: "math",
    title: "数学",
    version: "1.0",
    author: "教师",
    subtitle: "测量",
    concepts: [{ id: "estimate", title: "估计", definition: "估计一个量" }],
    path: [{ concept: "estimate" }],
    plans: [],
    questions: [],
    lectures: [
      {
        id: "read",
        title: "估计",
        headline: "估计",
        sections: [
          {
            anchor: "intro",
            title: "例题",
            teaches: ["estimate"],
            references: [],
            blocks,
          },
        ],
      },
    ],
  };
  const update = {
    digest: "a",
    count: 0,
    diagnostics: [],
    package: JSON.stringify({ book, manifest: {}, assets: [] }),
  };
  const queue = [update];
  const app = await open("../../App.tsx", {
    locale: "zh-CN",
    width,
    height,
    platform,
    reducedMotion: true,
    modules: {
      "reader-native": {
        "Preview.options": { device: "phone", theme: "dark" },
        "Preview.receive": () => queue.shift() ?? null,
      },
    },
  });
  await app.waitFor("reading");
  return app;
}

test("真实阅读页在窄窗保留行内标点、完整的无障碍名称和无法解释的原式", async () => {
  const app = await reader([
    { kind: "math", tex: probability },
    { kind: "text", markdown: "已知 $" + indexed + "$。" },
    { kind: "math", tex: unsupported },
  ]);
  await app.waitFor("label:" + quantity(probability)!.speech);
  await app.waitFor("label:" + quantity(indexed)!.speech);
  expect(app.texts().join("")).toContain("已知");
  expect(app.texts().join("")).toContain("。");
  expect(app.texts().join("")).toContain(unsupported);
  expect(app.texts().filter((t) => t === "公式原文").length).toBe(1);
  expect(app.requests()).toEqual([]);
});

test("向量的箭头、极限与正比关系都保留作用范围和读屏名称", () => {
  expect(quantity("\\text{max}=\\max\\{3,4\\}")?.speech).toBe("max 等于 最大值 {3,4}");
  expect(quantity("\\text{浓度 50\\%}")?.speech).toBe("浓度 50%");
  expect(quantity(vector)?.speech).toContain("向量，v，向量结束，下标 i");
  expect(quantity("\\text{总量}\\propto\\text{面积}")?.speech).toBe("总量 成正比于 面积");
  expect(quantity("\\text{量}=\\lim_{x\\to 0}\\frac{\\sin x}{x}")?.speech).toContain("极限，下标 x 趋于 0");
});

const density = "\\rho=\\frac{3\\,\\text{kg}}{5\\,\\text{m³}}=0.6\\,\\text{kg/m³}";
test("窄窗中科学单位、上下标和顿号保持原字、读序及行内与独立式排版", async () => {
  expect(quantity(density)?.speech).toBe(
    "ρ 等于 分子，3\u00a0kg，分母，5\u00a0m³，分数结束 等于 0.6\u00a0kg/m³",
  );
  const formulas = [
    density,
    "x^2\\,\\text{μm}",
    "x^2\\,\\text{µm}",
    "A=3\\,\\text{m²}",
    "\\text{温度}=20\\,\\text{℃}",
    "\\text{组别}=\\{\\text{第一组、第二组}\\}",
    "x_{\\text{μm}}^{\\text{℃}}=\\frac{3\\,\\text{µm}}{5\\,\\text{m³}}",
    "\\text{CO₂ 浓度}=2\\,\\text{μg/m³}",
    "\\text{热通量}=5\\,\\text{W·m⁻²}",
    "\\text{温差}=30\\,\\text{℉}",
    "\\text{误差}=1\\,\\text{‰}",
    "\\text{角度}=\\text{π}/3",
  ];
  const app = await reader(
    formulas.flatMap((tex): Block[] => [
      { kind: "text", markdown: "记录 $" + tex + "$。" },
      { kind: "math", tex },
    ]),
    320,
    3600,
  );
  for (const [i, tex] of formulas.entries()) {
    const speech = quantity(tex)?.speech;
    expect(!!speech).toBe(true);
    expect(app.count("label:" + speech)).toBeGreaterThanOrEqual(2);
    for (const id of ["text-intro-" + i * 2 + "-math-1", "formula-intro-" + (i * 2 + 1)]) {
      const ink = app.layout(id + "-ink")!;
      expect(ink.width).toBeGreaterThan(0);
      expect(ink.width).toBeLessThanOrEqual(288);
    }
  }
  expect(app.texts().join("")).not.toContain("$");
  expect(app.texts()).not.toContain("公式原文");
  expect(app.requests()).toEqual([]);
});

const paired = [
  "\\text{量}=1,2,3,\\dots,10",
  "\\text{量}=1,2,3,\\ldots,10",
  "\\text{量}\\propto A",
  "\\text{量}=\\lvert3-4\\rvert",
  "\\text{量}=12~\\text{kg}",
  "\\text{量}=\\left|\\frac{1}{x}\\right|",
  "\\text{量}=\\left[0,\\frac{3}{4}\\right)",
  "\\text{量}=1+2+\\cdots+10=55",
  "\\text{量}=\\left\\{1,2,3,4,5\\right\\}",
  "\\text{量}=\\sqrt[4]{16}=2",
  "\\text{量} \\to 12",
  "\\text{量}=\\left(\\frac{2}{3}\\right)^{\\frac{1}{2}}",
  "\\text{量}=\\frac{\\sum_{i=1}^{n} (x_i-\\bar{x})^2}{n-1}",
  "\\text{量}=\\frac{(a+b)^2+(a-b)^2}{2}",
  "\\text{量}=\\frac{1}{2}(ab+bc+ca)",
  "\\text{量}=1/2\\;\\text{km}",
  "\\text{量}=100\\times 10^{-6}\\,\\text{m}^3",
  "\\text{量}=\\overline{AB}=5",
  "\\text{量}=\\frac{1}{2}\\,\\vec{a}t^2",
  "\\text{量}=\\sin(\\omega t+\\varphi)",
  "\\text{量}=t_{\\frac{1}{2}}",
  "\\text{量}=\\max\\{3,4,5\\}",
  "\\text{量}=\\frac{a_{i-1}+a_i+a_{i+1}}{3}",
  "\\text{量}=\\ln\\left(\\frac{3}{4}\\right)",
  "\\text{量}=\\log_{10}(10^2)=2",
  "\\text{量}=\\lim_{x\\to 0}\\frac{\\sin x}{x}",
  "\\text{量}=10^{-3}\\text{kg}=1\\text{g}",
];
const stretched =
  "\\text{观测数值}=\\sqrt{(x_1-\\bar{x})^2+(x_2-\\bar{x})^2+(x_3-\\bar{x})^2+(x_4-\\bar{x})^2}";

test("中英文标签在行内和独立式保留相同的数学结构，原文仅供回查", async () => {
  // A canvas and a spoken expression for each occurrence, not just a successful parse.
  const formulas = paired.flatMap((tex) => [tex.replace("量", "Q"), tex]);
  const app = await reader(
    formulas.flatMap((tex): Block[] => [
      { kind: "text", markdown: "已知 $" + tex + "$。" },
      { kind: "math", tex },
    ]),
    1120,
    7500,
  );
  for (const [i, tex] of formulas.entries()) {
    const speech = quantity(tex)?.speech;
    expect(!!speech).toBe(true);
    expect(app.layout("text-intro-" + 2 * i + "-math-1-ink")?.width ?? 0).toBeGreaterThan(0);
    expect(app.layout("formula-intro-" + (2 * i + 1) + "-ink")?.width ?? 0).toBeGreaterThan(0);
    expect(app.count("label:" + speech)).toBeGreaterThanOrEqual(2);
  }
  expect(app.texts()).not.toContain("公式原文");
  expect(app.requests()).toEqual([]);
});

test("窄窗内完整保留长根式，按需横向查看，原式可以展开、收起", async () => {
  const app = await reader(
    [
      { kind: "math", tex: stretched },
      { kind: "text", markdown: "数据 $" + stretched + "$。" },
    ],
    320,
    1080,
  );
  await app.waitFor("formula-intro-0-scroll");
  expect(app.texts()).toContain("按住 Shift 滚动或用左右键横移");
  expect(app.texts().join("")).not.toContain("上划线(");
  for (const id of ["formula-intro-0", "text-intro-1-math-1"]) {
    const start = app.layout(id + "-ink")!;
    const viewport = app.layout(id + "-scroll")!;
    expect(start.width).toBeGreaterThan(viewport.width);
    expect(viewport.clipped).toBe(false);
    await app.scroll(id + "-scroll", start.width);
    expect(app.layout(id + "-ink")!.x).toBeLessThan(start.x);
    await app.press(id + "-source");
    expect(app.accessibility(id + "-source")?.expanded).toBe(true);
    expect(app.texts().join("")).toContain(stretched);
    await app.press(id + "-source");
    expect(app.accessibility(id + "-source")?.expanded).toBe(false);
  }
  expect(app.requests()).toEqual([]);
});

for (const platform of ["ios", "android"] as const) {
  test(`长公式在 ${platform} 可横向拖动，桌面专用提示不出现`, async () => {
    const app = await reader([{ kind: "math", tex: stretched }], 320, 780, platform);
    const id = "formula-intro-0";
    await app.waitFor(id + "-scroll");
    expect(app.texts()).toContain("左右滑动查看完整公式");
    expect(app.texts().join("")).not.toContain("Shift");
    const start = app.layout(id + "-ink")!;
    await app.drag(id + "-scroll", { x: -120, y: 0 }, { hold: 0 });
    expect(app.layout(id + "-ink")!.x).toBeLessThan(start.x);
    expect(app.layout(id + "-ink")!.y).toBe(start.y);
    expect(app.accessibility(id + "-source")?.expanded).toBe(false);
  });
}

test("排版层按单个数字展开分式简写，保持底层分组契约与原式", () => {
  const tex = "\\int_0^1 x^2 dx = \\frac 13";
  expect(layoutSource(tex)).toBe("\\int_0^1 x^2 dx = \\frac{1}{3}");
  expect(quantity(layoutSource("\\frac12"))?.speech).toContain("分子，1，分母，2");
  expect(layoutSource("\\frac1")).toBe("\\frac1");
  expect(layoutSource("\\frac{12}{3}")).toBe("\\frac{12}{3}");
  expect(layoutSource("\\frac 1 23")).toBe("\\frac{1}{2}3");
  expect(layoutSource("\\frac12".repeat(80))).toBe("\\frac12".repeat(80));
  expect(quantity(layoutSource("\\frac12".repeat(50)))).toBe(undefined);
});
