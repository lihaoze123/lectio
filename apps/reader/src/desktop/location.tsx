import { Text, View, Clipboard, signal } from "nsh";
import { Action } from "../ui/design/button";
import { Note } from "../ui/design/type";
import { ink, t } from "../ui/design/theme";

export function LocalPath(props: { root: string; nested?: boolean; reveal: () => Promise<boolean> }) {
  const message = signal("");
  async function reveal() {
    message.set("");
    const opened = await props.reveal().catch(() => false);
    if (!opened) message.set("系统未能打开目录。请复制路径，在文件管理器中打开。");
  }
  async function copy() {
    const result = await Clipboard.writeText(props.root).catch(() => "failed");
    message.set(result === "failed" ? "复制失败，请选中上方的路径手动复制。" : "已复制路径");
  }
  return (
    <View style={{ gap: t.gap.inline }}>
      <View selectable>
        <Text testID="data-path" style={{ ...t.type.code, color: ink("body") }}>
          {props.root}
        </Text>
      </View>
      <View class="flex-row flex-wrap" style={{ gap: t.gap.action }}>
        <Action
          id="reveal-data"
          label={props.nested ? "打开数据根目录" : "打开目录"}
          variant="secondary"
          onPress={reveal}
        />
        <Action id="copy-path" label="复制路径" onPress={copy} />
      </View>
      <If when={!!message()}>
        <Note>{message()}</Note>
      </If>
    </View>
  );
}
