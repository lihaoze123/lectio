import { context, colorScheme, fontScale, platform, reduceMotion, setTheme, signal, windowSize } from "nsh";
import geist from "./fonts/Geist.woff2";
import mono from "./fonts/GeistMono.woff2";
import { tokens } from "./tokens.generated";

// The Chinese font of Windows has no medium: at 500 it is as light as the text around it,
// and headings and what a lesson stresses no longer stand out. There it goes up to its bold.
const heavier = <T,>(value: T, weight = false): T => {
  if (weight && value === tokens.weight.medium) return tokens.weight.strong as T;
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, own]) => [key, heavier(own, weight || /weight/i.test(key))])) as T;
};
export const t = platform.os === "windows" ? heavier(tokens) : tokens;

export type Ink = keyof typeof t.color.light;
// `scheme` is for what stays light in the dark, like a photo and the marks on it.
type Scheme = ReturnType<typeof colorScheme>;
export const ink = (name: Ink, scheme: Scheme = colorScheme()): string => {
  const tuned: Partial<Record<Ink, string>> = t.pilot.color[scheme];
  return tuned[name] ?? t.color[scheme][name];
};
export const tint = (name: keyof typeof t.pilot.color.light, scheme: Scheme = colorScheme()) => t.pilot.color[scheme][name];
// Hover, press and wells are translucent, so they shift any surface the same way.
// A control that owns an opaque surface replaces it on hover: hand it the mix.
export type Tint = keyof typeof t.pilot.color.light;
export type Shade = Ink | Tint;
export const shade = (name: Shade): string => (name in t.color.light ? ink(name as Ink) : tint(name as Tint));
export const over = (surface: Shade, ...layers: Shade[]) =>
  layers.reduce((below, name) => mix(below, shade(name)), shade(surface));
export function mix(below: string, above: string) {
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  const alpha = above.length > 7 ? part(above, 7) / 255 : 1;
  const both = [1, 3, 5].map((at) => Math.round(part(below, at) * (1 - alpha) + part(above, at) * alpha));
  return "#" + both.map((n) => n.toString(16).padStart(2, "0").toUpperCase()).join("");
}
export const quietMotion = signal(false);
/** The side a button shows, and how much of it a press takes. */
export const raise = () => t.pilot.raise;
/** A color a thing is made of: its face, and the side under it. */
export const solid = (hue: keyof typeof t.pilot.block.light) => t.pilot.block[colorScheme()][hue];
export const reduced = () => reduceMotion() || quietMotion();
export const narrowPreview = signal(false);
export const isSmall = () => windowSize().width < t.window.medium;
export const compact = () => isSmall() || narrowPreview();
export const type = () => {
  const size = compact() ? "compact" : "regular";
  return { ...t.type[size], ...t.pilot.type[size] };
};
// Text inside a teaching tool keeps its size in every window. Only digits step
// down, with the card that carries them.
export const tool = t.pilot.type.tool;
export const digit = (small = compact()) => (small ? tool.digitSmall : tool.digit);
// Native text grows with the system setting, so computed boxes grow with it.
export const scaled = (n: number) => Math.ceil(n * Math.max(1, fontScale()));
// One inset on all four sides of a teaching tool, stepping down with its width.
export const stageInset = (width: number) =>
  width < t.container.sequence ? t.pilot.stage.compactInset : t.pilot.stage.inset;
export const stageCorner = (width: number) =>
  width < t.container.sequence ? t.pilot.stage.compactCorner : t.pilot.stage.corner;
// `room` is the page beside the docked rail. The panel must not touch its edges.
export const stageOutset = (column: number, room: number) =>
  column < t.reader.measure || room < t.reader.measure + 2 * (t.pilot.stage.inset + t.pilot.page.clear)
    ? 0
    : t.pilot.stage.inset;
// The rail docks only where a full text column still fits beside it.
export const roomy = () => windowSize().width >= t.pilot.page.dock;
/** Too low for anything that stays put beside or above what is read. */
export const low = () => windowSize().height < t.window.short;
/** Room for the sidebar: a page never asks for the size of the window itself. */
export const wide = () => roomy() && !low();
// Held in the hands and touched. The playground can pretend, to look at a tablet on a desk.
export const handheld = signal(!platform.desktop);
export const hit = (size: number, small = compact()) =>
  small || handheld() ? Math.max(t.hit.touch, size) : size;
// A content preview never moves the toolbar control that exits it.
export const shellHit = (size: number) => hit(size, isSmall());
// Only what can move has depth: at rest, picked up, or floating over the page.
export const depth = (level: keyof typeof t.pilot.shadow.light) => t.pilot.shadow[colorScheme()][level];
// What a control lies on. A focus ring leaves a gap, and the gap shows this.
export const Ground = context<Shade>("canvas");
// Keyboard focus. Hand it the control's own edge and shadow, or the ring replaces them.
// Inside a track the inset thumb already leaves the gap, so the ring is `snug`.
export const ring = (own?: string, snug = false) => {
  const line = t.component.focus.width;
  const around = "0 0 0 " + line + "px " + ink("focus");
  const parts = snug
    ? [around]
    : ["0 0 0 " + line + "px " + shade(Ground()), "0 0 0 " + 2 * line + "px " + ink("focus")];
  return [...parts, ...(own ? [own] : [])].join(", ");
};
// The current item changes ink and ground, never weight, so its words hold still.
export const chosen = () => t.type.control;
// Lets the state sheet draw a state nobody is causing.
export type Shown = "hover" | "active" | "focus";

function colors(c: Record<Ink, string>, divider = c.pressed) {
  return {
    background: c.canvas,
    foreground: c.title,
    primary: c.action,
    "primary-foreground": c.onAction,
    muted: c.hover,
    "muted-foreground": c.secondary,
    secondary: c.experiment,
    "secondary-foreground": c.body,
    accent: c.selected,
    "accent-foreground": c.onSelected,
    sidebar: c.sidebar,
    "sidebar-foreground": c.body,
    border: divider,
    input: c.outline,
    ring: c.focus,
    destructive: c.error,
  };
}
export function installDesign() {
  // Font imports register the faces before the first frame. A specimen subset must
  // never stand in for the full Chinese font supplied by the reading system.
  if (!t.font.sans.startsWith(geist + ",") || !t.font.code.startsWith(mono + ",")) {
    throw new Error("字族名称与设计令牌不一致");
  }
  setTheme({
    cssVars: {
      light: colors({ ...t.color.light, ...t.pilot.color.light }, t.pilot.color.light.divider),
      dark: colors({ ...t.color.dark, ...t.pilot.color.dark }, t.pilot.color.dark.divider),
    },
  });
}
