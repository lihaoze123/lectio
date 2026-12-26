import { Image, Text, View, signal, Scroll, platform } from "nsh";
import { Action } from "../ui/design/button";
import type { Asset } from "./content";
import type { Track } from "./trace";
import { ink, t } from "../ui/design/theme";
import { Body, Note } from "../ui/design/type";

export function Illustration(props: { image: Asset; alt: string }) {
  const failed = signal(false);
  const aspect = signal(1.6);
  const zoom = signal(false);
  const size = signal(0);
  return (
    <View style={{ gap: t.gap.caption }}>
      <If when={!failed()} else={<Note>插图无法显示</Note>}>
        <Scroll
          horizontal
          testID={"figure-" + props.image.id}
          onLayout={(e) => size.set(e.bounds.size.width)}
        >
          <Image
            src={"data:" + props.image.mime + ";base64," + props.image.data}
            accessibilityLabel={props.alt}
            onError={() => failed.set(true)}
            onLoad={(e) => {
              if (e.size.width > 0 && e.size.height > 0) aspect.set(e.size.width / e.size.height);
            }}
            style={{
              width: Math.max(1, size()) * (zoom() ? 2 : 1),
              aspectRatio: aspect(),
              objectFit: "contain",
              maxHeight: t.reader.measure * (zoom() ? 2 : 1),
            }}
          />
        </Scroll>
      </If>
      <View class="flex-row items-start" style={{ gap: t.gap.inline }}>
        <View class="flex-1">
          <Note>{props.alt}</Note>
          <If when={zoom()}>
            <Note>
              {platform.name === "ios" || platform.name === "android"
                ? "左右滑动查看细节"
                : "按住 Shift 滚动或用左右键查看细节"}
            </Note>
          </If>
        </View>
        <If when={!failed()}>
          <Action
            id={"zoom-" + props.image.id}
            label={zoom() ? "还原" : "放大"}
            accessibilityLabel={zoom() ? "还原插图" : "放大插图，可左右查看"}
            onPress={() => zoom.set(!zoom())}
          />
        </If>
      </View>
    </View>
  );
}

export function StepResult(props: { track: Track; step: number; caption: string }) {
  const { track, step } = props;
  return (
    <View style={{ gap: t.gap.intro }}>
      <Body>{props.caption}</Body>
      {([3, 4] as const).map((n) => {
        const rows = n === 3 ? track.three : track.four;
        const frame = rows[step];
        const before = rows[step - 1];
        const outcome =
          frame.outcome === "hit"
            ? "命中"
            : before.queue.length === n
              ? "换出 " + before.queue[0]
              : "装入空位";
        return (
          <View style={{ gap: t.gap.label }}>
            <Text style={{ ...t.type.control, color: ink("secondary") }}>
              {n + " 个页框　" + outcome + "　累计缺页 " + frame.misses + " 次"}
            </Text>
            <Text style={{ ...t.type.code, color: ink("title") }}>{frame.queue.join("   ")}</Text>
          </View>
        );
      })}
    </View>
  );
}
