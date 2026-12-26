# Lectio UI

只用[项目令牌](docs/design/lectio.tokens.json)。逻辑 px，字号/行高成对取值。

| Token | 允许值或用途 |
| --- | --- |
| `space.*` | 0、4、8、12、16、24、32、48 |
| `gap.*` | label 4，inline / caption 8，intro 12，paragraph / action 16，block 24，section 32，assessment 48 |
| `radius.*` | flat 0，small 4，control 8，panel 12，experiment 16 |
| `font.*` | sans 用 Geist 与思源黑体 SC，latin 用 Geist，code 用 Geist Mono。简体中文后备用 Noto Sans CJK SC |
| `type.compact.*` | title 25/36，heading 20/32，body 16/28 |
| `type.regular.*` | title 36/52，heading 23/36，body 17/32 |
| `type.*` | caption 13/20，control / nav / navSelected 14/20，code 16/28，figure 16/24 |
| `color.{light,dark}.*` | action / onAction，selected / onSelected。页面禁写色值 |
| `finish.*` | sheen / clear / shade 仅用于可用主按钮的表面渐变 |
| `fifo.pages.*` / `fifo.paper.*` | 页块用纸色、侧光和软投影。禁用底座、弧形底边和内阴影，禁作对错反馈 |
| `shadow.{light,dark}.*` | 默认 none，仅浮层用 menu / sheet |
| `component.*.height` | button 36，primary / nav 40，option 48，toolbar 56。大字可增高 |
| `component.icon.*` / `hit.*` | inline 16，size 20。热区宽高下限 touch 48，ios 44 pt，android 48 dp |
| `window.*` / `grid.*` | 宽度下限 → 列数/边距/栏沟。0 → 4/16/12，600 → 8/24/16，840 → 12/32/24，1200 沿用 |
| `reader.*` | measure 上限 688，side 264，compactInset 16，wideInset 32 |

- **层级**　导航、工具和设置紧凑，正文舒展，教具留足操作空间。用对齐和留白分组。主操作与必要后果可见，低频细节按需展开。
- **间距**　边距、内距、间隔禁用表外值。组内小于组间。光学校正只动字形，`optical.step` 1，`optical.limit` 2。
- **圆角**　用连续曲率超椭圆（`shape.exponent` 4）。相邻等距内角从 `max(0, 外角 − 内缩)` 推导，校验转角等宽。禁止逐层套同一半径。
- **排版**　按文本语言和地区选字形、标点、断行与书写方向。禁止自造字号、行高或缩字塞内容。大字重排。
- **微拟物**　压下反馈只用于可按下的主操作。`component.primary.*` highlight 1、edge 2、travel 1。禁缩放整个按钮或移动热区。
- **品牌与反馈**　以教具为主，品牌细节只用于识别或表达状态。正文无水印、无常驻角色。一次只突出一处，禁循环或打断阅读。
- **动效**　`motion.*` 单位 ms。pressIn 64，release 100，fast 100，normal 180，reduced 0。按下即反馈，激活才执行，取消复位，连点打断。减少动态时禁位移，保留色差和文字。

[学习原型动效清单](docs/execution/MOTION.md)按任务查阅。
