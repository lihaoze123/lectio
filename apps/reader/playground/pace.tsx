import { View, reduceMotion } from "nsh";
import { slowMotion, springy } from "../src/ui/design/motion";
import { Segmented } from "../src/ui/design/segmented";
import { quietMotion, reduced, t } from "../src/ui/design/theme";
import { Note } from "../src/ui/design/type";

// Slower, or without movement: how to look at whatever moves on the page.
export function Pace(props: { says: string; trial?: boolean }) {
  return (
    <View style={{ gap: t.gap.inline }}>
      <View class="flex-row flex-wrap" style={{ columnGap: t.gap.action, rowGap: t.gap.inline }}>
        <Segmented
          id="pace"
          label="播放速度"
          labels={["正常速度", "放慢 5 倍"]}
          value={slowMotion() ? 1 : 0}
          choose={(i) => slowMotion.set(i === 1)}
        />
        <Segmented
          id="motion"
          label="预览动效"
          labels={["跟随系统", "减少动态"]}
          value={quietMotion() ? 1 : 0}
          choose={(i) => quietMotion.set(i === 1)}
        />
        <If when={props.trial}>
          <Segmented id="trial" label="动效版本" labels={["原来的", "新的"]} value={springy() ? 1 : 0} choose={(i) => springy.set(i === 1)} />
        </If>
      </View>
      <Note>
        {reduceMotion()
          ? "系统已开启减少动态，所有结果直接显示。"
          : reduced()
            ? "所有结果直接显示，拖动时仍然跟手。"
            : slowMotion()
              ? "放慢只用来看清先后，其他样例页也会一起变慢。"
              : props.says}
      </Note>
    </View>
  );
}
