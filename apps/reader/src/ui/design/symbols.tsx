import { Image } from "nsh";
import { Icon, type Glyph } from "../icons";
import { ink, t } from "./theme";
import book from "./icons/book.svg";
import palette from "./icons/palette.svg";
import shape from "./icons/shape.svg";
import tiles from "./icons/tiles.svg";
import cursor from "./icons/cursor.svg";
import automatic from "./icons/auto.svg";
import phone from "./icons/phone.svg";
import motion from "./icons/motion.svg";

import path from "./icons/path.svg";
import library from "./icons/library.svg";
import settings from "./icons/settings.svg";
import search from "./icons/search.svg";
import add from "./icons/add.svg";
const paths = {
  add,
  search,
  path,
  library,
  settings,
  book,
  palette,
  shape,
  tiles,
  cursor,
  phone,
  motion,
  automatic,
};
export type SymbolName = Glyph | keyof typeof paths;
export function SymbolIcon(props: { name: SymbolName; active?: boolean; size?: number }) {
  const size = () => props.size ?? t.component.icon.size;
  return (
    <If
      when={props.name in paths}
      else={
        <Icon name={props.name as Glyph} size={size()} ink={props.active ? "primary" : "muted-foreground"} />
      }
    >
      <Image
        src={paths[props.name as keyof typeof paths]}
        accessible={false}
        style={{
          width: size(),
          height: size(),
          objectFit: "contain",
          tintColor: ink(props.active ? "action" : "secondary"),
        }}
      />
    </If>
  );
}
