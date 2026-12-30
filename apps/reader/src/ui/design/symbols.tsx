import { Image } from "nsh";
import { Icon, type Glyph } from "../icons";
import { ink, t } from "./theme";
import menu from "./icons/menu.svg";
import gear from "./icons/gear.svg";
import shelf from "./icons/shelf.svg";
import caution from "./icons/caution.svg";
import down from "./icons/down.svg";
import book from "./icons/book.svg";
import palette from "./icons/palette.svg";
import shape from "./icons/shape.svg";
import tiles from "./icons/tiles.svg";
import cursor from "./icons/cursor.svg";
import automatic from "./icons/auto.svg";
import phone from "./icons/phone.svg";
import motion from "./icons/motion.svg";
import person from "./icons/person.svg";

import path from "./icons/path.svg";
import library from "./icons/library.svg";
import settings from "./icons/settings.svg";
import search from "./icons/search.svg";
import add from "./icons/add.svg";
import more from "./icons/more.svg";
import sort from "./icons/sort.svg";
import match from "./icons/match.svg";
import assemble from "./icons/assemble.svg";
import marker from "./icons/marker.svg";
import blank from "./icons/blank.svg";
import judge from "./icons/judge.svg";
import single from "./icons/single.svg";
import multiple from "./icons/multiple.svg";
import recall from "./icons/recall.svg";
import reveal from "./icons/reveal.svg";
import rate from "./icons/rate.svg";
import rubric from "./icons/rubric.svg";
const paths = {
  person,
  menu,
  shelf,
  gear,
  down,
  caution,
  sort,
  match,
  assemble,
  marker,
  blank,
  judge,
  single,
  multiple,
  recall,
  reveal,
  rate,
  rubric,
  add,
  more,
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
// `on` is for a glyph that lies on the action color.
export function SymbolIcon(props: { name: SymbolName; active?: boolean; on?: boolean; size?: number; tone?: string }) {
  const size = () => props.size ?? t.component.icon.size;
  return (
    <If
      when={props.name in paths}
      else={
        <Icon name={props.name as Glyph} size={size()} ink={props.on ? "primary-foreground" : props.active ? "primary" : "muted-foreground"} />
      }
    >
      <Image
        src={paths[props.name as keyof typeof paths]}
        accessible={false}
        style={{
          width: size(),
          height: size(),
          objectFit: "contain",
          tintColor: props.tone ?? ink(props.on ? "onAction" : props.active ? "action" : "secondary"),
        }}
      />
    </If>
  );
}
