import { colorScheme, setTheme, windowSize } from "nsh";

export const space = (steps: 0 | 1 | 2 | 3 | 4 | 6 | 8 | 12) => steps * 4;
export const motion = { fast: 100, normal: 180 };
export const compact = () => windowSize().width < 560;
export const layout = {
  gutter: () => space(compact() ? 4 : 8),
  measure: 688,
  pane: 264,
  dock: () => windowSize().width >= 992,
  both: () => windowSize().width >= 1280,
};
export type Scale = -1 | 0 | 1;
export const type = {
  display: "Noto Sans CJK SC",
  latin: "Inter",
  brand: 21,
  small: 13,
  ui: 14,
  label: 16,
  section: () => (compact() ? 20 : 23),
  title: () => (compact() ? 25 : 36),
  body: (scale: Scale) => (compact() ? 16 : 17) + scale * 2,
  leading: (scale: Scale) => (compact() ? 28 : 32) + scale * 4,
};

// The five identity colors belong to page numbers, never to assessment results.
// The art keeps its own ink and material under either appearance.
export const pages = [
  { top: "#E2EDFF", base: "#ACCAFF", edge: "#739FFA", ink: "#214EBD" },
  { top: "#F1E9FF", base: "#D2BAFF", edge: "#AB8AE8", ink: "#6336AD" },
  { top: "#CBF8EF", base: "#89E3D0", edge: "#51BFAE", ink: "#066955" },
  { top: "#FFEFD4", base: "#FFCE85", edge: "#F5A853", ink: "#974800" },
  { top: "#FFE7EC", base: "#FFB8C3", edge: "#F1859C", ink: "#A72A50" },
] as const;
export const material = {
  shadow: "0 5px 10px -5px #172A6433, 0 2px 3px -1px #172A6414",
  edge: "inset 0 1px 0 #FFFFFFD9, inset 0 -1px 0 #FFFFFF44",
  shade: "#0E152B47",
  positive: () => (colorScheme() === "light" ? "#10725A" : "#6AE1B9"),
  action: () =>
    colorScheme() === "light"
      ? "0 2px 4px -1px #2547CD33, inset 0 1px 0 #FFFFFF33, inset 0 -1px 0 #14297933"
      : "inset 0 1px 0 #FFFFFF40",
};

export function installTheme() {
  setTheme({
    cssVars: {
      light: {
        background: "#FFFFFF",
        foreground: "#191B23",
        primary: "#3455DE",
        "primary-foreground": "#FFFFFF",
        muted: "#EEF0F4",
        "muted-foreground": "#646B7A",
        secondary: "#F5F7FB",
        "secondary-foreground": "#343943",
        sidebar: "#F8F9FB",
        "sidebar-foreground": "#474C5B",
        "sidebar-accent": "#E8EDFF",
        "sidebar-border": "#E5E7EC",
        accent: "#E9EEFF",
        "accent-foreground": "#2544C0",
        border: "#DFE3EA",
        input: "#868D9D",
        ring: "#4669FF",
        destructive: "#B73626",
      },
      dark: {
        background: "#191A1E",
        foreground: "#F4F5F8",
        primary: "#A4B7FF",
        "primary-foreground": "#0E1944",
        muted: "#33363F",
        "muted-foreground": "#ADB2C1",
        secondary: "#23252D",
        "secondary-foreground": "#D8DBE5",
        sidebar: "#1E1F25",
        "sidebar-foreground": "#D0D4E2",
        "sidebar-accent": "#2B3759",
        "sidebar-border": "#30333A",
        accent: "#303D63",
        "accent-foreground": "#BECFFF",
        border: "#393D47",
        input: "#8A93A7",
        ring: "#ADC3FF",
        destructive: "#FFAB9B",
      },
    },
  });
}
