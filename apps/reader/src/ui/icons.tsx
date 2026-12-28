import { Image, token } from "nsh";
import demo from "./icons/demo.svg";
import quiz from "./icons/quiz.svg";
import expand from "./icons/expand.svg";
import collapse from "./icons/collapse.svg";
import back from "./icons/back.svg";
import next from "./icons/next.svg";
import reset from "./icons/reset.svg";
import swap from "./icons/swap.svg";

import panel from "./icons/panel.svg";
import panelOpen from "./icons/panel-open.svg";
import type from "./icons/type.svg";
import right from "./icons/right.svg";
import close from "./icons/close.svg";
import stack from "./icons/stack.svg";
import check from "./icons/check.svg";
import sun from "./icons/sun.svg";
import moon from "./icons/moon.svg";
import monitor from "./icons/monitor.svg";
import play from "./icons/play.svg";
import pause from "./icons/pause.svg";
import plus from "./icons/plus.svg";
import minus from "./icons/minus.svg";

const glyphs = {
  plus,
  minus,
  panel,
  panelOpen,
  type,
  right,
  close,
  stack,
  check,
  sun,
  moon,
  monitor,
  demo,
  quiz,
  expand,
  collapse,
  back,
  next,
  reset,
  swap,
  play,
  pause,
};
export type Glyph = keyof typeof glyphs;

export function Icon(props: {
  name: Glyph;
  size?: number;
  // Overrides `ink` where no theme name fits.
  color?: string;
  ink?: "foreground" | "primary" | "primary-foreground" | "muted-foreground";
}) {
  return (
    <Image
      accessible={false}
      src={glyphs[props.name]}
      style={{
        width: props.size ?? 19,
        height: props.size ?? 19,
        objectFit: "contain",
        tintColor: props.color ?? token(props.ink ?? "foreground"),
      }}
    />
  );
}
