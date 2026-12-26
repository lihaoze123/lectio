# Lectio 阅读器界面

[Design Playground](../../../../docs/design/PLAYGROUND.md) 的令牌与复用控件放在 `design/`，样例组合放在 `../playground/`。由仓库根的 `python3 scripts/design-tokens.py` 生成 `design/tokens.generated.ts`。

以下是 App 与 M1 保留的原型实现。

- `theme.ts` 定义语义色、字体、间距、断点和动效。图内页号的色板独立于操作和测评状态。
- `shell.tsx` 组织顶栏、节内目录、阅读设置、停靠区和窄窗抽屉。正文始终只有一个实例。当前目录名称对应《虚拟内存》第三节的固定样稿。
- `controls.tsx` 与 `icons.tsx` 管理按钮、键盘焦点、提示与图标。`choices.tsx` 组合 RadioGroup 与 Radio。
- `reading.tsx` 包装讲义 TextView、访问序列 Toolbar 与全屏对比 Dialog。具体页块与推演在 `../lab` 中实现。

当前尺寸和验收见[设计记录](../../../../docs/design/REFERENCE.md#阅读器重构样张)。教学图的数字和颜色由组件根据轨迹生成，包作者无需指定外边距、字号和响应式布局。
