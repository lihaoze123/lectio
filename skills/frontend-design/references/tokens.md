# 只查需要的值

先在同类组件中找语义键。对含 `$value` 和 `{path}` 引用的单个 JSON 文件，将 `TOKEN_FILE` 设为文件绝对路径，从本技能目录执行[查询脚本](../scripts/tokens.py)。

```sh
python3 scripts/tokens.py "$TOKEN_FILE" component.primary.corner
```

例如 `component.primary.corner` 只取圆角，`component.primary` 返回整组并解析别名。完整路径以项目为准。不要先把整个 JSON 放进上下文。

找不到键时，先核对主题命名。其他令牌格式使用项目自带工具或定向查找。若确需新角色，在主题层定义，并检查所有模式下的映射。
