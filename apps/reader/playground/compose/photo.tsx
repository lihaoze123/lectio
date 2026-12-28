// Photos and screenshots. A lesson has only their names. The pictures come from
// the package and are shown as they are, in the dark too.
import { Image, Scroll, Text, View, context, safeArea, signal, windowSize, type ImageAsset, type ScrollRef } from "nsh";
import { Button, Dialog } from "nsh/base";
import { Action } from "../../src/ui/design/button";
import { respond } from "../../src/ui/design/motion";
import { ink, reduced, ring, t, tint } from "../../src/ui/design/theme";
import { Note } from "../../src/ui/design/type";
import { Captioned } from "../content/prose";
import { scaled } from "../primitives/kit";

export type Source = string | ImageAsset;
/** The picture a lesson calls by this name. */
export const Photos = context<(name: string) => Source | undefined>(() => undefined);

type Given = { id: string; src: string; label: string; caption?: string; width: number; height: number };

// Its edge may be as white as the page.
const hair = (over = false) => "inset 0 0 0 " + t.optical.step + "px " + (over ? ink("outline") : tint("divider"));
/** A photo filling the place it is given. */
export function Picture(props: { src: string; over?: boolean }) {
  const photos = Photos();
  return (
    <View class="w-full h-full" style={{ borderRadius: t.radius.small, overflow: "hidden" }}>
      <Image src={photos(props.src)} accessible={false} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      <View class="absolute inset-0" style={{ borderRadius: t.radius.small, boxShadow: hair(props.over), pointerEvents: "none", transitionProperty: "box-shadow", transitionDuration: respond() }} />
    </View>
  );
}

export function Photo(props: Given) {
  const open = signal(false);
  const over = signal(false);
  return (
    <Captioned text={props.caption}>
      <View class="items-center">
        <Button
          testID={props.id}
          accessibilityLabel={props.label + "，放大看"}
          hasPopup
          onPress={() => open.set(true)}
          onMouseMove={() => over.set(true)}
          onMouseLeave={() => over.set(false)}
          style={{ width: "100%", maxWidth: props.width, aspectRatio: props.width / props.height, borderRadius: t.radius.small, overflow: "hidden", cursor: "zoom-in" }}
          focusVisibleStyle={{ boxShadow: ring() }}
        >
          <Picture src={props.src} over={over()} />
        </Button>
      </View>
      <Large {...props} open={open()} close={() => open.set(false)} />
    </Captioned>
  );
}

const step = 1.6;
// The whole window for one picture. Two fingers zoom it, a mouse drags it.
function Large(props: Given & { open: boolean; close: () => void }) {
  let view!: ScrollRef;
  const room = signal({ width: 0, height: 0 });
  const zoom = signal(1);
  const fit = () => Math.min(1, room().width / props.width, room().height / props.height);
  const most = () => Math.max(4, 2 / fit());
  const to = (scale: number, at?: { x: number; y: number }) => view.zoomTo({ scale: Math.min(most(), Math.max(1, scale)), ...at, animated: !reduced() });
  const near = () => zoom() > 1.01;

  let offset = { x: 0, y: 0 };
  let held: { x: number; y: number; from: typeof offset } | undefined;
  let dragged = false;
  return (
    <Dialog
      testID={props.id + "-large"}
      open={props.open}
      animation={reduced() ? "none" : "fade"}
      accessibilityLabel={props.label}
      onOpenChange={(e) => {
        if (!e.open) props.close();
      }}
      style={{ margin: 0, width: windowSize().width, height: windowSize().height, paddingTop: safeArea().top, paddingBottom: safeArea().bottom, backgroundColor: ink("canvas") }}
    >
      <View class="flex-row items-center justify-end" style={{ minHeight: t.component.toolbar.height, gap: t.space[4], paddingHorizontal: t.space[8] }}>
        <Action id={props.id + "-out"} shell icon="minus" iconOnly label="缩小" retainAtLimit disabled={!near()} onPress={() => to(zoom() / step)} />
        <Action id={props.id + "-in"} shell icon="plus" iconOnly label="放大" retainAtLimit disabled={zoom() > most() - 0.01} onPress={() => to(zoom() * step)} />
        <Action id={props.id + "-close"} shell icon="close" iconOnly label="关闭" onPress={props.close} />
      </View>
      <View class="flex-1" style={{ marginHorizontal: t.space[16] }} onLayout={(e) => room.set(e.bounds.size)}>
        <If when={room().width > 0}>
          <Scroll
            ref={(v) => { view = v; }}
            testID={props.id + "-view"}
            class="flex-1"
            maximumZoomScale={most()}
            centerContent
            onScroll={(e) => {
              offset = e.offset;
              zoom.set(e.zoomScale);
            }}
            onMouseMove={(e) => {
              if (e.pressedButton === null) return void ([held, dragged] = [undefined, false]);
              if (!near()) return;
              held ??= { ...e.pagePosition, from: offset };
              const [x, y] = [held.x - e.pagePosition.x, held.y - e.pagePosition.y];
              dragged ||= Math.hypot(x, y) > t.space[4];
              if (dragged) view.scrollTo({ x: held.from.x + x, y: held.from.y + y, animated: false });
            }}
          >
            <View
              accessibilityLabel={props.label}
              role="image"
              focusable={false}
              onPress={(e) => {
                if (!dragged) near() ? to(1) : to(step * step, e.position);
              }}
              style={{ width: props.width * fit(), height: props.height * fit(), cursor: near() ? "grab" : "zoom-in" }}
            >
              <Picture src={props.src} />
            </View>
          </Scroll>
        </If>
      </View>
      <View class="items-center" style={{ minHeight: t.space[16], padding: props.caption ? t.space[16] : 0 }}>
        <Note>{props.caption ?? ""}</Note>
      </View>
    </Dialog>
  );
}
