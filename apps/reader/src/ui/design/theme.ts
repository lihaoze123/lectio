// This module belongs to the new UI only. Prototype.tsx and M1.tsx keep their frozen theme.
import { colorScheme, platform, reduceMotion, setTheme, signal, windowSize } from "nsh";
import geist from "./fonts/Geist.woff2";
import mono from "./fonts/GeistMono.woff2";
import { tokens as t } from "./tokens.generated";
export { t };

export type Ink = keyof typeof t.color.light;
// Only Playground.tsx turns this on. The reader keeps its accepted look until
// the direction is confirmed.
let trial = false;
export const pilot = () => trial;
export const ink = (name: Ink): string => {
  const tuned: Partial<Record<Ink, string>> = trial ? t.pilot.color[colorScheme()] : {};
  return tuned[name] ?? t.color[colorScheme()][name];
};
export const tint = (name: keyof typeof t.pilot.color.light) => t.pilot.color[colorScheme()][name];
export const quietMotion = signal(false);
export const reduced = () => reduceMotion() || quietMotion();
export const narrowPreview = signal(false);
export const isSmall = () => windowSize().width < t.window.medium;
export const compact = () => isSmall() || narrowPreview();
export const type = () => {
  const size = compact() ? "compact" : "regular";
  return trial ? { ...t.type[size], ...t.pilot.type[size] } : t.type[size];
};
export const hit = (size: number, small = compact()) =>
  small || !platform.desktop ? Math.max(t.hit.touch, size) : size;
// A content preview never moves the toolbar control that exits it.
export const shellHit = (size: number) => hit(size, isSmall());
export const ring = () => "0 0 0 " + t.component.focus.width + "px " + ink("focus");

function colors(c: Record<Ink, string>) {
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
    border: c.pressed,
    input: c.outline,
    ring: c.focus,
    destructive: c.error,
  };
}
export function installDesign(options?: { pilot?: boolean }) {
  trial = !!options?.pilot;
  // Font imports register the faces before the first frame. A specimen subset must
  // never stand in for the full Chinese font supplied by the reading system.
  if (!t.font.sans.startsWith(geist + ",") || !t.font.code.startsWith(mono + ",")) {
    throw new Error("字族名称与设计令牌不一致");
  }
  setTheme({
    cssVars: {
      light: colors({ ...t.color.light, ...(trial ? t.pilot.color.light : {}) }),
      dark: colors({ ...t.color.dark, ...(trial ? t.pilot.color.dark : {}) }),
    },
  });
}
