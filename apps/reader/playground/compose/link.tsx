// The one contract between what is shown and what is done with it. Content asks
// how each of its parts looks and reports a press. It never learns why, and it
// never sees an answer.
import { Image, Text, View, type JSX, type ViewStyle } from "nsh";
import { Tap, outline, type Edge } from "../../src/ui/design/tap";
import { respond } from "../../src/ui/design/motion";
import { hit, ink, solid, t, tint } from "../../src/ui/design/theme";
import check from "../../src/ui/icons/check.svg";
import cross from "../../src/ui/icons/close.svg";
import { joined, tr } from "../../src/ui/words";

export type Look = "plain" | "lit" | "marked" | "picked" | "covered" | "right" | "wrong" | "missed";
// `whole` is for a blank that is all its part holds: it takes the place of the part.
// `width` is its room in a line of text, before the reader's text size.
export type Blank = { node: (whole?: boolean) => JSX.Element; width?: number };
// Where a blank goes. The compiler leaves one private character in its place.
export const slot = /[\ue000-\uf8ff]/;
export type Link = {
  look: (part: string) => Look;
  // Parts that can be pressed at all. The others stay as still as printed text.
  takes?: (part: string) => boolean;
  press?: (part: string) => void;
  locked?: () => boolean;
  // Presses that only point somewhere reach past the part instead of making it taller.
  loose?: boolean;
  blank?: (part: string) => Blank | undefined;
};

/** What a screen reader says of a part besides its name. */
export const spoken = (look: Look) => (look === "plain" ? "" : tr(`lesson.look.${look}`));
const inside = (color: string) => outline(color, t.component.focus.width);
// One meaning, one look, on every kind of content.
function dress(look: Look) {
  const ground =
    look === "marked"
      ? tint("marker")
      : look === "lit"
        ? ink("selected")
        : look === "right"
          ? ink("correctSurface")
          : look === "covered"
            ? tint("pressed")
            : undefined;
  const edge =
    look === "picked"
      ? inside(ink("action"))
      : look === "wrong"
        ? inside(ink("error"))
        : look === "missed"
          ? inside(ink("outline"))
          : undefined;
  return { ground, edge };
}

export function Part(props: {
  id: string;
  part: string;
  name: string;
  text: string;
  link: Link;
  sign?: "left" | "right" | "corner";
  class?: string;
  corner?: number;
  /** Something to act with, and not a place in what is read. It shows a side when it can be pressed. */
  raised?: boolean;
  // What the part rests on when nothing is said about it.
  rest?: string;
  style?: ViewStyle;
  children: JSX.Element;
}) {
  const { link } = props;
  // Another thing may come to lie in the same place.
  const look = () => link.look(props.part);
  const label = () =>
    joined(props.name, look() !== "covered" && props.text, spoken(look()));
  const live = () => !!link.press && (link.takes?.(props.part) ?? true);
  const ground = () => dress(look()).ground ?? props.rest;
  const side = (): Edge => {
    const now = look();
    const color = now === "picked" ? ink("action") : now === "wrong" ? ink("error") : now === "right" ? ink("success") : solid("plain").edge;
    return { color: now === "missed" ? ink("outline") : color, width: dress(now).edge ? t.component.focus.width : t.optical.step, side: color };
  };
  const surface = (): ViewStyle => ({
    borderRadius: props.corner ?? t.radius.small,
    borderCurve: "continuous",
    ...props.style,
    backgroundColor: ground() ?? "transparent",
    boxShadow: dress(look()).edge ?? "none",
    transitionProperty: "background-color, box-shadow",
    transitionDuration: respond(),
  });
  // A covered part keeps its room, so nothing below moves when it opens.
  const body = () => (
    <>
      <View
        class={props.class}
        accessibilityElementsHidden={look() === "covered"}
        style={{
          flexGrow: 1,
          flexShrink: 1,
          opacity: look() === "covered" ? 0 : 1,
          transitionProperty: "opacity",
          transitionDuration: respond(),
        }}
      >
        {props.children}
      </View>
      <Sign look={look()} at={props.sign ?? "right"} />
    </>
  );
  const printed = () => (
    <View testID={props.id} class="flex-row" style={surface()}>
      {body()}
    </View>
  );
  return (
    <If when={live()} else={printed()}>
    <Tap
      id={props.id}
      label={label()}
      selected={look() === "marked" || look() === "picked" || look() === "lit"}
      wrong={look() === "wrong"}
      disabled={!!link.locked?.()}
      onPress={() => link.press!(props.part)}
      wash={look() === "plain"}
      rest={ground()}
      line={dress(look()).edge}
      raised={props.raised ? "card" : undefined}
      edge={side()}
      corner={props.corner ?? t.radius.small}
      class="flex-row items-center"
      reach={link.loose ? (hit(t.space[24]) - t.space[24]) / 2 : 0}
      style={{ ...props.style, minHeight: link.loose ? t.space[24] : hit(t.space[24]) }}
    >
      {body()}
    </Tap>
    </If>
  );
}

// Right and wrong never rest on color alone.
export function Sign(props: { look: Look; at: "left" | "right" | "corner" | "middle" }) {
  const size = t.component.icon.inline;
  const place = (): ViewStyle =>
    props.at === "middle"
      ? { position: "relative" }
      : props.at === "corner"
      ? { top: t.optical.limit, right: t.optical.limit }
      : { top: 0, bottom: 0, justifyContent: "center", ...(props.at === "left" ? { left: t.space[8] } : { right: props.look === "missed" ? t.space[8] : t.optical.limit }) };
  return (
    <If when={props.look === "right" || props.look === "wrong" || props.look === "missed"}>
      <View accessible={false} style={{ position: "absolute", pointerEvents: "none", ...place() }}>
        <If
          when={props.look !== "missed"}
          else={<Text style={{ ...t.type.caption, color: ink("secondary") }}>{tr("lesson.look.missedShort")}</Text>}
        >
          <Image
            src={props.look === "right" ? check : cross}
            accessible={false}
            style={{ width: size, height: size, tintColor: ink(props.look === "right" ? "success" : "error") }}
          />
        </If>
      </View>
    </If>
  );
}

// Text around a blank, in reading order.
export function pieces(text: string, blank?: Blank): (string | Blank)[] {
  const at = blank ? text.search(slot) : -1;
  if (!blank || at < 0) return [text];
  return [text.slice(0, at), blank, text.slice(at + 1)].filter((piece) => piece !== "");
}
