// Where the reader writes: a blank in a sentence, or a sheet for a few lines.
import { signal, type InputRef, type TextStyle } from "nsh";
import { Input } from "nsh/base";
import { refuse } from "./motion";
import { outline } from "./tap";
import { depth, ink, scaled, t, tint, tool } from "./theme";
import { joined, tr } from "../words";

/** A blank. After a check its line says whether it is right, and so has to do the text beside it. */
export function Blank(props: {
  id: string;
  label: string;
  value: string;
  change: (value: string) => void;
  /** Before the reader's own text size. */
  width: number;
  height: number;
  max: number;
  locked: boolean;
  verdict?: "right" | "wrong";
  digits?: boolean;
  /** Set in the type of what it stands in. */
  font?: TextStyle;
  corner?: number;
  padding?: number;
  submit: () => void;
  nodeRef?: (node: InputRef) => void;
}) {
  const focused = signal(false);
  const no = refuse(() => props.verdict === "wrong");
  const line = () => {
    const color = props.verdict ? ink(props.verdict === "right" ? "success" : "error") : focused() ? ink("action") : tint("divider");
    return outline(color, focused() ? t.component.focus.width : t.optical.step);
  };
  return (
    <Input
      ref={(node) => props.nodeRef?.(node)}
      testID={props.id}
      accessibilityLabel={joined(props.label, props.verdict && tr(props.verdict === "right" ? "lesson.look.right" : "lesson.look.wrong"))}
      value={props.value}
      onChange={(e) => props.change(e.value)}
      readonly={props.locked}
      keyboardType={props.digits ? "number-pad" : "default"}
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={props.max}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      onSubmit={props.submit}
      style={{
        ...(props.font ?? tool.content),
        width: scaled(props.width),
        height: scaled(props.height),
        paddingHorizontal: props.padding,
        textAlign: "center",
        fontVariant: "tabular-nums",
        color: ink("title"),
        backgroundColor: props.verdict === "right" ? ink("correctSurface") : tint("tile"),
        borderRadius: props.corner ?? t.radius.control,
        borderCurve: "continuous",
        boxShadow: line(),
        transform: [{ translateX: no }],
      }}
    />
  );
}

/** A few lines of one's own, on the same white paper the pieces are cut from. */
export function Draft(props: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  height: number;
  locked: boolean;
  onChange: (text: string) => void;
}) {
  const focused = signal(false);
  return (
    <Input
      testID={props.id}
      accessibilityLabel={props.label}
      multiline
      maxLength={400}
      value={props.value}
      placeholder={props.placeholder}
      readonly={props.locked}
      onChange={(e) => props.onChange(e.value)}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      style={{
        ...tool.content,
        height: scaled(props.height),
        paddingHorizontal: t.space[12],
        paddingVertical: t.space[12],
        color: ink("title"),
        backgroundColor: tint("tile"),
        borderRadius: t.radius.control,
        borderCurve: "continuous",
        boxShadow: depth("rest") + (focused() && !props.locked ? ", " + outline(ink("action"), t.component.focus.width) : ""),
      }}
    />
  );
}
